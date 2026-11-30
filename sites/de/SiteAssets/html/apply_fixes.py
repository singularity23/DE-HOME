import re, sys, os, subprocess
src = sys.argv[1]
t = open(src, encoding='utf-8').read()
def P(old, new):
    global t
    pat = r'\s+'.join(re.escape(x) for x in old.split())
    n = len(re.findall(pat, t))
    if n != 1:
        print('MISS' if n == 0 else 'MULTI', n, old[:70]); return
    t = re.sub(pat, lambda m: new, t, count=1)

# ---- CSS ----
P("line-height: var(--line-height-sm);", "line-height: var(--line-height-base);")
P(".progress-track::-moz-progress-value {", ".progress-track::-moz-progress-bar {\n      border: 0;")
P("0.1.5s", "0.15s")
P(".pill-group input[type='radio'] { display: none; }",
  """.pill-group,
    .role-selector {
      position: relative;
    }

    .pill-group input[type='radio'],
    .role-selector input[type='radio'] {
      position: absolute;
      opacity: 0;
      width: 1px;
      height: 1px;
      margin: 0;
      pointer-events: none;
    }

    .pill-group input[type='radio']:focus-visible+label,
    .role-selector input[type='radio']:focus-visible+label {
      outline: 2px solid var(--color-medium);
      outline-offset: -2px;
    }""")
P(".role-selector input[type='radio'] { display: none; }", "")
P("/* Signature Modal */", ".sig-draw-surface:not(.has-signature) .image-thumbnail-remove { display: none; }\n\n    /* Signature Modal */")
P("@media (max-width: 600px) {", "@media (max-width: 580px) {")

# ---- HTML ----
P("<body>", '<body>\n  <a class="skip-link" href="#main">Skip to form</a>')
P('<span id="revision"></span>', '<span id="formRevision"></span>')
P("const revisionElement = document.getElementById('revision');", "const revisionElement = document.getElementById('formRevision');")

# ---- JS ----
P("'Uses Relevant field observations and data?'", "'Uses relevant field observations and data?'")
P("el('bold', null, 'Electronic Signature: ')", "HtmlBuilder.bold('Electronic Signature: ')")
P("el('bold', null, 'Digital Signature: ')", "HtmlBuilder.bold('Digital Signature: ')")
P("ALLOWED_ATTR: ['href', 'src', 'alt', 'class'],", "ALLOWED_ATTR: ['href', 'src', 'alt', 'class', 'data-list'],")
P("const FALLBACK_ATTRS = { a: ['href'], img: ['src', 'alt'] };", "const FALLBACK_ATTRS = { a: ['href'], img: ['src', 'alt'], li: ['data-list'] };")
P("const setText = (el, text) => { if (el) el.textContent = text; };",
  """const setText = (el, text) => {
      if (el) el.textContent = text;
    };

    /** Sets a label's text but keeps child nodes such as the sr-only "(required)" span. */
    const setLabelText = (el, text) => {
      if (!el) return;
      const node = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE);
      if (node) node.nodeValue = text + ' ';
      else el.prepend(text + ' ');
    };""")
P("setText(e.scNameLabel, 'Professional of Record');", "setLabelText(e.scNameLabel, 'Professional of Record');")
P("setText(e.scSigLabel, 'Signature (POR)');", "setLabelText(e.scSigLabel, 'Signature (POR)');")
P("setText(e.chNameLabel, 'Name (Checker)');", "setLabelText(e.chNameLabel, 'Name (Checker)');")
P("setText(e.chSigLabel, 'Signature (Checker)');", "setLabelText(e.chSigLabel, 'Signature (Checker)');")

P("role: 'tab', 'aria-describedby': tooltip", "role: 'button', tabindex: '0', 'aria-describedby': tooltip")
P("'data-prefix': prefix, role: 'tablist' }", "'data-prefix': prefix }")

P("textSpan.innerHTML = text;", "textSpan.innerHTML = text;\n          textSpan.id = `${name}_text`;")
P("{ class: `pill-group${isBinary ? ' pill-group--yes-no' : ''}` },",
  "{ class: `pill-group${isBinary ? ' pill-group--yes-no' : ''}`, role: 'radiogroup', 'aria-labelledby': `${name}_text` },")

# signature canvas: reject blank drawings
P("this.setSignature(prefix, this.#canvas.toDataURL());",
  """const { width, height } = this.#canvas;
          const px = this.#canvas.getContext('2d').getImageData(0, 0, width, height).data;
          let blank = true;
          for (let i = 3; i < px.length; i += 4) if (px[i]) { blank = false; break; }
          this.setSignature(prefix, blank ? '' : this.#canvas.toDataURL());""")
P("if (!file || !this.#validateFile(file)) return;",
  "if (!file) return;\n        if (!this.#validateFile(file)) {\n          e.target.value = '';\n          return;\n        }")

# dead code
P("#boundBlur;", "")
P("this.#boundBlur = e => this.#handleBlur(e);", "")
P("""#handleBlur (e) {
        const target = e.target;
        this.#onFieldMaybeValid(target);
      }""", "")

# progress badge churn
P("""const done = cnt === s.count;
          s.num.classList.toggle('complete', done);
          if (done) s.num.innerHTML = '<span class="material-symbols-sharp"> check </span>';
          else s.num.textContent = s.label;""",
  """const done = cnt === s.count;
          const wasDone = s.num.classList.contains('complete');
          s.num.classList.toggle('complete', done);
          if (done && !wasDone) s.num.innerHTML = '<span class="material-symbols-sharp"> check </span>';
          else if (!done && (wasDone || s.num.textContent !== s.label)) s.num.textContent = s.label;""")

# invalid-label highlight stuck red on repeat
P("""const previous = label.style.color;
          label.style.color = '#d32f2f';
          setTimeout(() => { label.style.color = previous; }, DURATION);""",
  """label.style.color = 'var(--color-error)';
          setTimeout(() => label.style.removeProperty('color'), DURATION);""")

# clear / reset
P("if (sectionId === 's6') this.#sig.setEnabled('fT1', false);", "")
P("this.restoreDefaults(sec);", "this.restoreDefaults(sec);\n        this.#sig.refreshPreviews();")
P("this.clearFormControls(document);\n        this.restoreDefaults();",
  "this.clearFormControls(document);\n        this.restoreDefaults();\n        ['ch', 'pr', 'ir'].forEach(p => this.#sig.setEnabled(p, false));\n        this.#sig.refreshPreviews();")
P("root.querySelectorAll('.risk-btn').forEach(b => b.classList.remove('active'));",
  "root.querySelectorAll('.risk-btn').forEach(b => {\n          b.classList.remove('active');\n          b.setAttribute('aria-pressed', 'false');\n        });")

# PDF
P("{ updateMetadata: true }", "{ updateMetadata: false }")
P("""const followingNodesOnPage = nodeContainer.getFollowingNodesOnPage();
            const nodesOnNextPage = nodeContainer.getNodesOnNextPage();""", "")
P("maxWidth: 2000, maxHeight: 2000, })", "maxWidth: 2000, maxHeight: 2000, type: 'image/jpeg', })")
P("[PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8]], unbreakable: true,",
  "[PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8]],\n          unbreakable: ![...comments, ...response].some(b => b.image) && comments.length + response.length <= 10,")
P("const roles = { sc: 'Professional of Record', ds: 'Direct Supervisor', pr: 'Peer Reviewer', ir: 'Independent Reviewer', fT1: 'Tier 1 Reviewer' };", "")
P("""gtag('event', 'export_pdf', {
            title: safeFileBase(getById('workTitle')?.value),
            timestamp: new Date().toLocaleDateString('en-CA')
          });""", "")
P("this.showToast('PDF saved successfully', 'success');", "this.showToast('PDF saved successfully', 'success');\n          window.gtag?.('event', 'export_pdf');")
P("gtag('event', 'save_snapshot');", "window.gtag?.('event', 'save_snapshot');")
P("""error instanceof Error && (error.message.includes('screenshot') || error.message.includes('PDF signature fields'))""",
  """error instanceof Error && /screenshot|image|PDF signature fields/.test(error.message)""")

# reader summary
P("""let timer = null;
      const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(render, 250);
      };""", "")
P("window.addEventListener('pageshow', render);", "render();\n        window.addEventListener('pageshow', render);")

root, ext = os.path.splitext(src)
out = root + '_fixed' + ext
open(out, 'w', encoding='utf-8').write(t)
m = re.search(r'<script type="module">(.*?)</script>', t, re.S)
open('chk.mjs', 'w').write(m.group(1))
print('wrote', out)
try:
    r = subprocess.run(['node', '--check', 'chk.mjs'], capture_output=True, text=True)
    print('syntax OK' if r.returncode == 0 else r.stderr)
except FileNotFoundError:
    print('node not found; skipped syntax check')