const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

const source = fs.readFileSync(path.join(__dirname, '..', 'html', 'Load_Requirements_Form.html'), 'utf8').replace('<script type="module">', '<script>');

async function open (html = source) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    virtualConsole,
    beforeParse (window) {
      window.CSS = { escape: value => value };
      window.Element.prototype.scrollIntoView = () => {}; // not in jsdom
    },
  });
  await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
  assert.deepEqual(errors, []);
  const { document, Event, LoadReqFormAPI: api } = dom.window;
  const $ = id => document.getElementById(id);
  const set = (id, value) => {
    const field = $(id);
    if (field.type === 'checkbox' || field.type === 'radio') field.checked = value;
    else field.value = value;
    for (const type of ['input', 'change']) field.dispatchEvent(new Event(type, { bubbles: true }));
  };
  return { dom, window: dom.window, document, api, $, set };
}

const DESRT_LINK = 'https://designhub.bchydro.bc.ca/web/app/request/1234567';

const VALID = {
  desrt_id: DESRT_LINK,
  project_name: 'Test project',
  feeder: 'CSQ 12F411',
  in_service_date: '2027-06-01',
  feeder_peak_demand: '9000',
  technical_limit: '10000',
  demand: '1000',
  customer_type: 'Commercial',
  completed_date: '2027-01-15',
  completed_by: 'A. Engineer',
  new_switchgear_no: true,
  feeder_topology_changes_no: true,
};

/** Enters a DESRT link the way a user does: in its editor, then leaving it. */
const enterDesrt = (form, text) => {
  const editor = form.$('desrt_id_editor');
  editor.textContent = text;
  editor.dispatchEvent(new form.window.Event('blur'));
};

const fill = (form, values = VALID) => Object.entries(values).forEach(([id, value]) => {
  if (id === 'desrt_id') enterDesrt(form, value);
  else form.set(id, value);
});

test('PDF validation lists every missing field with a link, then passes once they are filled', async t => {
  const form = await open();
  t.after(() => form.window.close());
  assert.equal(form.api.instance.pdfValidation(), false);
  const links = [...form.document.querySelectorAll('#toastBody a')].map(a => a.hash.slice(1));
  assert.deepEqual(links, [
    'desrt_id_editor', 'project_name', 'feeder', 'in_service_date', 'feeder_peak_demand', 'technical_limit', 'demand',
    'customer_type', 'demand_factor', 'new_switchgear_yes', 'feeder_topology_changes_yes', 'completed_date', 'completed_by',
  ]);
  assert.equal(form.document.activeElement.id, 'toast');
  assert.equal(form.$('feeder').getAttribute('aria-invalid'), 'true');
  assert.equal(form.$('feeder_error').textContent, 'Feeder ID is required.');
  form.document.querySelector('#toastBody a[href="#feeder"]').click();
  assert.equal(form.document.activeElement.id, 'feeder');
  fill(form);
  assert.equal(form.$('feeder').getAttribute('aria-invalid'), 'false');
  assert.equal(form.api.instance.pdfValidation(), true);
});

test('out-of-range numbers are refused', async t => {
  const form = await open();
  t.after(() => form.window.close());
  fill(form, { ...VALID, customer_type: 'Other', demand_factor: '7', feeder_peak_demand: '-50' });
  assert.equal(form.$('demand_factor_error').textContent, 'Demand factor must be more than 0 and no more than 1.');
  assert.equal(form.$('feeder_peak_demand_error').textContent, 'Peak demand must be 0 or more.');
  assert.equal(form.api.instance.pdfValidation(), false);
});

test('capacity check converts kW to kVA and opens the planning alert only when over', async t => {
  const form = await open();
  t.after(() => form.window.close());
  fill(form, { ...VALID, demand: '1960' }); // 1960 × 0.5 ÷ 0.98 = 1000 kVA, exactly the available capacity
  const isOpen = () => form.document.querySelector('#planningAlert > .collapsible').classList.contains('is-open');
  assert.equal(form.$('estimated_peak_demand').value, '980');
  assert.match(form.$('estimated_peak_demand_hint').textContent, /within/);
  assert.equal(isOpen(), false);
  form.set('demand', '1962');
  assert.match(form.$('estimated_peak_demand_hint').textContent, /over/);
  assert.equal(isOpen(), true);
});

test('DESRT field accepts only request links, keeps other text, and never links it', async t => {
  const form = await open();
  t.after(() => form.window.close());
  const editor = form.$('desrt_id_editor');
  const enter = text => enterDesrt(form, text);
  const pdfField = async () => (await form.api.collectPdfData()).fields[0];

  enter(DESRT_LINK);
  assert.equal(editor.querySelector('a').textContent, 'DESRT: 1234567');
  assert.equal((await pdfField()).link, DESRT_LINK);

  enter('https://evil.example/?designhub.bchydro.bc.ca/web/app/request');
  assert.equal(editor.querySelector('a'), null);
  assert.notEqual(form.$('desrt_id_error').textContent, '');
  assert.equal((await pdfField()).link, undefined);
  assert.equal(form.$('desrt_id').value, editor.textContent);
});

test('a list inside a div keeps its bullets in the PDF', async t => {
  const form = await open();
  t.after(() => form.window.close());
  form.$('scope_lpd_editor').innerHTML = '<div>Intro<ul><li>One</li><li>Two</li></ul></div>';
  const { requirements } = await form.api.collectPdfData();
  const [intro, list] = requirements[0].scope;
  const text = block => Array.from(block.text, run => run.text).join('');
  assert.equal(text(intro), 'Intro');
  assert.deepEqual(Array.from(list.ul, item => text(item.stack[0])), ['One', 'Two']);
});

test('a draft reopens with the same data', async t => {
  const form = await open();
  t.after(() => form.window.close());
  fill(form, { ...VALID, feeder_topology_changes_no: false, feeder_topology_changes_yes: true });
  form.api.setStage('Confirmed');
  form.$('scope_ftm_editor').innerHTML = '<b>New feeder</b>';
  const before = form.api.collectData();
  assert.equal(before.feeder_topology_changes, 'yes');
  assert.equal(before.new_switchgear, 'no');

  let blob;
  form.window.URL.createObjectURL = value => {
    blob = value;
    return 'blob:test';
  };
  form.window.URL.revokeObjectURL = () => {};
  form.window.HTMLAnchorElement.prototype.click = () => {};
  const leave = () => form.window.dispatchEvent(new form.window.Event('beforeunload', { cancelable: true }));
  assert.equal(leave(), false, 'warns about unsaved entries');
  await form.api.instance.saveSnapshot();
  assert.equal(leave(), true, 'no warning after the draft is saved');

  const html = await new Promise(resolve => {
    const reader = new form.window.FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(blob);
  });
  const reopened = await open(html);
  t.after(() => reopened.window.close());
  assert.deepEqual({ ...reopened.api.collectData() }, { ...before });
  assert.equal(reopened.$('formTitle').textContent, 'Confirmed Load Requirements Form');
  assert.equal(reopened.$('demand_factor').readOnly, true);
});
