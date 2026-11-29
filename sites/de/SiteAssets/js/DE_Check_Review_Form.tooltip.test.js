const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');

async function createForm (fallbackEditor = false) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'html', 'DE_Check_Review_Form.html'), 'utf8');
  const marker = '      async #buildPdfDefinition () {';
  assert.ok(source.includes(marker));
  let html = source.replace('<script type="module">', '<script>').replace(
    marker,
    '      setSignatureForTest (prefix, dataUrl) { this.#sig.setSignature(prefix, dataUrl); }\n' + marker
  );
  if (fallbackEditor) {
    html = html.replace('      #loadDependencies () {', '      #loadDependencies () { return Promise.reject(new Error("offline"));');
  }
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: 'http://localhost/',
    virtualConsole,
    beforeParse (window) {
      window.HTMLCanvasElement.prototype.getContext = () => ({ clearRect () {} });
      window.CSS = { escape: value => value };
      window.HTMLElement.prototype.showPopover = function () { this.dataset.popoverOpen = 'true'; };
      window.HTMLElement.prototype.hidePopover = function () { delete this.dataset.popoverOpen; };
      const matches = window.Element.prototype.matches;
      window.Element.prototype.matches = function (selector) {
        return selector === ':popover-open' ? this.dataset.popoverOpen === 'true' : matches.call(this, selector);
      };
    },
  });
  await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
  assert.deepEqual(errors, []);
  return dom;
}

const delay = () => new Promise(resolve => setTimeout(resolve, 200));

test('signature tooltip follows signature state without affecting other tooltips', async () => {
  const dom = await createForm();
  try {
    const { document, Event, CheckFormAPI } = dom.window;
    const form = CheckFormAPI.instance;
    const container = document.getElementById('scSigContainer');
    const tooltip = document.getElementById('scSigTooltip');
    const peerHead = document.getElementById('sec4-head');
    const peerTooltip = document.getElementById('prTooltip');
    const hover = element => element.dispatchEvent(new Event('mouseenter'));
    const leave = element => element.dispatchEvent(new Event('mouseleave'));
    const isOpen = element => element.matches(':popover-open');

    hover(container);
    await delay();
    assert.ok(isOpen(tooltip));
    form.setSignatureForTest('sc', 'data:image/png;base64,AA==');
    assert.ok(!isOpen(tooltip));
    hover(container);
    container.dispatchEvent(new Event('focus'));
    await delay();
    assert.ok(!isOpen(tooltip));

    const otherContainer = document.getElementById('chSigContainer');
    hover(otherContainer);
    await delay();
    assert.ok(isOpen(document.getElementById('chSigTooltip')));
    leave(otherContainer);
    await delay();

    hover(peerHead);
    await delay();
    assert.ok(isOpen(peerTooltip));
    leave(peerHead);
    await delay();

    form.setSignatureForTest('sc', '');
    hover(container);
    form.setSignatureForTest('sc', 'data:image/png;base64,AA==');
    await delay();
    assert.ok(!isOpen(tooltip), 'a pending show must not reopen a signed tooltip');

    form.clearSection('s1');
    assert.equal(container.querySelector('.has-signature'), null);
    hover(container);
    await delay();
    assert.ok(isOpen(tooltip));
  } finally {
    dom.window.close();
  }
});

test('snapshot state API returns current controls without downloading and matches saved metadata', async () => {
  const dom = await createForm(true);
  try {
    const { document, CheckFormAPI } = dom.window;
    document.body.insertAdjacentHTML('beforeend', `
      <input id="snapshot-test-text" value="initial">
      <input id="snapshot-test-check" type="checkbox">
      <textarea id="snapshot-test-area"></textarea>
      <select id="snapshot-test-select"><option value="a">A</option><option value="b">B</option></select>
    `);
    document.getElementById('snapshot-test-text').value = '<current>';
    document.getElementById('snapshot-test-check').checked = true;
    document.getElementById('snapshot-test-area').value = 'Notes';
    document.getElementById('snapshot-test-select').selectedIndex = 1;
    document.querySelector('#checkerComments-editor .ql-editor')
      .dispatchEvent(new dom.window.FocusEvent('focusin', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    document.getElementById('checkerComments-editor').innerHTML = '<p>Live comment</p>';

    let snapshot;
    let downloads = 0;
    dom.window.Blob = class {
      constructor (parts) { snapshot = parts.join(''); }
    };
    dom.window.URL.createObjectURL = () => { downloads++; return 'blob:test'; };
    dom.window.URL.revokeObjectURL = () => {};
    dom.window.HTMLAnchorElement.prototype.click = () => {};

    const state = CheckFormAPI.getSnapshotState();
    assert.equal(downloads, 0);
    assert.equal(state['snapshot-test-text'], '<current>');
    assert.equal(state['snapshot-test-check'], true);
    assert.equal(state['snapshot-test-area'], 'Notes');
    assert.equal(state['snapshot-test-select'].value, 'b');
    assert.equal(state['snapshot-test-select'].selectedIndex, 1);
    assert.equal(state.checkerComments, '<p>Live comment</p>');
    assert.equal(state.progressBar, document.getElementById('progressBar').value);

    CheckFormAPI.instance.saveSnapshot();
    assert.equal(downloads, 1);
    const saved = new JSDOM(snapshot);
    try {
      const metadata = JSON.parse(saved.window.document.querySelector('[data-snapshot-form-state]').textContent);
      assert.deepEqual(metadata, JSON.parse(JSON.stringify(state)));
    } finally {
      saved.window.close();
    }

    state['snapshot-test-text'] = 'changed';
    assert.equal(CheckFormAPI.getSnapshotState()['snapshot-test-text'], '<current>');
  } finally {
    dom.window.close();
  }
});

test('PDF data API collects current values and applies PDF section visibility', async () => {
  const dom = await createForm(true);
  try {
    const { document, CheckFormAPI } = dom.window;
    document.getElementById('workTitle').value = '  Example work  ';
    document.querySelector('#checkerComments-editor .ql-editor')
      .dispatchEvent(new dom.window.FocusEvent('focusin', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    const editor = document.getElementById('checkerComments-editor');
    editor.innerHTML = '<p>Live <strong>comment</strong></p>';
    const card = document.getElementById('card-ch');
    card.classList.add('hidden');

    dom.window.URL.createObjectURL = () => { throw new Error('Unexpected download'); };
    const hiddenData = await CheckFormAPI.collectPdfData();
    assert.equal(hiddenData.workInfo.title, 'Example work');
    assert.ok(hiddenData.selfCheck.checklist.length > 0);
    assert.equal(hiddenData.check.comments.length, 0);

    card.classList.remove('hidden');
    const visibleData = await CheckFormAPI.collectPdfData();
    assert.equal(document.getElementById('checkerComments').value, editor.innerHTML);
    assert.equal(visibleData.check.comments[0].text[0].text, 'Live ');
    assert.equal(visibleData.check.comments[0].text[1].text, 'comment');
    assert.equal(visibleData.check.comments[0].text[1].bold, true);

    editor.innerHTML = '<p><img src="https://example.com/image.png"></p>';
    await assert.rejects(CheckFormAPI.collectPdfData(), /not an embedded image/);
  } finally {
    dom.window.close();
  }
});
