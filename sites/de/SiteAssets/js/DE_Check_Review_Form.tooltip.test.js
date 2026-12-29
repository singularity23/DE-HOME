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

test('signature tooltip follows signature state without affecting other tooltips', async () => {
  const dom = await createForm();
  try {
    const { document, CheckFormAPI } = dom.window;
    const form = CheckFormAPI.instance;
    const container = document.getElementById('scSigContainer');
    const otherContainer = document.getElementById('chSigContainer');
    // The tooltips are shown and hidden by CSS on hover, which jsdom can't run, so check the rule
    // and the class it depends on.
    const css = [...document.querySelectorAll('style')].map(style => style.textContent).join('\n');
    assert.match(css, /\.signature-pad-container\.has-signature:hover~\.sig-tooltip\s*\{[^}]*visibility:\s*hidden/);
    assert.equal(document.getElementById('scSigTooltip').previousElementSibling, container);

    assert.ok(!container.classList.contains('has-signature'));
    form.setSignatureForTest('sc', 'data:image/png;base64,AA==');
    assert.ok(container.classList.contains('has-signature'));
    assert.ok(!otherContainer.classList.contains('has-signature'), 'other signature tooltips are unaffected');

    form.setSignatureForTest('sc', '');
    assert.ok(!container.classList.contains('has-signature'));
    form.setSignatureForTest('sc', 'data:image/png;base64,AA==');

    form.clearSection('s1');
    assert.equal(container.querySelector('.has-signature'), null);
    assert.ok(!container.classList.contains('has-signature'), 'clearing the section lets the tooltip show again');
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
      const savedDocument = saved.window.document;
      assert.equal(savedDocument.querySelector('[data-snapshot-form-state]'), null);
      assert.equal(savedDocument.getElementById('snapshot-test-text').value, '<current>');
      assert.equal(savedDocument.getElementById('checkerComments').value, '<p>Live comment</p>');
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
