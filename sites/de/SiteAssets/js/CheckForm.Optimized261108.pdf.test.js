const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM, VirtualConsole } = require('jsdom');
const pdfMake = require('./pdfmake.min.js');
const PDFLib = require('./pdf-lib.min.js');

const configurePdfMake = () => {
  pdfMake.addVirtualFileSystem(require('./vfs_fonts.js'));
  pdfMake.addFonts({
    Roboto: {
      normal: 'Roboto-Regular.ttf',
      bold: 'Roboto-Medium.ttf',
      italics: 'Roboto-Italic.ttf',
      bolditalics: 'Roboto-MediumItalic.ttf',
    },
  });
};

const getLaidOutPages = async definition => {
  const document = pdfMake.createPdf(definition);
  await document.getBuffer();
  return (await document.pdfDocumentPromise)._pdfMakePages;
};

test('generated PDF is PDF/A-3b and retains signature fields', async () => {
  configurePdfMake();
  const source = fs.readFileSync(path.join(__dirname, '..', 'html', '_archive', 'CheckForm.Optimized261108.html'), 'utf8');
  const marker = '      async #buildPdfDefinition () {';
  assert.ok(source.includes(marker));
  const html = source.replace('<script type="module">', '<script>').replace(
    marker,
    '      buildPdfForTest () { return this.#buildPdfDefinition(); }\n' +
      '      addSignatureFieldsForTest (bytes) { return this.#addSignatureFields(bytes); }\n' +
      marker
  );
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => errors.push(error));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    virtualConsole,
    beforeParse (window) {
      window.HTMLCanvasElement.prototype.getContext = () => ({ clearRect () {} });
      window.fetch = async () => ({ ok: false });
      window.CSS = { escape: value => value };
      window.PDFLib = PDFLib;
    },
  });

  try {
    await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
    assert.deepEqual(errors, []);
    const form = dom.window.__checkFormInstance;
    const definition = await form.buildPdfForTest();
    // PDF/A-3b is required, matching DE_Check_Review_Form.html.
    assert.equal(definition.subset, 'PDF/A-3b');
    const bytes = await pdfMake.createPdf(definition).getBuffer();
    const finalBytes = await form.addSignatureFieldsForTest(bytes);
    const pdf = await PDFLib.PDFDocument.load(finalBytes);
    assert.equal(pdf.isEncrypted, false);
    const metadata = pdf.catalog.lookup(PDFLib.PDFName.of('Metadata'));
    assert.ok(metadata, 'PDF/A requires XMP metadata');
    const xml = new TextDecoder().decode(PDFLib.decodePDFRawStream(metadata).decode());
    assert.match(xml, /pdfaid:part>3</i);
    assert.match(xml, /pdfaid:conformance>B</i);
    const fields = pdf.catalog.lookup(PDFLib.PDFName.of('AcroForm')).lookup(PDFLib.PDFName.of('Fields'));
    const signatureNames = Array.from({ length: fields.size() }, (_, index) => {
      const field = fields.lookup(index);
      assert.equal(field.lookup(PDFLib.PDFName.of('FT')).asString(), '/Sig');
      return field.lookup(PDFLib.PDFName.of('T')).decodeText();
    });
    assert.ok(signatureNames.includes('sc_digital_signature'));
    assert.deepEqual(errors, []);
  } finally {
    dom.window.close();
  }
});

test('checklist section titles move with the checklist when there is not room for its first row', async () => {
  configurePdfMake();
  const source = fs.readFileSync(path.join(__dirname, '..', 'html', '_archive', 'CheckForm.Optimized261108.html'), 'utf8');
  const marker = '      async #buildPdfDefinition () {';
  assert.ok(source.includes(marker));
  const html = source.replace('<script type="module">', '<script>').replace(
    marker,
    '      buildPdfForTest () { return this.#buildPdfDefinition(); }\n' +
      '      checkSectionForTest (data) { return this.#buildCheckSection(data); }\n' +
      '      independentReviewForTest (data) { return this.#buildIndependentReviewSection(data); }\n' +
      marker
  );
  const virtualConsole = new VirtualConsole();
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    virtualConsole,
    beforeParse (window) {
      window.HTMLCanvasElement.prototype.getContext = () => ({ clearRect () {} });
      window.fetch = async () => ({ ok: false });
      window.CSS = { escape: value => value };
    },
  });

  try {
    await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
    const form = dom.window.__checkFormInstance;
    const pagesForText = (pages, text) => pages.flatMap((page, index) =>
      page.items.some(item => item.item?.inlines?.map(inline => inline.text).join('').includes(text)) ? [index + 1] : []);
    for (const [buildSection, title, prefix] of [
      ['checkSectionForTest', '3. Check', 'ch'],
      ['independentReviewForTest', '5. Independent Structural Review', 'ir'],
    ]) {
      // The title is drawn by #buildListTable from sectionTitle/prefix, grouped with the checklist.
      const section = form[buildSection]({
        sectionTitle: title,
        prefix,
        checklist: [{ question: 'First checklist item', answer: 'Yes' }],
        comments: '',
        response: '',
      });
      section.stack = section.stack.slice(0, 2);
      const definition = await form.buildPdfForTest();
      definition.content = [
        { canvas: [{ type: 'rect', x: 0, y: 0, w: 1, h: 770 }] },
        section,
      ];
      const pages = await getLaidOutPages(definition);
      assert.deepEqual(pagesForText(pages, title), [2], `${title} should move before the page break`);
      assert.deepEqual(pagesForText(pages, 'Checklist item'), [2], `${title} should stay with the checklist header`);
      assert.deepEqual(pagesForText(pages, 'First checklist item'), [2], `${title} should stay with the checklist`);
    }
  } finally {
    dom.window.close();
  }
});

test('pdfmake applies middle vertical alignment to checklist response cells', async () => {
  configurePdfMake();
  const source = fs.readFileSync(path.join(__dirname, '..', 'html', '_archive', 'CheckForm.Optimized261108.html'), 'utf8');
  const marker = '      async #buildPdfDefinition () {';
  assert.ok(source.includes(marker));
  const html = source.replace('<script type="module">', '<script>').replace(
    marker,
    '      buildPdfForTest () { return this.#buildPdfDefinition(); }\n' +
      '      checklistForTest (rows) { return this.#buildChecklistBlock(rows, "test"); }\n' +
      marker
  );
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    virtualConsole: new VirtualConsole(),
    beforeParse (window) {
      window.HTMLCanvasElement.prototype.getContext = () => ({ clearRect () {} });
      window.fetch = async () => ({ ok: false });
      window.CSS = { escape: value => value };
    },
  });

  try {
    await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
    const form = dom.window.__checkFormInstance;
    const block = form.checklistForTest([{
      question: Array(8).fill('Question text wraps onto multiple lines to create a tall row.').join(' '),
      answer: 'Yes',
    }]);
    const definition = await form.buildPdfForTest();
    definition.content = [block];
    const pages = await getLaidOutPages(definition);
    const alignment = pages.flatMap(page => page.items).find(item => item.type === 'beginVerticalAlignment');
    assert.equal(alignment?.item.verticalAlignment, 'middle');
    assert.ok(alignment.item.viewHeight > alignment.item.nodeHeight);
  } finally {
    dom.window.close();
  }
});

test('signature images retain their proportions and are centered in PDF cells', async () => {
    configurePdfMake();
    const source = fs.readFileSync(path.join(__dirname, '..', 'html', '_archive', 'CheckForm.Optimized261108.html'), 'utf8');
    const marker = '      async #buildPdfDefinition () {';
    assert.ok(source.includes(marker));
    const html = source.replace('<script type="module">', '<script>').replace(
      marker,
      '      buildPdfForTest () { return this.#buildPdfDefinition(); }\n' +
        '      signatureBlockForTest (...args) { return this.#buildSignatureBlock(...args); }\n' +
        '      tier1SectionForTest (data) { return this.#buildTier1Section(data); }\n' +
        marker
    );
    const errors = [];
    const virtualConsole = new VirtualConsole();
    virtualConsole.on('jsdomError', error => errors.push(error));
    const dom = new JSDOM(html, {
      runScripts: 'dangerously',
      url: 'http://localhost/',
      virtualConsole,
      beforeParse (window) {
        window.HTMLCanvasElement.prototype.getContext = () => ({ clearRect () {} });
        window.fetch = async () => ({ ok: false });
        window.CSS = { escape: value => value };
      },
    });
    const images = [
      { ratio: 3, url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAYAAAACCAIAAAD0PzoJAAAAEElEQVR4nGNQMnZBQwyYQgCG0gct7Tl6qAAAAABJRU5ErkJggg==' },
      { ratio: 1 / 3, url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAAGCAIAAABmRdhlAAAAEElEQVR4nGNQMnYBIgbCFACVLgctClvb8QAAAABJRU5ErkJggg==' },
      { ratio: 1, url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNQMnaBIwbiOAD2tAmRwbWNgAAAAABJRU5ErkJggg==' },
    ];

    try {
      await new Promise(resolve => dom.window.addEventListener('load', resolve, { once: true }));
      assert.deepEqual(errors, []);
      const form = dom.window.__checkFormInstance;
      for (const { ratio, url } of images) {
        for (const prefix of ['sc', 'ch', 'pr', 'ir', 'fT1']) {
          const definition = await form.buildPdfForTest();
          definition.content = [
            prefix === 'fT1'
              ? form.tier1SectionForTest({ tlSignature: url })
              : form.signatureBlockForTest('', '', url, 'Signer', prefix),
          ];
          const pages = await getLaidOutPages(definition);
          const renderedImages = pages.flatMap(page => page.items.filter(item => item.type === 'image'));
          assert.equal(renderedImages.length, 1, prefix);
          const image = renderedImages[0].item;
          const heightLimit = prefix === 'ir' ? 86 : 40;
          assert.ok(Math.abs(image._width / image._height - ratio) < 1e-6, `${prefix}: ${JSON.stringify(image)}`);
          assert.ok(image._width <= 120 && image._height <= heightLimit, prefix);
          const items = pages.flatMap(page => page.items);
          // Unbreakable tables are laid out on a copy, so match the cell by its image data, not identity.
          const alignment = items.find(item => item.type === 'beginVerticalAlignment' && item.item.cell?.image === image.image)?.item;
          assert.equal(alignment?.verticalAlignment, 'middle', prefix);
          const borders = items
            .filter(item => item.type === 'vector' && item.item.type === 'line' &&
              item.item.x1 === item.item.x2 && item.item.y1 <= image.y && item.item.y2 >= image.y + image._height)
            .map(item => item.item)
            .sort((a, b) => a.x1 - b.x1)
            .slice(-2);
          assert.equal(borders.length, 2, prefix);
          const centerX = (borders[0].x1 + borders[1].x1) / 2;
          const centerY = (borders[0].y1 + borders[0].y2) / 2;
          const renderedY = image.y + (alignment.viewHeight - alignment.nodeHeight) / 2;
          assert.ok(Math.abs(image.x + image._width / 2 - centerX) < 0.01, `${prefix}: horizontal center`);
          assert.ok(Math.abs(renderedY + image._height / 2 - centerY) < 0.01, `${prefix}: vertical center`);
          const bytes = await pdfMake.createPdf(definition).getBuffer();
          assert.equal(Buffer.from(bytes).subarray(0, 5).toString(), '%PDF-');
        }
      }
      assert.deepEqual(errors, []);
    } finally {
      dom.window.close();
    }
});
