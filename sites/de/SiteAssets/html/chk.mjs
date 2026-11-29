
    /**
     * @file BC Hydro Distribution Engineering "Check & Review Form".
     *
     * Structure of this file:
     *   1. Configuration        - checklist text, risk rules, limits, and asset URLs
     *   2. DOM + asset helpers
     *   3. Sanitization         - DOMPurify with an allowlist fallback
     *   4. HtmlBuilder          - constructs the form markup with DOM calls
     *   5. Toast                - global notice banner
     *   6. SignatureManager     - signature drawing, uploads, previews, and gating
     *   7. CommentEditorManager - Quill or contenteditable comment editors
     *   8. CheckForm            - form orchestration, validation, PDF export, and snapshots
     *   9. readerSummary        - text mirror of the form for reader modes
     *   10. Boot                - initialize and mount the form
     */


    // ============================================================
    // 1. Configuration
    // ============================================================
    const REVISION = '1.0';
    const PDF_FONT_SIZES = Object.freeze({
      xs: 9,
      sm: 10,
      base: 10,
      lg: 12,
      xl: 16,
    });
    const PDF_SPACE_SIZES = Object.freeze({
      0: 0,
      2: 2,
      4: 4,
      8: 8,
      12: 12,
      16: 16,
    });

    const CONFIG = Object.freeze({
      SC_ITEMS: [
        'Meets client/user objectives and requirements?',
        'Meets construction/operation requirements?',
        'Uses relevant field observations and data?',
        'Uses appropriate text and grammar?',
        'Meets BCH format and template standards?',
        'Includes standard BCH waivers/disclaimers?',
        'Uses correct calculations / up-to-date software?',
        'Work is deemed as "Low-Risk".',
        'Work is a non-standard structural design.',
        'Work is defined as "High-Risk".',
        'I am a Professional Registrant who is appropriately qualified with current expertise in the discipline and type of work to self-check.',
      ],
      DS_ITEMS: [
        'I have active involvement, control, and interaction in delegated work.',
        'I have adequate supervision of field reviews.',
        'I am involved in all engineering and geoscience decisions.',
        'I have provided supervision appropriate to the experience of the professional registrant and subordinate.',
        'Supporting documentation such as meeting minutes, markups, discussion notes and dates are recorded in writing and kept.',
      ],
      CH_ITEMS: [
        'I have sufficient experience and knowledge in the discipline and type of work to complete a check.',
        'Meets client/user objectives and requirements?',
        'Meets construction/operation requirements?',
        'Relevant field observations and data used?',
        'Have appropriate text and grammar been used?',
        'Meets BCH format and drawing standards?',
        'Includes standard BCH waivers/disclaimers?',
        'Completed with correct calculations / up-to-date software?',
        'Meets applicable codes, standards, regulations and bylaws?',
        'Meets inter-disciplinary requirements (DE, DCE, TE, etc.)?',
      ],
      PR_ITEMS: [
        'Meets client/user objectives and requirements?',
        'Meets construction/operation requirements?',
        'Meets applicable codes, standards, regulations and bylaws?',
        'Meets inter-disciplinary requirements (DE, DCE, TE, etc.)?',
        'Meets health, safety and environmental requirements?',
        'Meets other stakeholders (e.g. Local Government, First Nations) requirements?',
        'Identifies all major risks?',
        'Considers safety by design?',
        'Identifies opportunities for innovation or cost savings?',
      ],
      IR_ITEMS: [
        'Design code loadings and serviceability limits.',
        'Material specifications and geotechnical recommendations.',
        'Concept and integrity of the gravity load resisting system.',
        'Concept and integrity of the lateral load resisting system (e.g., wind, seismic, lateral earth pressures).',
        'Drawing completeness and continuity of load paths.',
        'Design check of representative structural elements.',
        'Review of representative structural details.',
      ],


      /**
       * Expected answers to Self-Check questions 1.8 and 1.10 for each risk level.
       *   1.8  "Work is deemed Low-Risk..."  -> Yes only for low risk
       *   1.10 "Work is defined as High-Risk" -> Yes only for high risk
       */
      RISK_MAP: Object.freeze({
        low: { sc8: 'yes', sc10: 'no' },
        medium: { sc8: 'no', sc10: 'no' },
        high: { sc8: 'no', sc10: 'yes' },
      }),
      /** Question numbers (1-based) per section that only offer Yes / No (N/A is disabled). */
      BINARY_QUESTIONS: {
        sc: new Set([8, 9, 10, 11]),
        ch: new Set([1]),
      },
      /** [hidden field id, editor placeholder] for every rich-text comment box. */
      COMMENT_FIELDS: [
        ['checkerComments', 'Ctrl + V to paste screenshots...'],
        ['engineerResponse', 'Enter engineer response...'],
        ['reviewerComments', 'Ctrl + V to paste screenshots...'],
        ['engineerResponse_2', 'Enter engineer response...'],
        ['ind_reviewerComments', 'Ctrl + V to paste screenshots...'],
        ['ind_engineerResponse_2', 'Enter engineer response...'],
      ],
      /** Editor pairs initialized together. */
      COMMENT_PAIRS: [
        ['checkerComments-editor', 'engineerResponse-editor'],
        ['reviewerComments-editor', 'engineerResponse_2-editor'],
        ['ind_reviewerComments-editor', 'ind_engineerResponse_2-editor'],
      ],
      SIG_PREFIXES: ['sc', 'ch', 'pr', 'ir', 'fT1'],
      /** Minimum check level implied by each risk level button. */
      RISK_TO_CHECK_LEVEL: Object.freeze({
        low: 'Self-Check',
        medium: 'Check',
        high: 'Type 1 Independent Review Required',
      }),
      EMPTY_EDITOR_HTML: '<p><br></p>',
      COMMENT_EDITOR_MIN_HEIGHT: 150,
      SIGNATURE_FILE_TYPES: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
      SIGNATURE_MAX_SIZE: 5 * 1024 * 1024, // 5 MiB
    });

    const SECTION_DEFS = Object.freeze([
      {
        prefix: 'info',
        cardId: 'card-info',
        cardKey: 'cardInfo',
      },
      {
        prefix: 're',
        cardId: 'card-re',
        cardKey: 'cardRe',
      },
      {
        prefix: 'sc',
        number: '1',
        cardId: 'card-sc',
        cardKey: 'cardSc',
        items: CONFIG.SC_ITEMS,
      },
      {
        prefix: 'ds',
        number: '2',
        cardId: 'card-ds',
        cardKey: 'cardDs',
        items: CONFIG.DS_ITEMS,
      },
      {
        prefix: 'ch',
        number: '3',
        cardId: 'card-ch',
        cardKey: 'cardCh',
        items: CONFIG.CH_ITEMS,
      },
      {
        prefix: 'pr',
        number: '4',
        cardId: 'card-pr',
        cardKey: 'cardPr',
        items: CONFIG.PR_ITEMS,
      },
      {
        prefix: 'ir',
        number: '5',
        cardId: 'card-ir',
        cardKey: 'cardIr',
        items: CONFIG.IR_ITEMS,
      },
      {
        prefix: 'fT1',
        number: '6',
        cardId: 'card-final',
        cardKey: 'cardFinal',
      },
    ]);

    const SECTION_NUM = Object.freeze(
      Object.fromEntries(
        SECTION_DEFS
          .filter(section => section.items)
          .map(section => [section.prefix, section.number])
      )
    );

    const CDN = Object.freeze({
      QUILL_CSS: 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.snow.css',
      QUILL_JS: 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.js',
      DOMPURIFY_JS: 'https://cdn.jsdelivr.net/npm/dompurify@3.2.4/dist/purify.min.js',
      PDFMAKE_JS: 'https://cdn.jsdelivr.net/npm/pdfmake@0.3.14/build/pdfmake.min.js',
      PDFMAKE_FONTS_JS: 'https://cdn.jsdelivr.net/npm/pdfmake@0.3.14/build/vfs_fonts.js',
      PDFLIB_JS: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    });

    // Same-origin copies. Tried first: a miss returns instantly, a blocked CDN does not.
    const CDN_ALT = Object.freeze({
      QUILL_CSS: '/sites/de/SiteAssets/css/quill.snow.css',
      QUILL_JS: '/sites/de/SiteAssets/js/quill.js',
      DOMPURIFY_JS: '/sites/de/SiteAssets/js/purify.min.js',
      PDFMAKE_JS: '/sites/de/SiteAssets/js/pdfmake.min.js',
      PDFMAKE_FONTS_JS: '/sites/de/SiteAssets/js/vfs_fonts.js',
      PDFLIB_JS: '/sites/de/SiteAssets/js/pdf-lib.min.js',
    });

    const URL_PREFIX = 'https://hydroshare.bchydro.bc.ca';
    const CDN_ALT_WITH_PREFIX = Object.freeze(Object.fromEntries(Object.entries(CDN_ALT).map(([key, url]) => [key, URL_PREFIX + url])));

    const BC_HYDRO_LOGO_URL = 'https://www.bchydro.com/content/dam/BCHydro/customer-portal/logos/bchydro/bch-logo-colour-rgb.png';

    const PDF_PAGE_SIZE = Object.freeze({ width: 595.28, height: 841.89 }); // A4 in points
    const PDF_PAGE_MARGINS = Object.freeze([40, 25, 40, 30]);
    // PDF signature table geometry, all in PDF points (1 pt = 1/72 in).
    const SIG_CELL_HEIGHT = 40;
    const SIG_CELL_PADDING = 3;
    const SIG_CELL_HORIZONTAL_PADDING = 4;
    const PDF_TABLE_BORDER_WIDTH = 0.5;
    const PDF_COMMENT_IMAGE_FIT = [
      PDF_PAGE_SIZE.width - PDF_PAGE_MARGINS[0] - PDF_PAGE_MARGINS[2] - 2 * SIG_CELL_HORIZONTAL_PADDING - 2 * PDF_TABLE_BORDER_WIDTH,
      PDF_PAGE_SIZE.height - PDF_PAGE_MARGINS[1] - PDF_PAGE_MARGINS[3] - 2 * SIG_CELL_PADDING - 2 * PDF_TABLE_BORDER_WIDTH - 2 * PDF_SPACE_SIZES[4],
    ];
    /** Widths of the two fixed columns (name, date); the third column is '*' (the rest). */
    const SIG_TABLE_FIXED_COLUMN_WIDTHS = [150, 150];

    /** Inputs whose values are mirrored between Work Info and the section signature blocks. */
    const LINKED_NAME_IDS = new Set(['engineer', 'sc-name', 'direct-supervisor', 'checker', 'ch-name']);
    /** Radio names like "sc8" -> [prefix, question number]. */
    const ROW_NAME_RE = /^(sc|ds|ch|pr|ir)(\d+)$/;
    /** Clicks on these inside a section header must not toggle the section. */
    const INTERACTIVE_SEL = 'button, a, input, select, textarea, label, [role="tab"]';

    const DURATION = 5000;

    let pdfMakeFontsLoaded = false;

    // ============================================================
    // 2. DOM + asset helpers
    // ============================================================

    /**
     * Shorthand for document.getElementById.
     * @param {string} id Element id.
     * @returns {HTMLElement|null}
     */
    const getById = id => document.getElementById(id);

    /**
     * Shorthand for querySelector.
     * @param {string} sel CSS selector.
     * @param {ParentNode} [root=document] Search root.
     * @returns {Element|null}
     */
    const query = (sel, root = document) => root.querySelector(sel);

    /**
     * querySelectorAll that returns a real array.
     * @param {string} sel CSS selector.
     * @param {ParentNode} [root=document] Search root.
     * @returns {Element[]}
     */
    const queryAll = (sel, root = document) => Array.from(root.querySelectorAll(sel));

    /**
     * Limits a number to the range [lo, hi].
     * @param {number} v Value.
     * @param {number} lo Lower bound.
     * @param {number} hi Upper bound.
     * @returns {number}
     */
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    /**
     * Sets textContent when the element exists.
     * @param {Element|null} el Target element.
     * @param {string} text New text.
     * @returns {void}
     */
    const setText = (el, text) => {
      if (el) el.textContent = text;
    };

    /** Sets a label's text but keeps child nodes such as the sr-only "(required)" span. */
    const setLabelText = (el, text) => {
      if (!el) return;
      const node = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE);
      if (node) node.nodeValue = text + ' ';
      else el.prepend(text + ' ');
    };

    /**
     * Loads one script or stylesheet and resolves after it loads and passes the optional readiness check.
     * Rejects on load error, timeout, or when `isReady` returns false (for example, if a captive portal
     * returns HTML instead of the requested library).
     * @param {string} src Asset URL.
     * @param {'script'|'stylesheet'} kind Asset type.
     * @param {number} timeoutMs Give up after this many milliseconds.
     * @param {() => boolean} [isReady] Optional check run after load.
     * @returns {Promise<void>}
     */
    function loadAsset (src, kind, timeoutMs, isReady) {
      return new Promise((resolve, reject) => {
        const element = document.createElement(kind === 'script' ? 'script' : 'link');
        if (kind === 'script') element.src = src;
        else {
          element.rel = 'stylesheet';
          element.href = src;
        }
        let settled = false;
        /** Settles once, removes event handlers, and removes the element on failure. */
        const done = err => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          element.onload = null;
          element.onerror = null;
          if (err) {
            element.remove();
            reject(err);
          } else resolve();
        };
        const timer = setTimeout(() => done(new Error(`Timeout loading ${src}`)), timeoutMs);
        element.onload = () => done(isReady && !isReady() ? new Error(`Invalid asset loaded from ${src}`) : null);
        element.onerror = () => done(new Error(`Failed to load ${src}`));
        document.head.appendChild(element);
      });
    }

    /**
     * Loads an asset by key, trying the HydroShare copy first and the CDN second.
     * The HydroShare URL is relative when the current URL starts with URL_PREFIX.
     * @param {keyof typeof CDN} key Key into CDN / CDN_ALT.
     * @param {'script'|'stylesheet'} [kind='script'] Asset type.
     * @param {number} [timeoutMs=10000] Per-source timeout.
     * @param {() => boolean} [isReady] Optional post-load check.
     * @returns {Promise<void>} Rejects with the last error if both sources fail.
     */
    async function loadCdnAsset (key, kind = 'script', timeoutMs = 10000, isReady) {
      let lastError;
      const curURL = window.location.href;
      const cdnAltToUse = curURL.startsWith(URL_PREFIX) ? CDN_ALT : CDN_ALT_WITH_PREFIX;
      for (const src of [cdnAltToUse[key], CDN[key]]) {
        try {
          await loadAsset(src, kind, timeoutMs, isReady);
          return;
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    }

    /**
     * Turns a title into a safe filename base.
     * @param {string} title Raw title.
     * @param {{fallback?: string, underscores?: boolean}} [opts]
     * @returns {string}
     */
    function safeFileBase (title, { fallback = 'DE', underscores = false } = {}) {
      let base = (title || '').trim().replace(/[\\/:*?"<>|]+/g, '-');
      if (underscores) base = base.replace(/\s+/g, '_');
      return base.trim().slice(0, 80) || fallback;
    }

    /**
     * Downloads a Blob through a temporary anchor, then releases its object URL.
     * @param {Blob} blob File contents.
     * @param {string} filename Download name.
     * @param {number} [revokeDelay=1000] Delay before revoking the URL, in ms.
     * @returns {void}
     */
    function downloadBlob (blob, filename, revokeDelay = 1000) {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      try {
        document.body.appendChild(anchor);
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), revokeDelay);
      }
    }

    // ============================================================
    // 3. Sanitization — DOMPurify when available, allowlist fallback
    // ============================================================
    const SAFE_URL_PROTOCOLS = /^(https?:|mailto:|tel:|file:)/i;
    const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);/i;
    const ANY_PROTOCOL = /^[a-z][a-z0-9+.-]*:/i;
    // Browsers ignore control characters and whitespace inside a URL scheme ("java\nscript:")
    // so they are stripped before the scheme is checked.
    // eslint-disable-next-line no-control-regex
    const URL_CTRL_WS = /[\u0000-\u0020\u007f-\u009f]/g;
    const ALLOWED_TAGS = Object.freeze(['p', 'br', 'strong', 'em', 'u', 'ol', 'ul', 'li', 'a', 'img', 'span', 'div']);
    const FALLBACK_TAGS = new Set(ALLOWED_TAGS);
    const FALLBACK_DROP = new Set([
      'script',
      'style',
      'iframe',
      'object',
      'embed',
      'link',
      'meta',
      'base',
      'form',
      'input',
      'button',
      'select',
      'textarea',
      'video',
      'audio',
      'source',
      'svg',
      'math',
      'template',
      'noscript',
    ]);
    const FALLBACK_ATTRS = { a: ['href'], img: ['src', 'alt'], li: ['data-list'] };
    const ANSWER_LABELS = Object.freeze({ yes: 'Yes', no: 'No', na: 'N/A' });

    /**
     * Returns the display text for an answer value.
     * @param {string} value Radio value.
     * @param {string} [fallback=''] Text used when the value is empty or unknown.
     * @returns {string}
     */
    function answerLabel (value, fallback = '') {
      return ANSWER_LABELS[value] ?? fallback;
    }

    /**
     * Tells whether a URL is safe to keep in sanitized HTML.
     * Allows relative URLs, anchors, http(s), mailto, tel, file, and PNG, JPEG, GIF, or WEBP data URLs.
     * @param {string} value URL from an href or src attribute.
     * @returns {boolean}
     */
    function isSafeUrl (value) {
      const v = value.replace(URL_CTRL_WS, '');
      if (!v || v[0] === '#' || v[0] === '/' || v[0] === '.') return true;
      return SAFE_URL_PROTOCOLS.test(v) || SAFE_DATA_IMAGE.test(v) || !ANY_PROTOCOL.test(v);
    }

    /**
     * Cleans untrusted HTML down to a small set of tags and attributes.
     * Uses DOMPurify when loaded; otherwise a template-based allowlist walker.
     * @param {string} html Untrusted HTML.
     * @returns {string} Sanitized HTML; the fallback path uses the empty-editor placeholder if no content remains.
     */
    function sanitizeHtml (html) {
      if (!html) return CONFIG.EMPTY_EDITOR_HTML;
      if (typeof DOMPurify !== 'undefined') {
        return DOMPurify.sanitize(html, {
          ALLOWED_TAGS: [...ALLOWED_TAGS],
          ALLOWED_ATTR: ['href', 'src', 'alt', 'class', 'data-list'],
          ALLOW_DATA_ATTR: false,
        });
      }
      // Fallback: parse into an inert <template> (no image loads, no handlers),
      // keep only allowlisted tags and attributes, unwrap unknown tags.
      const tpl = document.createElement('template');
      tpl.innerHTML = html;
      /** Recursively drops, unwraps, or strips attributes from child nodes. */
      const walk = node => {
        for (const child of Array.from(node.childNodes)) {
          if (child.nodeType === Node.TEXT_NODE) continue;
          if (child.nodeType !== Node.ELEMENT_NODE || FALLBACK_DROP.has(child.localName)) {
            child.remove();
            continue;
          }
          walk(child);
          if (!FALLBACK_TAGS.has(child.localName)) {
            child.replaceWith(...child.childNodes);
            continue;
          }
          const keep = ['class', ...(FALLBACK_ATTRS[child.localName] ?? [])];
          for (const attr of Array.from(child.attributes)) {
            const bad = !keep.includes(attr.name) || ((attr.name === 'href' || attr.name === 'src') && !isSafeUrl(attr.value));
            if (bad) child.removeAttribute(attr.name);
          }
        }
      };
      walk(tpl.content);
      return tpl.innerHTML || CONFIG.EMPTY_EDITOR_HTML;
    }

    /**
     * Escapes ampersands, angle brackets, and double quotes for markup text or double-quoted attributes.
     * @param {*} text Value to escape (converted to string).
     * @returns {string}
     */
    function escapeHtml (text) {
      return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /**
     * Reads a Blob or File as a data URL.
     * @param {Blob} blob Source data.
     * @returns {Promise<string>}
     */
    function readBlobAsDataUrl (blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
        reader.readAsDataURL(blob);
      });
    }

    /**
     * Finds the comment editor (Quill or fallback) that contains an element.
     * @param {Element|null|undefined} el Any element, usually an event target.
     * @returns {Element|null} The editor element, or null when `el` is not inside one.
     */
    function resolveCommentEditor (el) {
      return el?.closest?.('.comments-inline-editor, .ql-editor, .ql-container') ?? null;
    }

    /**
     * Finds the editing surface for a comment field in the live or cloned document.
     * @param {string} fieldId Hidden field id.
     * @param {ParentNode} [root=document] Search root.
     * @returns {Element|null}
     */
    function commentSurface (fieldId, root = document) {
      const container = root.querySelector(`#${CSS.escape(fieldId + '-editor')}`);
      return container?.matches('.comments-inline-editor') ? container : container?.querySelector('.ql-editor') ?? null;
    }

    // ============================================================
    // 4. HtmlBuilder — builds the form markup with plain DOM calls
    // ============================================================

    /**
     * Builds the "Check & Review Form" markup with DOM calls instead of an HTML string.
     * Static methods are small element helpers; instance methods build one piece of the form each.
     */
    class HtmlBuilder {
      /**
       * @param {string|Element} [host='#app'] Mount point or a selector for it.
       */
      constructor(host = '#app') {
        this.host = host;
      }
      /* ---------- static helpers ---------- */

      /**
       * Creates an element.
       * Attribute handling: `false`/null skip the attribute, `true` sets an empty attribute,
       * `class` sets className, `text` sets textContent.
       * @example HtmlBuilder.el('div', {class: 'x', hidden: true, text: 'hi'}, child)
       * @param {string} tag Tag name.
       * @param {Object<string, *>|null} [attrs] Attribute map.
       * @param {...(Node|string|Array|null|false)} kids Children; arrays are flattened one level and null, undefined, and false are skipped.
       * @returns {HTMLElement}
       */
      static el (tag, attrs, ...kids) {
        const node = document.createElement(tag);
        for (const [key, val] of Object.entries(attrs || {})) {
          if (val === false || val == null) continue;
          if (key === 'class') node.className = val;
          else if (key === 'text') node.textContent = val;
          else if (val === true) node.setAttribute(key, '');
          else node.setAttribute(key, val);
        }
        kids.flat().forEach(k => {
          if (k != null && k !== false) node.append(k);
        });
        return node;
      }

      /**
       * Creates a Material Symbols icon span.
       * @param {string} name Ligature name, for example "clear_all".
       * @returns {HTMLSpanElement}
       */
      static icon (name) {
        return HtmlBuilder.el('span', { class: 'material-symbols-sharp', text: name });
      }

      /**
       * Creates the radio and label pairs for a Yes / No / N/A answer group.
       * Binary questions retain a disabled, blank N/A slot to keep the layout aligned.
       * @param {string} name Radio group name.
       * @param {{binary?: boolean, attrs?: Object}} [opts]
       * @returns {Element[]}
       */
      static answerPills (name, { binary = false, attrs = {} } = {}) {
        const { el } = HtmlBuilder;
        return Object.entries(ANSWER_LABELS).flatMap(([value, text]) => {
          const id = `${name}_${value}`;
          const disabled = binary && value === 'na';
          return [
            el('input', { ...attrs, type: 'radio', name, id, value, disabled }),
            el('label', { for: id, text: disabled ? ' ' : text, disabled }),
          ];
        });
      }

      /**
       * Creates the text span used inside buttons.
       * @param {string} text Button label.
       * @returns {HTMLSpanElement}
       */
      static btnText (text) {
        return HtmlBuilder.el('span', { class: 'button-text', text });
      }

      /**
       * Creates a <b> element.
       * @param {string} text Bold text.
       * @returns {HTMLElement}
       */
      static bold (text) {
        return HtmlBuilder.el('b', { text });
      }

      /**
       * Creates the red underline that marks a required field.
       * @returns {HTMLDivElement}
       */
      static underline () {
        return HtmlBuilder.el('div', { class: 'required-field-underline', 'aria-hidden': 'true' });
      }

      /**
       * Creates the peer-review section tooltip.
       * @param {string} text Tooltip text.
       * @returns {HTMLDivElement}
       */
      static tooltip (text) {
        return HtmlBuilder.el('div', { class: 'sec-tooltip', id: 'prTooltip', popover: 'auto' }, HtmlBuilder.el('span', { class: 'tooltip-text', text }));
      }

      /**
       * Creates the screen-reader-only "(required)" hint.
       * @returns {HTMLSpanElement}
       */
      static srOnly () {
        return HtmlBuilder.el('span', { class: 'sr-only', text: '(required)' });
      }

      /**
       * Creates a "Clear" button with the history-delete icon.
       * @param {string} id Button id.
       * @param {string} [testid] Value for data-testid.
       * @returns {HTMLButtonElement}
       */
      static clearBtn (id, testid) {
        const { el, icon, btnText } = HtmlBuilder;
        return el(
          'button',
          { class: 'btn btn-clear', type: 'button', id, 'data-testid': testid },
          icon('clear_all'),
          btnText('Clear')
        );
      }

      /* ---------- section shell ---------- */

      /**
       * Creates a section card.
       * @param {{id: string, cls?: string, prefix: string, hidden?: boolean}} cfg Card settings.
       * @param {...Node} kids Card children.
       * @returns {HTMLDivElement}
       */
      card ({ id, cls, prefix, hidden }, ...kids) {
        return HtmlBuilder.el(
          'div',
          { class: ['card', cls, hidden && 'hidden'].filter(Boolean).join(' '), id, 'data-prefix': prefix },
          ...kids
        );
      }

      /**
       * Creates a section header with a number badge, title, optional count and Clear button,
       * and either a chevron or a close control.
       * @param {Object} cfg Header settings.
       * @param {string} cfg.id Header id.
       * @param {string} cfg.controls Id of the body this header toggles.
       * @param {boolean} cfg.open Initial expanded state.
       * @param {string} cfg.numId Id of the number badge.
       * @param {Node|string} cfg.num Badge content.
       * @param {string} cfg.title Section title.
       * @param {string} [cfg.badgeId] Id of the "0 / N" counter; omitted when the section has none.
       * @param {string} [cfg.clearId] Id of the optional Clear button.
       * @param {string} [cfg.testid] data-testid of the Clear button.
       * @param {boolean} [cfg.tooltip] Whether the header references the peer-review tooltip.
       * @param {boolean} [cfg.close=false] Whether to show a close control instead of a chevron.
       * @returns {HTMLDivElement}
       */
      secHead ({ id, controls, open, numId, num, title, badgeId, clearId, testid, tooltip, close = false }) {
        const { el, icon, clearBtn } = HtmlBuilder;
        return el(
          'div',
          {
            class: ['sec-head', open && 'open', tooltip && 'tooltip-trigger'].filter(Boolean).join(' '),
            id,
            'aria-controls': controls,
            'aria-expanded': String(!!open),
            role: 'button', tabindex: '0', 'aria-describedby': tooltip ? 'prTooltip' : undefined,
          },
          el(
            'div',
            { class: 'sec-left' },
            el('div', { class: 'sec-num', id: numId }, num),
            el('span', { class: 'sec-title', text: title })
          ),
          el('div', { class: 'sec-right' }, badgeId && el('span', { class: 'sec-badge', id: badgeId, text: '0 / 0' })
            , clearId && clearBtn(clearId, testid), !close ? el('div', { class: 'chevron' }, icon('keyboard_arrow_down')) : el('div', { class: 'close', role: 'button', tabindex: '0', 'aria-label': `Close ${title}` }, icon('cancel')))
        );
      }

      /**
       * Creates the collapsible body of a section.
       * @param {string} id Body id (matches the header's aria-controls).
       * @param {boolean} open Initial expanded state.
       * @param {...Node} kids Body children.
       * @returns {HTMLDivElement}
       */
      secBody (id, open, ...kids) {
        return HtmlBuilder.el('div', { class: open ? 'sec-body open' : 'sec-body', id }, ...kids);
      }

      /* ---------- work info cells ---------- */

      /**
       * Creates a Work Information grid cell with a trailing required-field underline.
       * @param {string} cls Extra class name(s).
       * @param {string|null} id Cell id.
       * @param {...Node} kids Cell children placed before the underline.
       * @returns {HTMLDivElement}
       */
      metaCell (cls, id, ...kids) {
        const { el, underline } = HtmlBuilder;
        return el('div', { class: 'meta-cell ' + cls, id }, ...kids, underline());
      }

      /**
       * Creates a labelled text-like input cell.
       * @param {string} cls Cell class.
       * @param {string|null} id Cell id.
       * @param {string} label Label text.
       * @param {string} forId Input id (also the label's `for`).
       * @param {Object<string, *>} inputAttrs Extra or overriding input attributes.
       * @returns {HTMLDivElement}
       */
      textCell (cls, id, label, forId, inputAttrs) {
        const { el } = HtmlBuilder;
        return this.metaCell(
          cls,
          id,
          el('label', { class: 'field-label', for: forId, text: label }),
          el('input', Object.assign({ class: 'field-input', id: forId, type: 'text', autocomplete: 'off' }, inputAttrs))
        );
      }

      /**
       * Creates a labelled <select> cell with a placeholder option first.
       * @param {string} cls Cell class.
       * @param {string} label Label text.
       * @param {string} forId Select id and name.
       * @param {string[]} options Option labels.
       * @param {{text: string, disabled?: boolean}} placeholder First option; disabled when `disabled` is true.
       * @param {boolean} [locked=false] Whether the select starts disabled.
       * @returns {HTMLDivElement}
       */
      selectCell (cls, label, forId, options, placeholder, locked = false) {
        const { el } = HtmlBuilder;
        return this.metaCell(
          cls,
          null,
          el('label', { class: 'field-label', for: forId, text: label }),
          el('div', { class: 'select-wrapper' },
            el(
              'select',
              { class: 'field-input', id: forId, name: forId, required: true, ...(locked ? { disabled: true } : {}) },
              el(
                'option',
                Object.assign({ value: '', selected: true }, placeholder.disabled ? { disabled: true } : {}),
                placeholder.text
              ),
              options.map(o => el('option', { text: o }))
            ),
            el('span', { class: 'material-symbols-sharp', text: locked ? 'do_not_disturb_on' : 'expand_circle_down' })
          )
        );
      }

      /**
       * Creates the Engineer / Engineer-in-Training radio group.
       * @returns {HTMLDivElement}
       */
      roleCell () {
        const { el } = HtmlBuilder;
        /** Returns an [input, label] pair for one role option. */
        const radio = (id, value, label, checked) => [
          el('input', { type: 'radio', name: 'sc_role', id, value, checked }),
          el('label', { for: id, text: label }),
        ];
        return this.metaCell(
          'role-cell',
          null,
          el(
            'div',
            { class: 'field-label', id: 'roleLabel', text: 'Your Role' },
            el(
              'a',
              {
                href: '#',
                class: 'help-link',
                'aria-label': 'Show reference',
                'aria-controls': 'card-re',
                'aria-expanded': 'false',
              },
              el('span', { class: 'material-symbols-sharp', text: 'contact_support' })
            )
          ),
          el(
            'div',
            { class: 'role-selector', role: 'radiogroup', 'aria-labelledby': 'roleLabel' },
            radio('sc_role_eng', 'Engineer', 'Engineer', true),
            radio('sc_role_eit', 'Engineer-in-Training', 'Engineer-in-Training', false)
          )
        );
      }

      /**
       * Creates the Low / Medium / High risk button row.
       * @returns {HTMLDivElement}
       */
      riskCell () {
        const { el } = HtmlBuilder;
        /** Returns one risk toggle button. */
        const btn = (risk, label) =>
          el('button', {
            class: 'risk-btn',
            type: 'button',
            'data-risk': risk,
            'aria-describedby': 'riskLevelLabel',
            'aria-pressed': 'false',
            text: label,
          });
        return this.metaCell(
          'risk-level-cell',
          null,
          el(
            'div',
            { class: 'field-label', id: 'riskLevelLabel', text: 'Risk Level ' },
            el(
              'a',
              {
                href: '#',
                class: 'help-link',
                'aria-label': 'Show reference',
                'aria-controls': 'card-re',
                'aria-expanded': 'false',
              },
              el('span', { class: 'material-symbols-sharp', text: 'contact_support' })
            )
          ),
          el('div', { class: 'risk-row', id: 'riskButtons' }, btn('low', 'Low'), btn('medium', 'Medium'), btn('high', 'High'))
        );
      }

      /* ---------- comments / check / signature blocks ---------- */

      /**
       * Creates one rich-text comment cell with a label, editor container, hidden input, and image gallery.
       * IDs are derived from `base`: `<base>-editor`, `<base>-gallery`, and `for_<base>`; the hidden
       * input uses `base` as both its ID and name.
       * @param {{cellId: string, base: string, label: string, placeholder: string}} cfg Cell settings.
       * @returns {HTMLDivElement}
       */
      commentCell ({ cellId, base, label, placeholder }) {
        const { el } = HtmlBuilder;
        return el(
          'div',
          { class: 'comments-cell', id: cellId },
          el('label', { class: 'field-label', id: 'for_' + base, text: label }),
          el(
            'div',
            { class: 'comments-area' },
            el(
              'div',
              { class: 'rich-text-wrapper' },
              el(
                'div',
                { class: 'ql-container', id: base + '-editor' },
                el('div', {
                  class: 'ql-editor',
                  'data-placeholder': placeholder,
                  tabindex: '0',
                })
              ),
              el('input', { type: 'hidden', name: base, id: base })
            ),
            el('div', { class: 'comments-image-gallery', id: base + '-gallery', 'aria-live': 'polite' })
          )
        );
      }

      /**
       * Creates a two-column grid: reviewer comments on the left, engineer response on the right.
       * @param {string|null} id Grid id.
       * @param {Object} left Overrides for the left cell (see commentCell).
       * @param {Object} right Overrides for the right cell (see commentCell).
       * @returns {HTMLDivElement}
       */
      commentsGrid (id, left, right) {
        const COMMENT_PH = 'Enter comments, corrections, or corrective actions…';
        const RESPONSE_PH = 'Accept / Reject / Address comments…';
        return HtmlBuilder.el(
          'div',
          { class: 'comments-grid', id },
          this.commentCell(Object.assign({ placeholder: COMMENT_PH, label: 'Checker Comments & Corrections' }, left)),
          this.commentCell(Object.assign({ placeholder: RESPONSE_PH, label: 'Engineer Response' }, right))
        );
      }

      /**
       * Creates the "Are all comments and corrections addressed?" Yes / No / N/A row.
       * @param {string} p Section prefix ("ch", "pr", "ir"); radio name is `<p>_c`.
       * @returns {HTMLDivElement}
       */
      addressedRow (p) {
        const { el } = HtmlBuilder;
        return el(
          'div',
          { class: 'check-comments' },
          el('span', { class: 'check-text', text: 'Are all comments and corrections addressed?' }),
          el('div', { class: 'pill-group' }, HtmlBuilder.answerPills(p + '_c', { attrs: { 'data-prefix': p } }))
        );
      }

      /**
       * Left half of a signature grid: date input and typed name input.
       * @param {Object} cfg Settings.
       * @param {string} cfg.p Section prefix; the date and name input IDs are `<p>-date` and `<p>-name`.
       * @param {string} cfg.tid Prefix for data-testid values.
       * @param {string} cfg.nameLabel Label of the name field.
       * @param {string} [cfg.namePlaceholder='Type full name'] Name placeholder.
       * @returns {HTMLDivElement}
       */
      dateNameCell ({ p, tid, nameLabel, namePlaceholder }) {
        const { el, icon, underline, srOnly } = HtmlBuilder;
        return el(
          'div',
          { class: 'sig-cell' },
          el(
            'div',
            { class: 'sig-cell-sub' },
            el('label', { class: 'field-label', for: p + '-date' }, 'Date ', srOnly()),
            el(
              'div',
              { class: 'date-icon-wrap' },
              el(
                'div',
                { class: 'date-input-wrap' },
                el('input', {
                  class: 'field-input',
                  id: p + '-date',
                  name: p + '-date',
                  type: 'date',
                  autocomplete: 'off',
                  required: true,
                  'aria-required': 'true',
                  'data-testid': tid + '-date',
                }),
                underline()
              ),
              icon('event')
            )
          ),
          el(
            'div',
            { class: 'sig-cell-sub' },
            el('label', { class: 'field-label', for: p + '-name' }, nameLabel + ' ', srOnly()),
            el('input', {
              class: 'field-input',
              id: p + '-name',
              name: p + '-name',
              type: 'text',
              placeholder: namePlaceholder || 'Type full name',
              autocomplete: 'name',
              required: true,
              'aria-required': 'true',
              'data-testid': tid + '-name',
            }),
            underline()
          )
        );
      }

      /**
       * Right half of a signature grid: draw / upload tabs, panes, and the hidden data input.
       * @param {Object} cfg Settings.
       * @param {string} cfg.p Section prefix.
       * @param {string} cfg.tid Prefix for data-testid values.
       * @param {string} cfg.labelId Id of the label element.
       * @param {string} cfg.label Label text.
       * @param {string} cfg.uploadAria aria-label for the hidden file input.
       * @param {boolean} cfg.lockTab Disable the tab buttons.
       * @param {boolean} cfg.lockControl Disable the draw-pad and image-chooser buttons.
       * @returns {HTMLDivElement}
       */
      sigCell ({ p, tid, labelId, label, uploadAria, lockTab, lockControl }) {
        const { el, icon, btnText, srOnly } = HtmlBuilder;

        /** Creates one tab button ("draw" or "upload"). */
        const tab = (kind, iconName, title, active) =>
          el(
            'button',
            {
              class: 'btn btn-sig-tab' + (active ? ' active' : ''),
              'data-tab': kind,
              type: 'button',
              id: `${p}Sig${kind === 'draw' ? 'Draw' : 'Upload'}Btn`,
              role: 'tab',
              'aria-label': kind === 'draw' ? 'Draw signature' : 'Upload signature image',
              'aria-selected': String(active),
              'aria-controls': `${p}Sig${kind === 'draw' ? 'Draw' : 'Upload'}Tab`,
              tabindex: active ? '0' : '-1',
              'data-testid': `${tid}-sig-${kind}`,
              title,
              disabled: lockTab,
            },
            icon(iconName)
          );

        const drawPane = el(
          'div',
          {
            class: 'sig-tab-content',
            id: p + 'SigDrawTab',
            role: 'tabpanel',
            'aria-labelledby': p + 'SigDrawBtn',
            tabindex: '-1',
          },
          el(
            'div',
            { class: 'sig-draw-surface', 'data-mode': 'draw', 'data-prefix': p, 'data-testid': tid + '-sig-surface' },
            el(
              'button',
              {
                type: 'button',
                class: 'btn btn-open-modal',
                'data-prefix': p,
                'data-testid': tid + '-sig-open',
                id: lockControl && p + 'SigPad',
                disabled: lockControl,
              },
              icon('stylus_note'),
              btnText('Open signature pad')
            ),
            el(
              'div',
              { class: 'sig-inline-preview', 'aria-hidden': 'true' },
              el('img', {
                alt: '',
                src: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',
              })
            ),
            el(
              'button',
              { class: 'image-thumbnail-remove', type: 'button', 'data-prefix': p, 'aria-label': 'Clear signature' },
              icon('cancel')
            )
          )
        );

        const uploadPane = el(
          'div',
          {
            class: 'sig-tab-content active',
            id: p + 'SigUploadTab',
            role: 'tabpanel',
            'aria-labelledby': p + 'SigUploadBtn',
            tabindex: '0',
          },
          el(
            'div',
            { class: 'sig-upload-area' },
            el('input', {
              type: 'file',
              id: p + 'SigUpload',
              accept: 'image/*',
              hidden: true,
              'aria-label': uploadAria,
              'data-testid': tid + '-sig-file',
            }),
            el(
              'button',
              {
                class: 'btn btn-sig-upload sig-upload-trigger ',
                type: 'button',
                'data-prefix': p,
                id: lockControl && p + 'SigImg',
                'data-testid': tid + '-sig-choose',
                disabled: lockControl,
              },
              icon('upload_file'),
              btnText('Choose Signature Image')
            ),
            el(
              'div',
              { id: p + 'SigPreview', class: 'sig-inline-preview', 'aria-hidden': 'true' },
              el('img', { alt: '' })
            ),
            el(
              'button',
              { class: 'image-thumbnail-remove', type: 'button', 'data-prefix': p, 'aria-label': 'Clear signature' },
              icon('cancel')
            )
          )
        );

        return el(
          'div',
          { class: 'sig-cell' },
          el('div', { class: 'field-label', id: labelId }, label + ' ', srOnly()),
          el(
            'div',
            {
              class: 'signature-pad-container tooltip-trigger',
              id: p + 'SigContainer',
              'data-prefix': p,
              role: 'group',
              'aria-labelledby': labelId,
              'aria-describedby': p + 'SigTooltip',
            },
            el(
              'div',
              { class: 'signature-pad-tabs', role: 'tablist', 'aria-label': 'Signature method' },
              tab('draw', 'signature', 'Draw signature', false),
              tab('upload', 'image', 'Upload signature image', true)
            ),
            drawPane,
            uploadPane
          ),
          el(
            'div',
            { class: 'sig-tooltip', id: p + 'SigTooltip', popover: 'auto' },
            el(
              'ul',
              null,
              el('li', null, HtmlBuilder.bold('Electronic Signature: '), 'Before clicking the "COMPLETE (PDF)" button, upload an image of your signature, or draw your signature here - switch using the tab buttons on the left side of the signature box. '),
              el('li', null, HtmlBuilder.bold('Digital Signature: '), 'If no electronic signature is provided, once the PDF is generated, a signable field is added automatically for you to sign.'),
              el('li', null, 'Both methods comply to EGBC requirements.')
            )
          ),
          el('input', { type: 'hidden', id: p + '_sig_data', name: p + '_sig_data' })
        );
      }

      /**
       * Wraps signature cells in a two-column grid.
       * @param {...Node} cells Grid cells.
       * @returns {HTMLDivElement}
       */
      sigGrid (...cells) {
        return HtmlBuilder.el('div', { class: 'sig-grid' }, ...cells);
      }

      /* ---------- page sections ---------- */

      /**
       * Builds the page header: BC Hydro logo, title, form revision.
       * @returns {HTMLDivElement}
       */
      buildHeader () {
        const { el } = HtmlBuilder;
        return el(
          'header',
          { class: 'header' },
          el(
            'div',
            null,
            el('img', {
              class: 'header-logo',
              src: 'https://www.bchydro.com/content/dam/BCHydro/customer-portal/logos/bchydro/bch-logo-reversed.jpg',
              alt: 'BC Hydro logo',
            })
          ),
          el(
            'div',
            { class: 'header-group' },
            el('div', { class: 'header-title', text: 'Distribution Engineering' }),
            el('div', { class: 'header-sub', text: 'Check & Review Form' }),
            el('div', { class: 'form-revision', text: 'Rev ' + REVISION })
          )
        );
      }

      /**
       * Builds the completion progress strip.
       * @returns {HTMLDivElement}
       */
      buildProgress () {
        const { el, icon } = HtmlBuilder;
        return el(
          'div',
          { class: 'progress-strip', id: 'progressStrip' },
          el('span', { class: 'progress-label', id: 'progressLabel', text: 'Completion' }),
          el('progress', {
            class: 'progress-track',
            id: 'progressBar',
            min: '0',
            max: '100',
            value: '0',
            'aria-labelledby': 'progressLabel progressPct',
          }),
          el('div', { class: 'completion' }, el('span', { class: 'progress-pct', id: 'progressPct', text: '0' }), icon('percent'))
        );
      }

      /**
       * Builds the Work Information card (title, revision, role, risk, deliverable, check level, people).
       * @returns {HTMLDivElement}
       */
      buildInfoCard () {
        const { el, icon } = HtmlBuilder;
        return this.card(
          { id: 'card-info', prefix: 'info' },
          this.secHead({
            id: 'sec-info-head',
            controls: 'sec-info-body',
            open: true,
            numId: 'snum-info',
            num: icon('info_i'),
            title: 'Work Information',
            clearId: 'clearWorkInfoBtn',
          }),
          this.secBody(
            'sec-info-body',
            true,
            el(
              'div',
              { class: 'meta-grid' },
              this.textCell('work-title-cell', null, 'Work Title', 'workTitle', {
                name: 'workTitle',
                placeholder: 'Enter work title...',
                required: true,
              }),
              this.textCell('revision-cell', null, 'Revision', 'revision', {
                name: 'revision',
                type: 'number',
                min: '0',
                max: '9',
                value: '0',
                placeholder: 'Rev. NO...',
                required: true,
              }),
              this.roleCell(),
              this.riskCell(),
              this.selectCell(
                'deliverable-cell',
                'Check / Review Deliverable or Milestone',
                'deliverable',
                [
                  'Memo',
                  'Standard Form',
                  'Settings Sheet',
                  'Preliminary Design',
                  'Detailed Design',
                  'Final Design',
                  'In Construction',
                  'Report',
                ],
                { text: 'Choose an item…' },
              ),
              this.selectCell(
                'review-level-cell',
                'Minimum Check / Review Level',
                'minCheckLevel',
                ['Self-Check', 'Check', 'Peer Review', 'Type 1 Independent Review Required'],
                { text: 'Select Risk Level above…' },
                true,
              ),
              this.textCell('engineer-cell', 'engineer_eit', 'Professional of Record', 'engineer', {
                name: 'engineer',
                placeholder: 'POR name...',
                autocomplete: 'name',
                required: true,
              }),
              this.textCell('ds-cell', 'supervisor', 'Direct Supervisor', 'direct-supervisor', {
                placeholder: 'Direct Supervisor name...',
                autocomplete: 'name',
                disabled: true,
              }),
              this.textCell('checker-cell', 'checker_por', 'Checker', 'checker', {
                placeholder: 'Checker name...',
                autocomplete: 'name',
                disabled: true,
              })
            )
          )
        );
      }

      /**
       * Builds the initially hidden reference card with links to the practice and risk assessments.
       * @returns {HTMLDivElement}
       */
      buildReferenceCard () {
        const { el, icon } = HtmlBuilder;
        const referenceText_1 = el('span', { class: 'reference-text' }, 'For roles and responsibilities related to the checking and reviewing of DE work, refer to ', el('a', {
          href: 'https://bchydro.sharepoint.com/sites/Distribution-Engineering-Doc-Hub/Shared%20Documents/Forms/AllItems.aspx?id=%2Fsites%2FDistribution%2DEngineering%2DDoc%2DHub%2FShared%20Documents%2FEGBC%20Practice%20Documents%2FCheck%20and%20Review%2FDE%20Check%20and%20Review%20Practice%2Epdf&parent=%2Fsites%2FDistribution%2DEngineering%2DDoc%2DHub%2FShared%20Documents%2FEGBC%20Practice%20Documents%2FCheck%20and%20Review',
          target: '_blank',
          rel: 'noopener noreferrer',
        }, el('strong', { text: 'DE Check and Review Practice' })));
        const referenceText_2 = el(
          'span',
          { class: 'reference-text' },
          'Work shall be risk-assessed in accordance with the ',
          el(
            'a',
            {
              href: 'https://bchydro.sharepoint.com/:x:/r/sites/Distribution-Engineering-Doc-Hub/_layouts/15/Doc.aspx?sourcedoc=%7B9936CBEA-4D26-497C-B9F9-42D27D48B004%7D&file=DE%20Global%20Risk%20Assessment.xlsx&action=default&mobileredirect=true',
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            el('strong', { text: 'DE Global Risk Assessment' })
          ),
          ' sheet. For work not listed in the sheet, a ',
          el(
            'a',
            {
              href: 'https://bchydro.sharepoint.com/:x:/r/sites/engineering/_layouts/15/Doc.aspx?sourcedoc=%7B1DF83BB6-1350-40A3-B01A-2A6F9D66A084%7D&file=Risk%20Assessment%20-%20Project%20Based%20Work.xlsx&action=default&mobileredirect=true',
              target: '_blank',
              rel: 'noopener noreferrer',
            },
            el('strong', { text: 'Risk Assessment - Project Based Work' })
          ),
          ' shall be completed.'
        );
        const reference = (text) => el('div', { class: 'reference' }, el('div', {
          class: 'reference-bullet', text: "◯",
        }), text);

        return this.card(
          { id: 'card-re', prefix: 're', hidden: true },
          this.secHead({
            id: 'sec-re-head',
            controls: 'sec-re-body',
            open: false,
            numId: 'snum-re',
            num: icon('asterisk'),
            title: 'Reference',
            close: true,
          }),
          this.secBody('sec-re-body', true, el('div', { id: 're-rows', 'data-section': 're' }, reference(referenceText_1), reference(referenceText_2)))
        );
      }

      /**
       * Builds Section 2 (Direct Supervision).
       * It sits inside Section 1's body, as in the source markup.
       * @returns {HTMLDivElement}
       */
      buildDirectSupervisionCard () {
        return this.card(
          { id: 'card-ds', prefix: 'ds', hidden: true },
          this.secHead({
            id: 'sec2-head',
            controls: 's2',
            open: false,
            numId: 'snum-2',
            num: '2',
            title: 'Direct Supervision',
            badgeId: 'badge-2',
            clearId: 'clearSec2Btn',
            testid: 'clear-sec2',
          }),
          this.secBody('s2', false, HtmlBuilder.el('div', { id: 'ds-rows', 'data-section': 'ds' }))
        );
      }

      /**
       * Builds Section 1 (Self-Check), including nested Section 2 and the engineer signature grid.
       * @returns {HTMLDivElement}
       */
      buildSelfCheckCard () {
        return this.card(
          { id: 'card-sc', prefix: 'sc' },
          this.secHead({
            id: 'sec1-head',
            controls: 's1',
            open: true,
            numId: 'snum-1',
            num: '1',
            title: 'Self-Check',
            badgeId: 'badge-1',
            clearId: 'clearSec1Btn',
            testid: 'clear-sec1',
          }),
          this.secBody(
            's1',
            true,
            HtmlBuilder.el('div', { id: 'sc-rows', 'data-section': 'sc' }),
            this.buildDirectSupervisionCard(),
            this.sigGrid(
              this.dateNameCell({ p: 'sc', tid: 'sc', nameLabel: 'Name (Engineer)' }),
              this.sigCell({
                p: 'sc',
                tid: 'sc',
                labelId: 'sc_sig',
                label: 'Signature (Engineer)',
                uploadAria: 'Upload Engineer signature image',
                lockTab: false,
                lockControl: false,
              })
            )
          )
        );
      }

      /**
       * Builds Section 3 (Check): rows, "No" notice, comments, addressed question, checker signature.
       * @returns {HTMLDivElement}
       */
      buildCheckCard () {
        const { el, icon, bold } = HtmlBuilder;
        return this.card(
          { id: 'card-ch', prefix: 'ch', hidden: true },
          this.secHead({
            id: 'sec3-head',
            controls: 's3',
            open: false,
            numId: 'snum-3',
            num: '3',
            title: 'Check',
            badgeId: 'badge-3',
            clearId: 'clearSec3Btn',
            testid: 'clear-sec3',
          }),
          this.secBody(
            's3',
            false,
            el('div', { id: 'ch-rows', 'data-section': 'ch' }),
            el(
              'div',
              { class: 'notice warn hidden', id: 'chNotice', role: 'alert', 'aria-live': 'polite' },
              icon('warning'),
              el(
                'span',
                null,
                bold('Attention:'),
                ' A "No" answer requires your ',
                bold('Team Lead'),
                ' to complete a Peer Review for acceptance.'
              )
            ),
            this.commentsGrid(
              'commentsGrid',
              { cellId: 'commentsCell1', base: 'checkerComments' },
              { cellId: 'commentsCell2', base: 'engineerResponse' }
            ),
            this.addressedRow('ch'),
            this.sigGrid(
              this.dateNameCell({ p: 'ch', tid: 'ch', nameLabel: 'Name (Checker)' }),
              this.sigCell({
                p: 'ch',
                tid: 'ch',
                labelId: 'ch_sig',
                label: 'Signature (Checker)',
                uploadAria: 'Upload checker signature image',
                lockTab: true,
                lockControl: true,
              })
            )
          )
        );
      }

      /**
       * Builds Section 4 (Peer Review).
       * @returns {HTMLDivElement}
       */
      buildPeerReviewCard () {
        const { el, icon, bold, tooltip } = HtmlBuilder;
        return this.card(
          { id: 'card-pr', prefix: 'pr', hidden: true },
          this.secHead({
            id: 'sec4-head',
            controls: 's4',
            open: false,
            numId: 'snum-4',
            num: '4',
            title: 'Peer Review',
            badgeId: 'badge-4',
            clearId: 'clearSec4Btn',
            testid: 'clear-sec4',
            tooltip: true,
          }),
          this.secBody(
            's4',
            false,
            el(
              'div',
              { class: 'sec-banner' },
              el(
                'div',
                { class: 'notice warn', id: 'prType1Notice', role: 'note' },
                icon('warning'),
                el(
                  'span',
                  null,
                  bold('Note:'),
                  ' This section applies when the POR requests an ',
                  bold('additional'),
                  ' peer review by another professional engineer, ',
                  bold('at any risk level'),
                  '. ',
                  bold('NOT'),
                  ' for the Type 1 High Risk Work Independent Review.'
                )
              )
            ),
            el('div', { id: 'pr-rows', 'data-section': 'pr' }),
            this.commentsGrid(
              null,
              { cellId: 'commentsCell3', base: 'reviewerComments', label: 'Reviewer Comments & Corrections' },
              { cellId: 'commentsCell4', base: 'engineerResponse_2' }
            ),
            this.addressedRow('pr'),
            this.sigGrid(
              this.dateNameCell({ p: 'pr', tid: 'pr', nameLabel: 'Name (Peer Reviewer)' }),
              this.sigCell({
                p: 'pr',
                tid: 'pr',
                labelId: 'pr_sig',
                label: 'Signature (Peer Reviewer)',
                uploadAria: 'Upload Peer Reviewer signature image',
                lockTab: true,
                lockControl: true,
              })
            )
          ),
          tooltip('Click here to expand for additional peer review by another qualified professional engineer')
        );
      }

      /**
       * Builds Section 5 (Independent Structural Review). Its signature cell is a seal placeholder:
       * the reviewer signs and seals after the PDF is created.
       * @returns {HTMLDivElement}
       */
      buildIndependentReviewCard () {
        const { el, srOnly } = HtmlBuilder;
        return this.card(
          { id: 'card-ir', prefix: 'ir', hidden: true },
          this.secHead({
            id: 'sec5-head',
            controls: 's5',
            open: false,
            numId: 'snum-5',
            num: '5',
            title: 'Independent Structural Review',
            badgeId: 'badge-5',
            clearId: 'clearSec5Btn',
            testid: 'clear-sec5',
          }),
          this.secBody(
            's5',
            false,
            el('div', { id: 'ir-rows', 'data-section': 'ir' }),
            this.commentsGrid(
              null,
              { cellId: 'commentsCell5', base: 'ind_reviewerComments', label: 'Reviewer Comments & Corrections' },
              { cellId: 'commentsCell6', base: 'ind_engineerResponse_2' }
            ),
            this.addressedRow('ir'),
            this.sigGrid(
              this.dateNameCell({ p: 'ir', tid: 'ir', nameLabel: 'Name (Independent Reviewer)' }),
              el(
                'div',
                { class: 'sig-cell' },
                el('div', { class: 'field-label', id: 'ir_sig' }, 'Signature and Seal (Independent Reviewer) ', srOnly()),
                el(
                  'div',
                  {
                    class: 'signature-pad-container tooltip-trigger',
                    id: 'irSigContainer',
                    'data-prefix': 'ir',
                    role: 'group',
                    'aria-labelledby': 'ir_sig',
                    'aria-describedby': 'irSigTooltip'
                  },
                  el('div', { class: 'seal', text: 'S&S after converting to PDF' })
                ),
                el(
                  'div',
                  { class: 'sig-tooltip', id: 'irSigTooltip', popover: 'auto' },
                  el(
                    'ul',
                    null,
                    el('li', null, 'Digital Signature: a signable field will be automatically provided for you to sign once pdf file is generated.')
                  )
                )
              )
            )
          )
        );
      }

      /**
       * Builds Section 6 (Tier 1 Reviewer assignment and Team Lead signature).
       * @returns {HTMLDivElement}
       */
      buildFinalCard () {
        return this.card(
          { id: 'card-final', prefix: 'fT1', hidden: true },
          this.secHead({
            id: 'sec6-head',
            controls: 's6',
            open: false,
            numId: 'snum-6',
            num: '6',
            title: 'Team Lead: Tier 1 Reviewer Appointment & Signature',
            clearId: 'clearSec6Btn',
            testid: 'clear-sec6',
          }),
          this.secBody(
            's6',
            false,
            this.sigGrid(
              this.dateNameCell({ p: 'fT1', tid: 'fT1', nameLabel: 'Assigned Type 1 Reviewer', namePlaceholder: 'Full name' }),
              this.sigCell({
                p: 'fT1',
                tid: 'fT1',
                labelId: 'fT1Sig',
                label: 'DE TL Signature',
                uploadAria: 'Upload Team Lead signature image',
                lockTab: false,
                lockControl: false,
              })
            )
          )
        );
      }

      /**
       * Builds the global notice banner (shown by Toast).
       * @returns {HTMLDivElement}
       */
      buildGlobalNotice () {
        const { el, icon } = HtmlBuilder;
        return el(
          'div',
          { class: 'notice info hidden', id: 'globalNotice', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' },
          icon('info'),
          el('div', { id: 'globalNoticeText' }),
          el(
            'div',
            { class: 'notice-actions' },
            el(
              'button',
              {
                class: 'notice-close',
                type: 'button',
                'aria-label': 'Dismiss notice',
                id: 'dismissNoticeBtn',
                'data-testid': 'dismiss-notice',
              },
              icon('cancel')
            )
          )
        );
      }

      /**
       * Builds the signature drawing modal (canvas, Close, Clear, Save).
       * @returns {HTMLDivElement}
       */
      buildSigModal () {
        const { el, icon, btnText } = HtmlBuilder;
        return el(
          'div',
          { class: 'sig-modal', id: 'sigModal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sigModalTitle' },
          el('div', { class: 'sig-modal-backdrop', 'data-action': 'close-sig-modal', 'aria-hidden': 'true' }),
          el(
            'div',
            { class: 'sig-modal-panel', role: 'document' },
            el(
              'div',
              { class: 'sig-modal-head' },
              el('div', { class: 'sig-modal-title', id: 'sigModalTitle', text: 'Draw Signature' }),
              el('button', { class: 'btn btn-clear', type: 'button', 'data-action': 'close-sig-modal' }, icon('close'), btnText('Close'))
            ),
            el(
              'div',
              { class: 'sig-modal-body' },
              el(
                'div',
                { class: 'sig-modal-canvas-wrap' },
                el('canvas', {
                  id: 'sigModalCanvas',
                  class: 'signature-canvas',
                })
              )
            ),
            el(
              'div',
              { class: 'sig-modal-actions' },
              el(
                'button',
                { class: 'btn btn-clear', type: 'button', 'data-action': 'clear-sig-modal' },
                icon('clear_all'),
                btnText('Clear')
              ),
              el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'save-sig-modal' }, icon('save'), btnText('Save'))
            )
          )
        );
      }

      /**
       * Builds the bottom action bar (Reset, hidden submit, Save PDF, Save snapshot).
       * @returns {HTMLDivElement}
       */
      buildActions () {
        const { el, icon, btnText } = HtmlBuilder;
        return el(
          'div',
          { class: 'actions' },
          el(
            'div',
            null,
            el(
              'button',
              { class: 'btn btn-clear', type: 'button', id: 'resetFormBtn', 'data-testid': 'reset-form' },
              icon('restore_page'),
              btnText('Reset Form')
            ),
            el('button', { type: 'submit', style: 'display: none;', text: 'hidden' })
          ),
          el(
            'div',
            null,
            el(
              'button',
              { class: 'btn btn-ghost', type: 'button', id: 'exportPdfBtn', 'data-testid': 'export-pdf' },
              icon('picture_as_pdf'),
              btnText('Complete (PDF)')
            ),
            el(
              'button',
              { class: 'btn btn-primary', type: 'button', id: 'saveSnapshotBtn', 'data-testid': 'save-snapshot' },
              icon('save'),
              btnText('Save Progress')
            )
          )
        );
      }

      initializeAnalytics () {
        // Create the first script element (external gtag.js)
        const script1 = document.createElement('script');
        script1.async = true;
        script1.src = 'https://www.googletagmanager.com/gtag/js?id=G-MYQM69XE6F';

        // Create the second script element (inline configuration)
        const script2 = document.createElement('script');
        script2.textContent = `window.dataLayer = window.dataLayer || [];
          function gtag() { dataLayer.push(arguments); }
          gtag('js', new Date());
          gtag('config', 'G-MYQM69XE6F');
        `;

        // Insert scripts into head using modern DOM manipulation
        const head = document.head || document.getElementsByTagName('head')[0];
        [script1, script2].forEach(script => head.appendChild(script));
      }

      updateRevision () {
        const revisionElement = document.getElementById('formRevision');
        if (revisionElement) {
          revisionElement.textContent = REVISION;
        }
      }

      /* ---------- assemble ---------- */

      /**
       * Assembles the whole form.
       * @returns {HTMLFormElement} The detached <form id="check_form"> element.
       */
      build () {
        const { el } = HtmlBuilder;
        return el(
          'div',
          { class: 'shell', id: 'check_form' },
          this.buildHeader(),
          el(
            'form',
            { id: 'main' },
            this.buildProgress(),
            // Reader-mode summary: plain-text mirror of the form, kept in sync by script
            //el('article', { id: 'readerSummary', class: 'sr-only', 'aria-label': 'Form summary (text version)' }),
            // Validation announcer
            el('div', { role: 'alert', 'aria-live': 'assertive', id: 'validationMessages', class: 'sr-only' }),
            this.buildInfoCard(),
            this.buildReferenceCard(),
            this.buildSelfCheckCard(),
            this.buildCheckCard(),
            this.buildPeerReviewCard(),
            this.buildIndependentReviewCard(),
            this.buildFinalCard(),
            this.buildGlobalNotice(),
            this.buildSigModal(),
            this.buildActions(),
            this.initializeAnalytics(),
            this.updateRevision(),
          )
        );
      }

      /**
       * Builds the form and appends it to the host (falls back to document.body).
       * @returns {HTMLFormElement} The mounted form.
       */
      mount () {
        const host = typeof this.host === 'string' ? document.querySelector(this.host) : this.host;
        const form = this.build();
        (host || document.body).append(form);
        return form;
      }
    }

    // ============================================================
    // 5. Toast (global notice)
    // ============================================================

    /** Shows short messages in the global notice banner and hides them after a delay. */
    class Toast {
      #el;
      #text;
      #timer = null;

      /**
       * @param {HTMLElement|null} el Notice container.
       * @param {HTMLElement|null} textEl Element that receives the message.
       */
      constructor(el, textEl) {
        this.#el = el;
        this.#text = textEl;
      }

      /**
       * Shows a message. The message is written with innerHTML, so callers pass trusted markup only.
       * @param {string} msg Message (HTML allowed).
       * @param {'info'|'success'|'error'|'warn'} [type='info'] Style variant.
       * @param {number} [duration=5000] Milliseconds before it hides itself.
       * @returns {void}
       */
      show (msg, type = 'info', duration = DURATION) {
        if (!this.#el || !this.#text) return;
        this.#text.innerHTML = msg;
        this.#el.classList.remove('hidden', 'info', 'success', 'error', 'warn');
        this.#el.classList.add(type);
        clearTimeout(this.#timer);
        this.#timer = setTimeout(() => this.hide(), duration);
      }

      /**
       * Hides the banner and cancels the pending auto-hide.
       * @returns {void}
       */
      hide () {
        if (!this.#el) return;
        this.#el.classList.add('hidden');
        clearTimeout(this.#timer);
      }
    }

    // ============================================================
    // 6. SignatureManager — tabs, uploads, draw modal, previews, gating
    // ============================================================

    /**
     * Owns everything about signatures: the draw / upload tabs, file validation,
     * the drawing modal with its pen model, inline previews, and locking.
     */
    class SignatureManager {
      #host;
      #modal;
      #canvas;
      #title;
      #activePrefix = null;
      #rafId = 0;
      #frame = null;
      #scheduleFrame = null;
      #stopRaf = null;
      #resetStroke = null;
      #lastTsReset = null;
      #focusHandler = null;
      #trapTimer = null;
      #returnFocus = null;

      /**
       * @param {CheckForm} host Owning form (used for toasts and element lookups).
       */
      constructor(host) {
        this.#host = host;
        this.#modal = getById('sigModal');
        this.#canvas = getById('sigModalCanvas');
        this.#title = getById('sigModalTitle');
      }

      /**
       * Wires the canvas pen, upload controls, and tooltip triggers.
       * @returns {void}
       */
      init () {
        if (this.#canvas) { this.#setupCanvasDrawing(); }
        this.#bindUploadControls();
        this.#setupTooltip();
      }

      // ---------- Tabs ----------

      /**
       * Activates one signature tab (draw or upload) and shows its pane.
       * @param {HTMLElement|null} tabBtn The tab button to activate.
       * @returns {void}
       */
      setTab (tabBtn) {
        if (!tabBtn) return;
        const container = tabBtn.closest('.signature-pad-container');
        const tabContent = tabBtn.getAttribute('aria-controls');
        container.querySelectorAll('.btn-sig-tab').forEach(b => {
          const isActive = b === tabBtn;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-selected', isActive ? 'true' : 'false');
          b.setAttribute('tabindex', isActive ? '0' : '-1');
        });
        container.querySelectorAll('.sig-tab-content').forEach(c => {
          c.classList.toggle('active', c.id === tabContent);
        });
      }

      // ---------- Upload ----------

      /**
       * Binds click, change, and drag-and-drop on every signature upload area.
       * @returns {void}
       */
      #bindUploadControls () {
        queryAll('.sig-upload-trigger').forEach(trigger => {
          const prefix = trigger.getAttribute('data-prefix');
          if (!prefix) return;
          const uploadInput = getById(`${prefix}SigUpload`);
          const container = getById(`${prefix}SigContainer`);
          const uploadArea = container?.querySelector('.sig-upload-area');
          trigger.addEventListener('click', e => {
            e.preventDefault();
            uploadInput?.click();
          });
          if (uploadInput) {
            uploadInput.addEventListener('change', e => this.#handleUpload(e, prefix));
          }
          if (uploadArea && uploadInput) {
            // Stop the browser from navigating to a dropped file.
            ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(evt => {
              uploadArea.addEventListener(evt, ev => {
                ev.preventDefault();
                ev.stopPropagation();
              });
            });
            uploadArea.addEventListener('drop', ev => {
              const files = ev.dataTransfer?.files;
              if (files?.length) {
                uploadInput.files = files;
                uploadInput.dispatchEvent(new Event('change', { bubbles: true }));
              }
            });
          }
        });
      }

      /**
       * Reads a chosen signature file as a data URL and stores it.
       * @param {Event} e The file input's change event.
       * @param {string} prefix Section prefix.
       * @returns {Promise<void>}
       */
      async #handleUpload (e, prefix) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!this.#validateFile(file)) {
          e.target.value = '';
          return;
        }
        try {
          this.setSignature(prefix, await readBlobAsDataUrl(file), 'upload');
        } catch {
          this.#host.showToast('Failed to read image file.', 'error');
        }
      }

      /**
       * Checks a signature file's type and size, showing a toast on failure.
       * @param {File} file Chosen file.
       * @returns {boolean} True when the file is acceptable.
       */
      #validateFile (file) {
        if (!CONFIG.SIGNATURE_FILE_TYPES.includes(file.type)) {
          this.#host.showToast('Please upload a PNG, JPEG, GIF, or WEBP image.', 'error');
          return false;
        }
        if (file.size > CONFIG.SIGNATURE_MAX_SIZE) {
          this.#host.showToast('Image must be under 5MB.', 'error');
          return false;
        }
        return true;
      }

      // ---------- Data / previews ----------

      /**
       * Returns the hidden input that holds a section's signature data URL.
       * @param {string} prefix Section prefix.
       * @returns {HTMLInputElement|null}
       */
      #dataInput (prefix) {
        return getById(`${prefix}_sig_data`);
      }

      /**
       * Returns the draw surface (preview area) of a section.
       * @param {string} prefix Section prefix.
       * @returns {Element|null}
       */
      getSurface (prefix) {
        return query(`.sig-draw-surface[data-prefix="${prefix}"]`);
      }

      /**
       * Shows or clears the inline signature preview and switches to the matching tab.
       * Hides an open signature tooltip when a signature is added.
       * @param {string} prefix Section prefix.
       * @param {string} dataUrl Image data URL, or '' to clear.
       * @param {'draw'|'upload'} [tab='draw'] Tab to activate for a saved signature.
       * @returns {void}
       */
      setPreview (prefix, dataUrl, tab = 'draw') {
        const surface = this.getSurface(prefix);
        const container = surface?.closest('.signature-pad-container');
        if (!container) return;
        container.querySelectorAll('.sig-draw-surface, .sig-upload-area').forEach(area => {
          const img = area.querySelector('.sig-inline-preview img');
          if (!img) return;
          if (dataUrl) img.src = dataUrl;
          else img.removeAttribute('src');
          area.classList.toggle('has-signature', !!dataUrl);
        });
        const tooltip = getById(container.getAttribute('aria-describedby'));
        if (dataUrl && tooltip?.matches(':popover-open')) tooltip.hidePopover();
        const tabBtn = container.querySelector(`.btn-sig-tab[data-tab="${dataUrl ? tab : 'upload'}"]`);
        if (tabBtn) this.setTab(tabBtn);
      }

      /**
       * Stores a section's signature and updates its preview.
       * @param {string} prefix Section prefix.
       * @param {string} dataUrl Image data URL, or '' to clear.
       * @param {'draw'|'upload'} [tab] Tab to activate for a saved signature.
       * @returns {void}
       */
      setSignature (prefix, dataUrl, tab) {
        const dataInput = this.#dataInput(prefix);
        if (dataInput) dataInput.value = dataUrl;
        this.setPreview(prefix, dataUrl, tab);
      }

      /**
       * Removes a section's signature data and preview.
       * @param {string} prefix Section prefix.
       * @returns {void}
       */
      clearInline (prefix) {
        this.setSignature(prefix, '');
        const uploadInput = getById(`${prefix}SigUpload`);
        if (uploadInput) uploadInput.value = '';
      }

      /**
       * Re-renders every preview from the hidden inputs (after a snapshot loads).
       * @returns {void}
       */
      refreshPreviews () {
        CONFIG.SIG_PREFIXES.forEach(prefix => {
          this.setPreview(prefix, this.#dataInput(prefix)?.value || '');
        });
      }

      // ---------- Gating (ch / pr / ir signatures unlock when the
      // "comments addressed" question is Yes or N/A) ----------

      /**
       * Tells whether a section's signature may be used.
       * Check, Peer Review, and Independent Review unlock when "comments addressed" is Yes or N/A.
       * @param {string} prefix Section prefix.
       * @returns {boolean}
       */
      isEnabledByComments (prefix) {
        if (prefix !== 'ch' && prefix !== 'pr' && prefix !== 'ir') return true;
        const yes = this.#host.elements[`${prefix}CYes`];
        const na = this.#host.elements[`${prefix}CNa`];
        return !!(yes?.checked || na?.checked);
      }

      /**
       * Locks or unlocks every control in a section's signature widget.
       * Locking also empties file inputs.
       * @param {string} prefix Section prefix.
       * @param {boolean} enabled True to unlock.
       * @returns {void}
       */
      setEnabled (prefix, enabled) {
        const container = getById(`${prefix}SigContainer`);
        if (!container) return;

        container.classList.toggle('is-locked', !enabled);
        container.setAttribute('aria-disabled', enabled ? 'false' : 'true');
        container.querySelectorAll('button, input[type="file"]').forEach(el => {
          el.disabled = !enabled;
          if (el instanceof HTMLInputElement && !enabled) el.value = '';
        });

      }

      /**
       * Applies the comments-addressed rule to one section's signature widget.
       * @param {string} prefix Section prefix.
       * @returns {void}
       */
      updateGating (prefix) {
        this.setEnabled(prefix, this.isEnabledByComments(prefix));
        this.updatingCommentsTextColor(prefix);
      }

      /**
       * Updates the color of the comments text based on the comments-addressed rule.
       * @param {string} prefix Section prefix.
       * @returns {void}
       */
      updatingCommentsTextColor (prefix) {
        const card = getById(`card-${prefix}`);
        const commentsText = card?.querySelector('.check-comments .check-text');
        if (commentsText) {
          commentsText.style.color = this.isEnabledByComments(prefix) ? 'var(--color-primary)' : 'var(--color-error)';
        }
      }

      /**
       * Checks that every applicable Check / Peer / Independent section has its signature unlocked.
       * @returns {boolean} False when an applicable section is still locked.
       */
      allOpenEnabled () {
        for (const prefix of ['ch', 'pr', 'ir']) {
          if (this.#host.isSectionActive(getById(`card-${prefix}`)) && !this.isEnabledByComments(prefix)) return false;
        }
        return true;
      }

      // ---------- Signature Tooltip ----------
      /**
       * Attaches delayed show and hide handlers to tooltip triggers and their popovers.
       * Signature tooltips are suppressed while their container has a signature.
       * @returns {void}
       */
      #setupTooltip () {
        const
          SHOW_DELAY = 150,
          HIDE_DELAY = 100;

        for (const trigger of document.querySelectorAll('.tooltip-trigger')) {

          const tooltip = document.getElementById(trigger.getAttribute('aria-describedby'));

          let showTimer, hideTimer;

          const show = () => {
            clearTimeout(hideTimer);
            clearTimeout(showTimer);
            showTimer = setTimeout(() => {
              if (trigger.matches('.signature-pad-container') && trigger.querySelector('.has-signature')) return;
              tooltip?.showPopover();
            }, SHOW_DELAY);
          }

          const hide = () => {
            clearTimeout(showTimer);
            // A delay before hiding lets the pointer travel onto the tooltip
            // itself without it disappearing (WCAG 1.4.13: content must be hoverable)
            hideTimer = setTimeout(() => {
              if (tooltip?.matches(':popover-open')) {
                tooltip?.hidePopover();
              }
              // if (tooltipArrow?.matches(':popover-open')) {
              //   tooltipArrow?.hidePopover();
              // }
            }, HIDE_DELAY);
          }

          trigger.addEventListener('mouseenter', show);
          trigger.addEventListener('mouseleave', hide);
          trigger.addEventListener('focus', show);
          trigger.addEventListener('blur', hide);

          // Keep the tooltip open while the pointer is over it
          tooltip?.addEventListener('mouseenter', () => clearTimeout(hideTimer));
          tooltip?.addEventListener('mouseleave', hide);

        }
      }

      // ---------- Modal ----------

      /**
       * @returns {boolean} True while the drawing modal is open.
       */
      isOpen () {
        return !!this.#modal?.classList.contains('open');
      }

      /**
       * Opens the drawing modal for a section, loading any saved signature onto the canvas.
       * @param {string} prefix Section prefix.
       * @returns {void}
       */
      open (prefix) {
        if (!this.#modal || !this.#canvas) return;
        this.#activePrefix = prefix;
        this.#returnFocus = document.activeElement;
        if (this.#title) this.#title.textContent = 'Draw signature';
        this.#modal.classList.add('open');
        this.#modal.dataset.prefix = prefix;
        this.#resizeCanvas();
        this.#loadDataUrl(this.#dataInput(prefix)?.value || '');
        this.#lastTsReset?.();
        this.#installFocusTrap();
        this.#modal.querySelector('[data-action="close-sig-modal"]')?.focus?.();
      }

      /**
       * Closes the drawing modal, optionally saving the canvas, and restores focus.
       * @param {boolean} save True to store the drawing as the section's signature.
       * @returns {void}
       */
      close (save) {
        if (!this.#modal || !this.#canvas) return;
        const prefix = this.#activePrefix;
        if (save && prefix) {
          const { width, height } = this.#canvas;
          const px = this.#canvas.getContext('2d').getImageData(0, 0, width, height).data;
          let blank = true;
          for (let i = 3; i < px.length; i += 4) if (px[i]) { blank = false; break; }
          this.setSignature(prefix, blank ? '' : this.#canvas.toDataURL());
        }
        this.#modal.classList.remove('open');
        this.#activePrefix = null;
        this.#stopRaf?.();
        this.#resetStroke?.();
        this.#uninstallFocusTrap();
        const back = this.#returnFocus;
        this.#returnFocus = null;
        if (back?.isConnected) back.focus?.();
      }

      /**
       * Erases the canvas.
       * @returns {void}
       */
      clearCanvas () {
        if (!this.#canvas) return;
        const { width, height } = this.#getCssSize(this.#canvas);
        // The 2D transform already scales by devicePixelRatio, so clearing in CSS pixels covers the bitmap.
        this.#canvas.getContext('2d').clearRect(0, 0, width, height);
      }

      // ---------- Modal focus trap ----------

      /**
       * Keeps Tab and Shift+Tab inside the modal while it is open.
       * @returns {void}
       */
      #installFocusTrap () {
        this.#uninstallFocusTrap();
        const modal = this.#modal;
        const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
        this.#focusHandler = e => {
          if (e.key !== 'Tab') return;
          const focusables = Array.from(modal.querySelectorAll(FOCUSABLE)).filter(el => !el.disabled);
          if (!focusables.length) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          // Wrap focus at either end of the tab order.
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        };
        document.addEventListener('keydown', this.#focusHandler);
        clearTimeout(this.#trapTimer);
        this.#trapTimer = setTimeout(() => {
          modal.querySelector(FOCUSABLE)?.focus();
        }, 50);
      }

      /**
       * Removes the focus trap listener and its pending timer.
       * @returns {void}
       */
      #uninstallFocusTrap () {
        if (this.#focusHandler) {
          document.removeEventListener('keydown', this.#focusHandler);
          this.#focusHandler = null;
        }
        clearTimeout(this.#trapTimer);
      }

      // ---------- Canvas ----------

      /**
       * Returns an element's layout size in CSS pixels.
       * @param {HTMLElement} canvas Element to measure.
       * @returns {{width: number, height: number}}
       */
      #getCssSize (canvas) {
        const rect = canvas.getBoundingClientRect();
        return {
          width: canvas.offsetWidth || rect.width,
          height: canvas.offsetHeight || rect.height,
        };
      }

      /**
       * Sizes the canvas bitmap for the current display density.
       * @returns {void}
       */
      #resizeCanvas () {
        const canvas = this.#canvas;
        if (!canvas) return;
        const { width: cssW, height: cssH } = this.#getCssSize(canvas);
        if (!cssW || !cssH) return;
        // HiDPI scaling: the bitmap gets cssSize * devicePixelRatio pixels so strokes stay sharp,
        // and setTransform(dpr, ...) makes drawing code keep working in CSS pixels.
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 2;
      }

      /**
       * Draws a saved signature onto the (cleared) canvas, stretched to the canvas size.
       * @param {string} dataUrl Image data URL, or '' for a blank canvas.
       * @returns {void}
       */
      #loadDataUrl (dataUrl) {
        this.clearCanvas();
        if (!dataUrl) return;
        const canvas = this.#canvas;
        const ctx = canvas.getContext('2d');
        const { width: cssW, height: cssH } = this.#getCssSize(canvas);
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, cssW, cssH);
        img.src = dataUrl;
      }

      /**
       * Sets up the pen: pointer events plus an animation-frame loop.
       *
       * Pen model, evaluated once per frame:
       *   1. "Lazy" brush: the brush follows the pointer on a leash of `lazyRadius` px.
       *      While the pointer is inside the leash the brush stays put, which hides hand jitter.
       *   2. Position smoothing: the brush moves toward its target by an exponential factor
       *      (see expSmoothingFactor), so motion is frame-rate independent.
       *   3. Width from speed: fast strokes get thinner, slow strokes thicker (like a pen).
       *   4. Stroke is drawn as quadratic curves through midpoints, which removes corners.
       * @returns {void}
       */
      #setupCanvasDrawing () {
        const canvas = this.#canvas;
        const ctx = canvas.getContext('2d');
        const TARGET_DT_MS = 1000 / 60; // fallback frame time (60 fps)
        const lazyRadius = 6; // px the pointer can move before the brush follows
        const friction = 0.02; // 0..1; damps the brush slightly so it trails the pointer
        const posSmoothingHz = 26; // higher = brush catches up faster
        const widthSmoothingHz = 26; // higher = width reacts to speed faster
        const minWidth = 4.0; // px, at or above speedForMinWidth
        const maxWidth = 12.0; // px, when nearly still
        const speedForMinWidth = 1100; // px/s at which the line reaches minWidth

        let drawing = false;
        let hasPointer = false;
        let pointer = { x: canvas.width * 0.5, y: canvas.height * 0.5 };
        let brush = { ...pointer };
        let prevBrush = { ...brush };
        let currentWidth = maxWidth;
        let lastTs = performance.now();
        let prevMid = null;

        /**
         * Exponential smoothing factor: the share of the remaining gap to close this frame.
         *   alpha = 1 - e^(-hz * dt)
         * Because it uses elapsed time `dt`, the motion feels the same at 30, 60, or 144 fps.
         * Small hz*dt gives alpha ~ hz*dt (slow); large hz*dt gives alpha -> 1 (snap).
         * @param {number} hz Smoothing rate in 1/s.
         * @param {number} dtSec Frame time in seconds.
         * @returns {number} Value between 0 and 1.
         */
        const expSmoothingFactor = (hz, dtSec) => 1 - Math.exp(-hz * dtSec);

        /** Converts a pointer event to canvas-relative CSS pixel coordinates. */
        const getCanvasPoint = e => {
          const rect = canvas.getBoundingClientRect();
          return { x: e.clientX - rect.left, y: e.clientY - rect.top };
        };

        /** Ends the current stroke. */
        const endDraw = () => {
          drawing = false;
          hasPointer = false;
          prevMid = null;
        };

        canvas.addEventListener('pointerdown', e => {
          canvas.setPointerCapture(e.pointerId);
          hasPointer = true;
          drawing = true;
          pointer = getCanvasPoint(e);
          brush = { ...pointer };
          prevBrush = { ...pointer };
          currentWidth = maxWidth;
          prevMid = null;
          this.#scheduleFrame();
        });
        canvas.addEventListener('pointermove', e => {
          if (hasPointer) pointer = getCanvasPoint(e);
        });
        canvas.addEventListener('pointerup', endDraw);
        canvas.addEventListener('pointercancel', endDraw);
        canvas.addEventListener('dblclick', () => this.clearCanvas());

        /**
         * One animation frame: moves the brush, updates the width, and draws a curve segment
         * while a pointer is active.
         * @param {number} ts High-resolution timestamp from requestAnimationFrame.
         */
        this.#frame = ts => {
          this.#rafId = 0;
          if (!canvas.isConnected || !this.#modal?.classList.contains('open')) {
            if (hasPointer) endDraw();
            return;
          }
          // Frame time in ms, limited to 1..33 so a stalled tab does not cause a huge jump.
          const dtMsRaw = ts - lastTs || TARGET_DT_MS;
          const dtMs = Math.min(33, Math.max(1, dtMsRaw));
          const dtSec = dtMs / 1000;
          lastTs = ts;

          if (hasPointer) {
            // Lazy brush: distance from brush to pointer.
            const dx = pointer.x - brush.x;
            const dy = pointer.y - brush.y;
            const dist = Math.hypot(dx, dy);
            if (dist > lazyRadius) {
              // Only the part of the distance beyond the leash counts. (tx, ty) is the point on the
              // brush->pointer line that is exactly `lazyRadius` short of the pointer.
              const pull = dist - lazyRadius;
              const tx = brush.x + (dx / dist) * pull;
              const ty = brush.y + (dy / dist) * pull;
              const posAlpha = expSmoothingFactor(posSmoothingHz, dtSec) * (1 - friction);
              brush.x += (tx - brush.x) * posAlpha;
              brush.y += (ty - brush.y) * posAlpha;
            }
            // Speed in px/s = distance moved this frame / frame time.
            const vx = brush.x - prevBrush.x;
            const vy = brush.y - prevBrush.y;
            const speed = Math.hypot(vx, vy) / dtSec;
            // Width from speed: linear blend from maxWidth (t = 0, still) to minWidth (t = 1, fast).
            //   width = maxWidth - (maxWidth - minWidth) * clamp(speed / speedForMinWidth, 0, 1)
            const t = clamp(speed / speedForMinWidth, 0, 1);
            const targetWidth = maxWidth - (maxWidth - minWidth) * t;
            currentWidth += (targetWidth - currentWidth) * expSmoothingFactor(widthSmoothingHz, dtSec);

            if (drawing) {
              // Midpoint smoothing: draw a quadratic curve from the previous midpoint to the new
              // midpoint, using the previous brush position as the control point. Consecutive
              // segments then share tangents, so the line has no visible corners.
              const midX = (prevBrush.x + brush.x) * 0.5;
              const midY = (prevBrush.y + brush.y) * 0.5;
              ctx.strokeStyle = '#231f20';
              ctx.lineCap = 'round';
              ctx.lineJoin = 'miter';
              ctx.lineWidth = currentWidth;
              ctx.beginPath();
              if (prevMid) ctx.moveTo(prevMid.x, prevMid.y);
              else ctx.moveTo(prevBrush.x, prevBrush.y);
              ctx.quadraticCurveTo(prevBrush.x, prevBrush.y, midX, midY);
              ctx.stroke();
              prevMid = { x: midX, y: midY };
            }
            prevBrush.x = brush.x;
            prevBrush.y = brush.y;
            this.#scheduleFrame();
          }
        };

        /** Requests the next animation frame unless one is already pending. */
        this.#scheduleFrame = () => {
          if (!this.#rafId) this.#rafId = requestAnimationFrame(this.#frame);
        };
        /** Cancels a pending animation frame. */
        this.#stopRaf = () => {
          if (this.#rafId) {
            cancelAnimationFrame(this.#rafId);
            this.#rafId = 0;
          }
        };
        this.#resetStroke = endDraw;
        /** Resets the frame clock so the first frame after opening has a normal dt. */
        this.#lastTsReset = () => {
          lastTs = performance.now();
        };
      }
    }

    // ============================================================
    // 7. CommentEditorManager — lazy Quill, fallback editors,
    // inline images, independent sizing
    // ============================================================

    /**
     * Manages the six comment boxes. Loads Quill on first use and falls back to a simple
     * contenteditable editor when Quill cannot load. Keeps hidden inputs in sync, handles
     * pasted screenshots in the fallback, and sizes each editor to its content.
     */
    class CommentEditorManager {
      #host;
      #loadPromise = null;
      #quillEditors = {};
      #fallbackEditors = {};
      #syncRaf = 0;

      /**
       * @param {CheckForm} host Owning form (used for toasts and state flags).
       */
      constructor(host) {
        this.#host = host;
      }

      // ---------- Lazy init ----------

      /**
       * Loads editor dependencies once and initializes the requested editor's pair on demand.
       * @param {Element} focusTarget Element in the editor wrapper.
       * @param {boolean} [focusAfterInit=false] Whether to focus after initialization.
       * @returns {void}
       */
      ensureInitialized (focusTarget, focusAfterInit = false) {
        const wrapper = focusTarget?.closest('.rich-text-wrapper');
        const fieldId = wrapper?.querySelector('input[type="hidden"]')?.id;
        if (!fieldId) return;
        const pair = CONFIG.COMMENT_PAIRS.find(ids => ids.includes(`${fieldId}-editor`)) || [`${fieldId}-editor`];
        const fields = CONFIG.COMMENT_FIELDS.filter(([id]) => pair.includes(`${id}-editor`));
        if (!fields.length || fields.every(([id]) => this.#quillEditors[id] || this.#fallbackEditors[id])) return;
        this.#loadPromise ??= this.#loadEditorMode();
        this.#loadPromise.then(mode => {
          if (!wrapper.isConnected || fields.every(([id]) => this.#quillEditors[id] || this.#fallbackEditors[id])) return;
          const activeWrapper = focusAfterInit ? document.activeElement?.closest('.rich-text-wrapper') : null;
          const activeId = activeWrapper?.querySelector('input[type="hidden"]')?.id;
          const shouldFocus = fields.some(([id]) => id === activeId && !this.#quillEditors[id] && !this.#fallbackEditors[id]);
          for (const [id, placeholder] of fields) {
            if (this.#quillEditors[id] || this.#fallbackEditors[id]) continue;
            if (mode === 'quill') this.#initQuillEditor(id, placeholder);
            else this.#initFallbackEditor(id, placeholder);
          }
          this.syncHeights();
          if (shouldFocus) this.#focusEditorNear(activeWrapper);
        }).catch(err => {
          console.error('Comment editor initialization failed:', err);
          this.#host.showToast('Could not initialize the comment editor.', 'error');
        });
      }

      /**
       * Loads editor dependencies, selecting the fallback if Quill is unavailable.
       * @returns {Promise<'quill'|'fallback'>}
       */
      async #loadEditorMode () {
        try {
          await this.#loadDependencies();
          return 'quill';
        } catch (err) {
          console.warn('Quill unavailable, using fallback:', err);
          this.#host.showToast('Rich‑text editor failed to load, simple text mode active', 'warn');
          return 'fallback';
        }
      }

      /**
       * Focuses the editor in the same wrapper as `target`.
       * @param {Element} target Element inside a .rich-text-wrapper.
       * @returns {void}
       */
      #focusEditorNear (target) {
        if (!target?.isConnected) return;
        const wrapper = target.closest('.rich-text-wrapper');
        if (!wrapper) return;
        const fieldId = wrapper.querySelector('input[type="hidden"]')?.id;
        const editorEl = fieldId ? getById(`${fieldId}-editor`) : null;
        editorEl?.focus?.();
        editorEl?.querySelector?.('.ql-editor')?.focus?.();
      }

      /**
       * Loads DOMPurify (optional), Quill, and Quill's CSS in parallel.
       * A DOMPurify failure is tolerated (the allowlist sanitizer takes over).
       * @returns {Promise<[void, void, void]>} Results of the purifier, Quill, and stylesheet loads.
       */
      #loadDependencies () {
        const purifier =
          typeof DOMPurify === 'undefined'
            ? loadCdnAsset('DOMPURIFY_JS', 'script', 10000, () => typeof window.DOMPurify?.sanitize === 'function').catch(err => {
              console.warn('DOMPurify failed to load, using fallback sanitizer:', err);
            })
            : Promise.resolve();
        const quill =
          typeof Quill === 'undefined'
            ? loadCdnAsset('QUILL_JS', 'script', 10000, () => typeof Quill === 'function')
            : Promise.resolve();
        const css = loadCdnAsset('QUILL_CSS', 'stylesheet');
        return Promise.all([purifier, quill, css]);
      }

      // ---------- Adapter ----------

      /**
       * Returns one interface for a comment field, whichever editor type backs it.
       * @param {string} fieldId Hidden field id (for example "checkerComments").
       * @returns {{container: (Element|null), getHtml: () => string, setHtml: (html: string) => void}}
       */
      #adapter (fieldId) {
        const quill = this.#quillEditors?.[fieldId];
        if (quill) {
          return {
            container: getById(`${fieldId}-editor`),
            getHtml: () => quill.root?.innerHTML ?? '',
            setHtml: html => this.#setQuillHtml(quill, html),
          };
        }
        const fallback = this.#fallbackEditors?.[fieldId] ?? null;
        return {
          container: fallback,
          getHtml: () => fallback?.innerHTML ?? '',
          setHtml: html => {
            if (!fallback) return;
            fallback.innerHTML = sanitizeHtml(html);
            this.updatePlaceholder(fallback);
          },
        };
      }

      /**
       * Loads HTML into Quill through its clipboard so the Delta model stays in sync with the DOM.
       * @param {Object} quill Quill instance.
       * @param {string} html HTML to load (sanitized first).
       * @returns {void}
       */
      #setQuillHtml (quill, html) {
        quill.setContents(quill.clipboard.convert({ html: sanitizeHtml(html) }), 'silent');
      }

      /**
       * Replaces a comment box's content.
       * @param {string} fieldId Hidden field id.
       * @param {string} html New HTML (sanitized before use).
       * @returns {void}
       */
      setHtml (fieldId, html) {
        const ad = this.#adapter(fieldId);
        ad.setHtml(html);
        if (ad.container) this.scheduleSyncHeights();
      }

      /**
       * Copies an editor's HTML into its hidden input (the value saved in snapshots).
       * @param {string} fieldId Hidden field id.
       * @returns {void}
       */
      syncHidden (fieldId) {
        const hidden = getById(fieldId);
        const adapter = this.#adapter(fieldId);
        if (!hidden || !adapter.container) return;
        hidden.value = adapter.getHtml();
      }

      /**
       * Runs syncHidden for all six comment boxes.
       * @returns {void}
       */
      syncAllHidden () {
        CONFIG.COMMENT_FIELDS.forEach(([fieldId]) => this.syncHidden(fieldId));
      }

      // ---------- Placeholder / emptiness ----------

      /**
       * Converts HTML to trimmed plain text (non-breaking spaces become spaces).
       * @param {string} html HTML string.
       * @returns {string}
       */
      htmlToPlainText (html) {
        if (!html || html === CONFIG.EMPTY_EDITOR_HTML) return '';
        const el = document.createElement('div');
        el.innerHTML = html;
        return el.textContent?.replace(/\u00a0/g, ' ').trim() ?? '';
      }

      /**
       * Tests for empty text and image markup. For string input, image detection requires
       * a space after the img tag name; element input checks any img tag.
       * @param {Element|string|null} editorOrHtml Editor element or HTML.
       * @returns {boolean}
       */
      isEditorEmpty (editorOrHtml) {
        if (typeof editorOrHtml === 'string') {
          return !this.htmlToPlainText(editorOrHtml) && !/<img\b /i.test(editorOrHtml);
        }
        if (!editorOrHtml) return true;
        const html = editorOrHtml.innerHTML ?? '';
        if (/<img\b/i.test(html)) return false;
        return !this.htmlToPlainText(html);
      }

      /**
       * Toggles the "is-empty" class that shows the placeholder on a fallback editor.
       * @param {Element|null} editor Fallback editor element.
       * @returns {void}
       */
      updatePlaceholder (editor) {
        if (!editor?.classList?.contains('comments-inline-editor')) return;
        editor.classList.toggle('is-empty', this.isEditorEmpty(editor));
      }

      /**
       * Initializes Quill in an editor container, preserving existing content when present.
       * @param {string} fieldId Hidden field id.
       * @param {string} placeholder Editor placeholder.
       * @returns {void}
       */
      #initQuillEditor (fieldId, placeholder) {
        const quillConfig = {
          theme: 'snow',
          modules: {
            toolbar: [['bold', 'italic', 'underline'], [{ list: 'ordered' }], ['link'], ['clean']],
          },
        };
        const container = getById(`${fieldId}-editor`);
        if (!container) return;
        container
          .closest('.rich-text-wrapper')
          ?.querySelectorAll('.ql-toolbar')
          .forEach(t => t.remove());
        const existingHtml = getById(fieldId)?.value || container.querySelector('.ql-editor')?.innerHTML || '';
        if (container.matches('.comments-inline-editor')) {
          container.className = 'ql-container';
          container.removeAttribute('contenteditable');
          container.removeAttribute('data-editor-bound');
          container.closest('.rich-text-wrapper')?.classList.remove('comments-editor-fallback');
        }
        container.classList.remove('ql-snow');
        container.innerHTML = '<div class="ql-editor"></div>';
        const quill = new Quill(container, { ...quillConfig, placeholder });
        this.#quillEditors[fieldId] = quill;
        if (existingHtml && existingHtml !== CONFIG.EMPTY_EDITOR_HTML) {
          this.#setQuillHtml(quill, existingHtml);
        }
        this.#bindQuillEditor(quill, fieldId);
        this.scheduleSyncHeights();
      }

      /**
       * Connects a Quill editor to its hidden input and content sizing.
       * @param {Object} quill Quill instance.
       * @param {string} fieldId Hidden field id.
       * @returns {void}
       */
      #bindQuillEditor (quill, fieldId) {
        // Sync the hidden field and schedule a sizing pass after changes.
        quill.on('text-change', () => {
          this.syncHidden(fieldId);
          this.scheduleSyncHeights();
        });
        quill.root.tabIndex = 0;
        // Pasted images change height when they finish loading (load doesn't bubble, so capture).
        quill.root.addEventListener('load', () => this.scheduleSyncHeights(), true);
      }

      // ---------- Fallback editors (Quill failed / unavailable) ----------

      /**
       * Builds a simple contenteditable editor in place of Quill.
       * @param {string} fieldId Hidden field id.
       * @param {string} placeholder Editor placeholder.
       * @returns {void}
       */
      #initFallbackEditor (fieldId, placeholder) {
        const container = getById(`${fieldId}-editor`);
        const wrapper = container?.closest('.rich-text-wrapper');
        const hidden = getById(fieldId);
        const gallery = getById(`${fieldId}-gallery`);
        if (!container || !wrapper || !hidden) return;
        wrapper.classList.add('comments-editor-fallback');
        const initial = hidden.value || (container.matches('.comments-inline-editor')
          ? container.innerHTML
          : container.querySelector('.ql-editor')?.innerHTML) || '';
        let editor = container.matches('.comments-inline-editor') ? container : wrapper.querySelector('.comments-inline-editor');
        if (container !== editor) {
          container.removeAttribute('id');
          container.hidden = true;
        }
        wrapper.querySelector('textarea.comments-textarea')?.remove();
        if (!editor) {
          editor = document.createElement('div');
          editor.className = 'field-input comments-textarea comments-inline-editor';
          wrapper.insertBefore(editor, hidden);
        }
        editor.hidden = false;
        editor.contentEditable = 'true';
        editor.id = `${fieldId}-editor`;
        editor.innerHTML = sanitizeHtml(this.#buildInitialHtml(initial, gallery));
        delete editor.dataset.editorBound;
        this.#bindFallbackEditor(editor, fieldId, placeholder);
        this.#fallbackEditors[fieldId] = editor;
        this.syncHidden(fieldId);
        this.updatePlaceholder(editor);
        const commentsArea = wrapper.closest('.comments-area');
        if (commentsArea && !commentsArea.querySelector('.comments-paste-hint')) {
          const hint = document.createElement('p');
          hint.className = 'comments-paste-hint';
          hint.textContent = 'Tip: Ctrl+V to paste screenshots inside the comment box.';
          commentsArea.appendChild(hint);
        }
        this.scheduleSyncHeights();
      }

      /**
       * Builds starting HTML for a fallback editor from saved content and gallery thumbnails.
       * Gallery images are appended when the saved content has no "<img" substring; content
       * without HTML tags is escaped and wrapped in a paragraph with line breaks.
       * @param {string} initial Saved content (HTML or plain text).
       * @param {Element|null} gallery Image gallery element.
       * @returns {string} HTML.
       */
      #buildInitialHtml (initial, gallery) {
        let html = (initial || '').trim();
        const galleryUrls = gallery
          ? Array.from(gallery.querySelectorAll('.image-thumbnail img[src]'))
            .map(img => img.src)
            .filter(Boolean)
          : [];
        if (!html.includes('<img') && galleryUrls.length) {
          const imgs = galleryUrls
            .map(src => `<p><img src="${escapeHtml(src)}" alt="Comment attachment" class="comments-inline-image"></p>`)
            .join('');
          html = html ? `${html}${imgs}` : imgs;
        }
        if (html && !/<[a-z][\s\S]*>/i.test(html)) {
          return `<p>${escapeHtml(html).replace(/\n/g, '<br>')}</p>`;
        }
        return html || CONFIG.EMPTY_EDITOR_HTML;
      }

      /**
       * Attaches input, blur, paste, and click handlers to a fallback editor (once).
       * @param {HTMLElement} editor Fallback editor element.
       * @param {string} fieldId Hidden field id.
       * @param {string} placeholder Placeholder text.
       * @returns {void}
       */
      #bindFallbackEditor (editor, fieldId, placeholder) {
        if (editor.dataset.editorBound === '1') return;
        editor.dataset.placeholder = placeholder;
        editor.setAttribute('role', 'textbox');
        editor.setAttribute('aria-multiline', 'true');
        editor.addEventListener('input', () => {
          this.syncHidden(fieldId);
          this.updatePlaceholder(editor);
          this.scheduleSyncHeights();
        });
        editor.addEventListener('blur', () => this.updatePlaceholder(editor));
        editor.addEventListener('load', () => this.scheduleSyncHeights(), true);
        editor.addEventListener('paste', e => {
          const items = e.clipboardData?.items;
          if (!items) return;
          for (const item of items) {
            if (item.type?.startsWith('image/')) {
              const file = item.getAsFile();
              if (file) {
                e.preventDefault();
                this.#processImageFile(file, fieldId);
              }
            }
          }
        });
        editor.addEventListener('click', e => {
          if (e.target instanceof HTMLImageElement && editor.contains(e.target)) {
            e.preventDefault();
            this.showImageModal(e.target.src);
          }
        });
        editor.dataset.editorBound = '1';
      }

      /**
       * Reads a pasted image file and inserts it into a fallback editor.
       * @param {File} file Pasted image.
       * @param {string} fieldId Hidden field id.
       * @returns {Promise<void>}
       */
      async #processImageFile (file, fieldId) {
        if (!file?.type?.startsWith('image/')) return;
        const editor = this.#fallbackEditors?.[fieldId];
        if (!editor) return;
        let dataUrl;
        try {
          this.#insertImage(editor, await readBlobAsDataUrl(file));
          this.syncHidden(fieldId);
          this.updatePlaceholder(editor);
          this.scheduleSyncHeights();
        } catch {
          this.#host.showToast('Failed to read image.', 'error');
        }
      }

      /**
       * Inserts an image paragraph at the caret (or at the end when the caret is elsewhere).
       * @param {HTMLElement} editor Fallback editor element.
       * @param {string} dataUrl Image data URL.
       * @returns {void}
       */
      #insertImage (editor, dataUrl) {
        if (!editor || !dataUrl) return;
        editor.focus();
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = 'Pasted screenshot';
        img.className = 'comments-inline-image';
        const sel = window.getSelection();
        const block = document.createElement('p');
        block.appendChild(img);
        if (sel?.rangeCount) {
          let range = sel.getRangeAt(0);
          if (!editor.contains(range.commonAncestorContainer)) {
            range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
          }
          range.deleteContents();
          range.insertNode(block);
          range.setStartAfter(block);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
        } else {
          editor.appendChild(block);
        }
        this.updatePlaceholder(editor);
      }

      /**
       * Opens a full-size preview of a comment image. Closes on backdrop click, close button, or Escape.
       * @param {string} dataUrl Image source.
       * @returns {void}
       */
      showImageModal (dataUrl) {
        const modal = document.createElement('div');
        modal.className = 'comment-image-modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'comment-image-modal__close';
        closeBtn.setAttribute('aria-label', 'Close preview');
        closeBtn.innerHTML = '<span class="material-symbols-sharp">close</span>';
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = 'Screenshot preview';
        /** Removes the modal and its Escape listener. */
        const close = () => {
          document.removeEventListener('keydown', onEsc);
          modal.remove();
        };
        /** Closes the modal on Escape. */
        const onEsc = e => {
          if (e.key === 'Escape') close();
        };
        modal.addEventListener('click', e => {
          if (e.target === modal) close();
        });
        closeBtn.addEventListener('click', close);
        document.addEventListener('keydown', onEsc);
        modal.append(closeBtn, img);
        document.body.appendChild(modal);
      }

      // ---------- Editor sizing ----------

      /**
       * Resolves the outer container and the inner editing surface for any editor element.
       * @param {Element|null} el A Quill container, Quill editor, or fallback editor.
       * @returns {{container: (Element|null), surface: (Element|null)}}
       */
      #getNodes (el) {
        if (!el) return { container: null, surface: null };
        if (el.classList.contains('comments-inline-editor')) return { container: null, surface: el };
        if (el.classList.contains('ql-editor')) return { container: el.closest('.ql-container'), surface: el };
        if (el.classList.contains('ql-container')) return { container: el, surface: el.querySelector('.ql-editor') };
        const container = el.closest?.('.ql-container');
        if (container) return { container, surface: container.querySelector('.ql-editor') };
        return { container: null, surface: el };
      }

      /**
       * Sets an editor's height, never below the minimum.
       * @param {Element} el Editor element.
       * @param {number} heightPx Height in pixels.
       * @returns {void}
       */
      setHeight (el, heightPx) {
        const { container, surface } = this.#getNodes(el);
        const minH = CONFIG.COMMENT_EDITOR_MIN_HEIGHT;
        const px = `${Math.max(minH, heightPx)}px`;
        if (surface) {
          surface.style.minHeight = '0';
          surface.style.height = px;
        }
        if (container) {
          container.style.minHeight = `${minH}px`;
          container.style.height = px;
        }
      }

      /**
       * Measures how tall an editor's content is.
       * Technique: set height to auto, read scrollHeight (the natural content height), then restore
       * the old height. The result is never below the minimum.
       * @param {Element} el Editor element.
       * @returns {number} Height in pixels.
       */
      measureHeight (el) {
        const { container, surface } = this.#getNodes(el);
        if (!surface) return CONFIG.COMMENT_EDITOR_MIN_HEIGHT;
        const prevSurface = surface.style.height;
        const prevContainer = container?.style.height;
        surface.style.height = 'auto';
        if (container) container.style.height = 'auto';
        const h = Math.max(CONFIG.COMMENT_EDITOR_MIN_HEIGHT, surface.scrollHeight);
        surface.style.height = prevSurface;
        if (container) container.style.height = prevContainer;
        return h;
      }

      /**
       * Resizes one editor to fit its content.
       * @param {Element|null} el Editor element.
       * @returns {void}
       */
      autosize (el) {
        if (el) this.setHeight(el, this.measureHeight(el));
      }

      /**
       * Schedules a height sync when the event target is inside a comment editor.
       * @param {Element} target Event target.
       * @returns {void}
       */
      handleFieldEvent (target) {
        if (resolveCommentEditor(target)) this.scheduleSyncHeights();
      }

      /**
       * Sizes each editor whose comments cell does not have the hidden class.
       * An immediate pass replaces any queued height pass.
       * @returns {void}
       */
      syncHeights () {
        if (this.#syncRaf) {
          cancelAnimationFrame(this.#syncRaf);
          this.#syncRaf = 0;
        }
        CONFIG.COMMENT_FIELDS.forEach(([fieldId]) => {
          const editor = getById(`${fieldId}-editor`);
          if (editor && !editor.closest('.comments-cell')?.classList.contains('hidden')) {
            this.autosize(editor);
          }
        });
      }

      /**
       * Runs syncHeights at most once per animation frame (batches rapid edits).
       * @returns {void}
       */
      scheduleSyncHeights () {
        if (this.#syncRaf) return;
        this.#syncRaf = requestAnimationFrame(() => {
          this.#syncRaf = 0;
          this.syncHeights();
        });
      }

      // ---------- Clear / restore ----------

      /**
       * Empties every editor inside a root element.
       * @param {ParentNode} root Section or document.
       * @returns {void}
       */
      clearContent (root) {
        root.querySelectorAll('.ql-editor, .comments-inline-editor').forEach(el => {
          if (this.#quillEditors) {
            const entry = Object.entries(this.#quillEditors).find(([, q]) => q.root === el);
            if (entry) {
              entry[1].setContents([], 'silent');
              entry[1].history.clear();
              this.syncHidden(entry[0]);
              return;
            }
          }
          el.innerHTML = CONFIG.EMPTY_EDITOR_HTML;
          this.updatePlaceholder(el);
        });
      }

      /**
       * Removes all image thumbnails in the galleries inside a root.
       * @param {ParentNode} root Section or document.
       * @returns {void}
       */
      clearGalleries (root) {
        root.querySelectorAll('.comments-image-gallery').forEach(g => g.replaceChildren());
      }

      // ---------- Cleanup ----------

      /**
       * Cancels pending work and detaches Quill listeners.
       * @returns {void}
       */
      destroy () {
        if (this.#syncRaf) cancelAnimationFrame(this.#syncRaf);
        if (this.#quillEditors) {
          Object.values(this.#quillEditors).forEach(q => {
            q.off('text-change');
            q.root.innerHTML = '';
          });
        }
      }
    }

    // ============================================================
    // 8. CheckForm — main orchestrator
    // ============================================================

    /**
     * Main controller. Builds the checklist rows, handles all page events, applies the
     * visibility rules between sections, tracks progress, validates, and exports to PDF or snapshot.
     */
    class CheckForm {
      // Public (read by managers)
      elements;
      sectionConfig;
      isRestored = false;
      /** Radio answers by section and question number, for example formState.sc[8] === 'yes'. */
      formState = { sc: {}, ds: {}, ch: {}, pr: {}, ir: {} };

      // Internals
      #sig;
      #comments;
      #toast;
      #clickActions;
      #referenceTrigger = null;
      #boundClick;
      #boundChange;
      #boundInput;
      #boundKeydown;
      #boundFocusin;
      #boundPointerdown;
      #boundSubmit;
      
      #progressTimer = null;
      #noticeCache = new WeakMap();
      #peerRequired = null;
      #logoCache = '';
      #sigFields = [];
      #sigTooltips = {};
      #inconsistent = false;

      /**
       * Caches elements, creates the helper managers, and starts the form.
       */
      constructor() {
        this.elements = this.#cacheElements();
        this.sectionConfig = this.#buildSectionConfig();
        this.#sig = new SignatureManager(this);
        this.#comments = new CommentEditorManager(this);
        this.#toast = new Toast(this.elements.globalNotice, this.elements.globalNoticeText);
        this.#clickActions = {
          clearWorkInfoBtn: () => this.clearSection('sec-info-body'),
          clearSec1Btn: () => this.clearSection('s1'),
          clearSec2Btn: () => this.clearSection('s2'),
          clearSec3Btn: () => this.clearSection('s3'),
          clearSec4Btn: () => this.clearSection('s4'),
          clearSec5Btn: () => this.clearSection('s5'),
          clearSec6Btn: () => this.clearSection('s6'),
          resetFormBtn: () => this.resetForm(),
          saveSnapshotBtn: () => this.saveSnapshot(),
          exportPdfBtn: () => this.exportPdf(),
          dismissNoticeBtn: () => this.hideToast(),
        };
        
        this.#boundClick = e => this.#handleClick(e);
        this.#boundChange = e => this.#handleChange(e);
        this.#boundInput = e => this.#handleInput(e);
        this.#boundKeydown = e => this.#handleKeydown(e);
        this.#boundFocusin = e => {
          if (resolveCommentEditor(e.target)) this.#comments.ensureInitialized(e.target, true);
        };
        this.#boundPointerdown = e => {
          if (e.target.closest?.('.rich-text-wrapper')) this.#comments.ensureInitialized(e.target, true);
        };
        this.#boundSubmit = e => {
          e.preventDefault();
          this.handleSubmitAttempt();
        };
        this.init();
      }

      /**
       * Rebuilds the radio-answer cache from the DOM (after snapshot load, reset, clear).
       * @returns {void}
       */
      #hydrateFormStateFromDom () {
        const state = { sc: {}, ds: {}, ch: {}, pr: {}, ir: {} };
        for (const radio of queryAll('input[type="radio"]:checked')) {
          const m = ROW_NAME_RE.exec(radio.name);
          if (m) state[m[1]][parseInt(m[2], 10)] = radio.value;
        }
        this.formState = state;
      }

      // ---------- DOM cache ----------

      /**
       * Looks up and stores the elements used repeatedly.
       * @returns {Object<string, *>} Element map.
       */
      #cacheElements () {
        const sectionElements = {};

        for (const section of SECTION_DEFS) {
          const { prefix, number, cardId, cardKey, items } = section;

          sectionElements[cardKey] = getById(cardId);

          if (number) {
            sectionElements[`s${number}Head`] = getById(`sec${number}-head`);
            sectionElements[`s${number}Body`] = getById(`s${number}`);
          }

          if (items) {
            sectionElements[`${prefix}Rows`] = getById(`${prefix}-rows`);
            sectionElements[`badge${number}`] = getById(`badge-${number}`);
            sectionElements[`num${number}`] = getById(`snum-${number}`);
          }
        }
        return {
          ...sectionElements,
          progressStrip: getById('progressStrip'),
          progressBar: getById('progressBar'),
          progressPct: getById('progressPct'),
          reHead: getById('sec-re-head'),
          reBody: getById('sec-re-body'),
          workTitle: getById('workTitle'),
          engineer: getById('engineer'),
          revision: getById('revision'),
          checker: getById('checker'),
          directSuper: getById('direct-supervisor'),
          minCheckLevel: getById('minCheckLevel'),
          riskBtns: document.querySelectorAll('.risk-btn'),
          sc11No: null,
          sc11Yes: null,
          sc9Yes: null,
          scRoleEng: getById('sc_role_eng'),
          chCYes: getById('ch_c_yes'),
          chCNa: getById('ch_c_na'),
          prCYes: getById('pr_c_yes'),
          prCNa: getById('pr_c_na'),
          irCYes: getById('ir_c_yes'),
          irCNa: getById('ir_c_na'),
          chNotice: getById('chNotice'),
          globalNotice: getById('globalNotice'),
          globalNoticeText: getById('globalNoticeText'),
          scName: getById('sc-name'),
          chName: getById('ch-name'),
          engLabel: query('#engineer_eit .field-label'),
          engInput: query('#engineer_eit input'),
          scNameLabel: query('label[for="sc-name"]'),
          scSigLabel: getById('sc_sig'),
          checkerLabel: query('#checker_por .field-label'),
          checkerInput: query('#checker_por input'),
          chNameLabel: query('label[for="ch-name"]'),
          chSigLabel: getById('ch_sig'),
          checkerCommentsLabel: getById('for_checkerComments'),
          engineerResponseLabel: getById('for_engineerResponse'),
          exportPdf: getById('exportPdfBtn'),
          validationAnnouncer: getById('validationMessages'),
          allRequiredFields: queryAll('.required-field-underline'),
          get allOpenRequired () { return queryAll('.open .required-field-underline'); },
        };
      }

      /**
       * Describes each checklist section for the progress calculation.
       * @returns {Array<{prefix: string, rowsEl: Element|null, count: number, badge: Element|null, num: Element|null, label: string, cardEl: Element|null}>}
       */
      #buildSectionConfig () {
        return SECTION_DEFS
          .filter(section => section.items)
          .map(({ prefix, number, cardKey, items }) => ({
            prefix,
            rowsEl: this.elements[`${prefix}Rows`],
            count: items.length,
            badge: this.elements[`badge${number}`],
            num: this.elements[`num${number}`],
            label: number,
            cardEl: this.elements[cardKey],
          }));
      }

      // ---------- Utilities ----------

      /**
       * @returns {boolean} True when the role is Engineer-in-Training.
       */
      isEitRole () {
        return this.getRadioValue('sc_role') === 'Engineer-in-Training';
      }

      /**
       * Returns the selected value of a radio group.
       * @param {string} name Radio group name.
       * @returns {string|null} Value, or null when none is selected.
       */
      getRadioValue (name) {
        return query(`input[name="${name}"]:checked`)?.value ?? null;
      }

      /**
       * Caches the Self-Check radios used by the visibility rules (they exist only after rows are built).
       * @returns {void}
       */
      cacheRowRadios () {
        this.elements.sc11No = getById('sc11_no');
        this.elements.sc11Yes = getById('sc11_yes');
        this.elements.sc9Yes = getById('sc9_yes');
      }

      /**
       * @returns {boolean} True when Self-Check question 1.11 is answered "No".
       */
      isSc11No () {
        return this.elements.sc11No?.checked ?? false;
      }

      /**
       * @returns {boolean} True when Self-Check question 1.9 is answered "Yes".
       */
      isSc9Yes () {
        return this.elements.sc9Yes?.checked ?? false;
      }

      /**
       * Tells whether any row in a section has the given answer.
       * @param {Element|null} rowsEl Container of the section's rows.
       * @param {'yes'|'no'|'na'} value Answer to look for.
       * @returns {boolean}
       */
      rowHasAnswer (rowsEl, value) {
        return !!rowsEl?.querySelector(`.check-row input[type="radio"][value="${value}"]:checked`);
      }

      /**
       * @returns {string|null} The active risk level ("low", "medium", "high"), or null.
       */
      getActiveRiskLevel () {
        for (const btn of this.elements.riskBtns) {
          if (btn.classList.contains('active')) return btn.dataset.risk ?? null;
        }
        return null;
      }

      /**
       * Copies a source input's value to linked inputs and clears the red "invalid" label color.
       * @param {HTMLInputElement} source Input being edited.
       * @param {...(HTMLInputElement|null)} targets Inputs to update.
       * @returns {void}
       */
      syncLinkedFields (source, ...targets) {
        const value = source.value;
        for (const field of targets) {
          if (field) field.value = value;
          field?.previousElementSibling?.removeAttribute('style');
        }
        source.previousElementSibling?.removeAttribute('style');
      }

      // ---------- Init ----------

      /**
       * Starts the form: builds rows (unless restored from a snapshot), binds events, sets initial state.
       * @returns {void}
       */
      init () {
        const hasPersistedRows = !!this.elements.scRows?.querySelector('.check-row');
        if (!hasPersistedRows) this.buildAllRows();
        else this.cacheRowRadios();

        // A saved snapshot opened from disk, or one that already has answers or a title, counts as restored.
        this.isRestored = !!(
          hasPersistedRows &&
          (window.location.protocol === 'file:' ||
            !!query('#check_form input[type="radio"]:checked') ||
            !!this.elements.workTitle?.value?.trim())
        );

        this.applyStaticLabels();
        this.attachEventListeners();
        this.#sig.init();
        this.#sig.refreshPreviews();
        this.#refreshState({ resetSc11: !this.isRestored });
      }

      /**
       * Refreshes derived state once after bulk or role mutations.
       * @param {{resetSc11?: boolean}} [options] Whether to preset the role-dependent answer.
       * @returns {void}
       */
      #refreshState ({ resetSc11 = false } = {}) {
        this.#applyRoleLabels(resetSc11);
        this.#hydrateFormStateFromDom();
        this.showRiskConsistencyNotices();
        this.applyVisibilityState(this.computeVisibilityState());
        this.syncCssStateClasses();
        this.updateProgress();
        this.#comments.syncHeights();
      }

      /**
       * Attaches the delegated document listeners and the form submit listener.
       * @returns {void}
       */
      attachEventListeners () {
        document.addEventListener('click', this.#boundClick);
        document.addEventListener('change', this.#boundChange);
        document.addEventListener('input', this.#boundInput);
        document.addEventListener('keydown', this.#boundKeydown);
        document.addEventListener('focusin', this.#boundFocusin);
        document.addEventListener('pointerdown', this.#boundPointerdown);
        getById('check_form')?.addEventListener('submit', this.#boundSubmit);
      }

      // ---------- Build rows ----------

      /**
       * Builds the question rows for all five checklist sections.
       * @returns {void}
       */
      buildAllRows () {
        for (const { prefix, items } of SECTION_DEFS) {
          if (!items) continue;

          this.buildRows(
            this.elements[`${prefix}Rows`],
            prefix,
            items,
            CONFIG.BINARY_QUESTIONS[prefix]
          );
        }
        this.cacheRowRadios();

      }

      /**
       * Builds the rows of one checklist section: number, text, Yes/No/N-A radios, notice area.
       * Radio names are `<prefix><n>` and input IDs are `<prefix><n>_<value>` (for example "sc8_yes").
       * @param {Element|null} container Rows container.
       * @param {string} prefix Section prefix.
       * @param {string[]} items Question texts (HTML allowed, from trusted CONFIG).
       * @param {Set<number>} [binarySet] 1-based question numbers that only allow Yes / No.
       * @returns {void}
       */
      buildRows (container, prefix, items, binarySet = new Set()) {
        if (!container) return;
        const fragment = document.createDocumentFragment();
        const sectionNum = SECTION_NUM[prefix];
        items.forEach((text, idx) => {
          const n = idx + 1;
          const isBinary = binarySet.has(n);
          const name = `${prefix}${n}`;
          const row = document.createElement('div');
          row.className = 'check-row';
          const numSpan = document.createElement('span');
          numSpan.className = 'check-num';
          numSpan.textContent = `${sectionNum}.${n}`;
          const textSpan = document.createElement('span');
          textSpan.className = 'check-text';
          textSpan.innerHTML = text;
          textSpan.id = `${name}_text`;
          const pillGroup = HtmlBuilder.el(
            'div',
            { class: `pill-group${isBinary ? ' pill-group--yes-no' : ''}`, role: 'radiogroup', 'aria-labelledby': `${name}_text` },
            HtmlBuilder.answerPills(name, { binary: isBinary })
          );
          const noticeStack = document.createElement('div');
          noticeStack.className = 'row-notice-stack hidden';
          noticeStack.id = `${name}_notice_stack`;
          noticeStack.setAttribute('aria-live', 'polite');
          row.append(numSpan, textSpan, pillGroup, noticeStack);
          fragment.appendChild(row);
        });
        container.appendChild(fragment);
      }


      // ---------- Global delegated handlers ----------

      /**
       * Schedules a progress refresh for input and select targets.
       * @param {Element} target Event target.
       * @returns {void}
       */
      #onFieldMaybeValid (target) {
        if (!target.matches('input, select')) return;
        this.scheduleUpdateProgress();
      }

      /**
       * Schedules a progress refresh when an input or select loses focus.
       * @param {FocusEvent} e Blur event.
       * @returns {void}
       */
      
      /**
       * Single click handler for the whole page (event delegation).
       * Order: reference controls, signature tabs, open pad, clear preview, modal actions, section toggle,
       * risk buttons, and registered buttons.
       * @param {MouseEvent} e Click event.
       * @returns {void}
       */
      #handleClick (e) {
        const target = e.target;

        const referenceToggle = target.closest('.help-link[aria-controls="card-re"]');
        const referenceClose = target.closest('#card-re .close');
        if (referenceToggle || referenceClose) {
          e.preventDefault();
          if (referenceToggle) this.#referenceTrigger = referenceToggle;
          const { cardRe, reHead, reBody } = this.elements;
          const visible = cardRe.classList.contains('hidden');
          cardRe.onanimationend = null;
          cardRe.classList.remove('is-closing');
          if (visible) {
            cardRe.removeAttribute('inert');
            cardRe.removeAttribute('aria-hidden');
            this.setSectionVisibility(cardRe, reHead, reBody, true);
          } else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            this.setSectionVisibility(cardRe, reHead, reBody, false);
          } else {
            cardRe.setAttribute('inert', '');
            cardRe.setAttribute('aria-hidden', 'true');
            cardRe.classList.add('hidden', 'is-closing');
            cardRe.onanimationend = event => {
              if (event.target !== cardRe || event.animationName !== 'flying-card-out') return;
              cardRe.onanimationend = null;
              cardRe.classList.remove('is-closing');
              this.setSectionOpen(reHead, reBody, false);
            };
          }
          document.querySelectorAll('.help-link[aria-controls="card-re"]').forEach(link => {
            link.setAttribute('aria-expanded', String(visible));
            link.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} reference`);
          });
          if (referenceClose && !visible) {
            (this.#referenceTrigger || query('.help-link[aria-controls="card-re"]'))?.focus();
          }
          return;
        }

        // Signature method tabs
        const tabBtn = target.closest('.btn-sig-tab');
        if (tabBtn) {
          e.preventDefault();
          this.#sig.setTab(tabBtn);
          return;
        }

        // Open signature modal
        const openBtn = target.closest('.btn-open-modal');
        if (openBtn) {
          e.preventDefault();
          if (openBtn.disabled || openBtn.getAttribute('aria-disabled') === 'true') return;
          const prefix = openBtn.dataset.prefix;
          if (prefix) this.#sig.open(prefix);
          return;
        }

        // Clear inline signature
        const clearInline = target.closest('.signature-pad-container .image-thumbnail-remove');
        if (clearInline) {
          e.preventDefault();
          const prefix = clearInline.dataset.prefix;
          if (prefix) this.#sig.clearInline(prefix);
          return;
        }

        // Signature modal actions
        const action = target.closest('[data-action]')?.dataset.action;
        if (action === 'close-sig-modal') {
          e.preventDefault();
          this.#sig.close(false);
          return;
        }
        if (action === 'save-sig-modal') {
          e.preventDefault();
          this.#sig.close(true);
          return;
        }
        if (action === 'clear-sig-modal') {
          e.preventDefault();
          this.#sig.clearCanvas();
          return;
        }

        // Section header toggle (ignore clicks on interactive children)
        const head = target.closest('.sec-head');
        if (head?.hasAttribute('aria-controls')) {
          const interactive = target.closest(INTERACTIVE_SEL);
          if (!interactive || interactive === head) {
            e.preventDefault();
            this.toggleSection(head);
          }
        }

        // Risk level buttons
        const riskBtn = target.closest('.risk-btn');
        if (riskBtn) this.setRiskLevel(riskBtn.dataset.risk);

        // Registered action buttons
        const button = target.closest('button');
        const registered = button?.id ? this.#clickActions[button.id] : null;
        if (registered) registered(e);

      }

      /**
       * Delegated change handler: schedules progress updates and handles radio answers,
       * check-level changes, and comment-editor sizing.
       * @param {Event} e Change event.
       * @returns {void}
       */
      #handleChange (e) {
        const target = e.target;
        this.#onFieldMaybeValid(target);

        if (target.matches('input[type="radio"]')) {
          target.previousElementSibling?.removeAttribute('style');
          this.#onRadioChange(target);
          return;
        }
        if (target.id === 'minCheckLevel') {
          this.syncSectionVisibility();
        }
        this.#comments.handleFieldEvent(target);
      }

      /**
       * Delegated input handler: mirrors linked name fields and refreshes progress.
       * Name linking rules:
       *   - Engineer / Self-Check name are the same person unless Direct Supervision applies.
       *   - When Direct Supervision applies, the Self-Check name follows the Direct Supervisor field.
       *   - Checker name is always shared between Work Info and Section 3.
       * @param {Event} e Input event.
       * @returns {void}
       */
      #handleInput (e) {
        const target = e.target;
        if (LINKED_NAME_IDS.has(target.id)) {
          const showDs = this.isSc11No() || this.isEitRole();
          if ((target.id === 'engineer' || target.id === 'sc-name') && !showDs) {
            this.syncLinkedFields(target, this.elements.scName, this.elements.engineer);
          } else if ((target.id === 'direct-supervisor' || target.id === 'sc-name') && showDs) {
            this.syncLinkedFields(target, this.elements.scName, this.elements.directSuper);
          }
          // Checker name is always mirrored between Work Info and Section 3
          if (target.id === 'checker' || target.id === 'ch-name') {
            this.syncLinkedFields(target, this.elements.chName, this.elements.checker);
          }
        }
        this.#onFieldMaybeValid(target);
      }

      /**
       * Delegated keydown handler: Escape closes the signature modal; Enter / Space activates
       * the reference close control or toggles a section header.
       * @param {KeyboardEvent} e Keydown event.
       * @returns {void}
       */
      #handleKeydown (e) {
        if (e.key === 'Escape' && this.#sig.isOpen()) {
          e.preventDefault();
          this.#sig.close(false);
          return;
        }
        const referenceClose = e.target.closest('#card-re .close');
        if (referenceClose && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          referenceClose.click();
          return;
        }
        const head = e.target.closest('.sec-head');
        if (head && (e.key === 'Enter' || e.key === ' ')) {
          // Let interactive children handle their own keys instead of toggling the section.
          const interactive = e.target.closest(INTERACTIVE_SEL);
          if (interactive && interactive !== head) return;
          e.preventDefault();
          head.click();
        }
      }

      /**
       * Reacts to a radio change: updates the answer cache, role labels, notices, and gating.
       * @param {HTMLInputElement} radio The radio that changed.
       * @returns {void}
       */
      #onRadioChange (radio) {
        const name = radio.name || '';
        const m = ROW_NAME_RE.exec(name);
        if (m) this.formState[m[1]][parseInt(m[2], 10)] = radio.value;

        if (name === 'sc11' || name === 'sc_role') {
          this.updateRoleLabels(name === 'sc_role');
          return;
        }
        this.showRiskConsistencyNotices();
        if (name === 'ch_c' || name === 'pr_c' || name === 'ir_c') {
          const prefix = radio.dataset.prefix;
          if (prefix) this.#sig.updateGating(prefix);
          this.scheduleUpdateProgress();
          return;
        }
        this.syncSectionVisibility();
      }

      // ---------- Section toggle ----------

      /**
       * Expands or collapses a section and focuses its first control when expanding.
       * @param {HTMLElement} head The section header.
       * @returns {void}
       */
      toggleSection (head) {
        const body = getById(head.getAttribute('aria-controls'));
        if (!body) return;
        const isExpanding = !head.classList.contains('open');
        this.setSectionOpen(head, body, isExpanding);
        this.syncSectionVisibility();
        if (!isExpanding) return;
        const firstInput = body.querySelector('input:not([type="hidden"]), select, textarea, button:not(.btn-clear)');
        if (firstInput) setTimeout(() => firstInput.focus(), 50);
      }

      // ---------- Risk ----------

      /**
       * Selects a risk level, sets the minimum check level it implies, and refreshes notices.
       * @param {string} level "low", "medium", or "high".
       * @returns {void}
       */
      setRiskLevel (level) {
        let activeBtn = null;
        this.elements.riskBtns.forEach(b => {
          const isActive = b.dataset.risk === level;
          b.classList.toggle('active', isActive);
          b.setAttribute('aria-pressed', isActive ? 'true' : 'false');
          if (isActive) activeBtn = b;
        });
        activeBtn?.parentElement?.previousElementSibling?.removeAttribute('style');
        const checkLevel = CONFIG.RISK_TO_CHECK_LEVEL[level];
        if (checkLevel) {
          this.elements.minCheckLevel.value = checkLevel;
          this.elements.minCheckLevel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        this.showRiskConsistencyNotices();
        this.scheduleUpdateProgress();
      }

      // ---------- Notices ----------

      /**
       * Calculates the risk notices for rows 1.8 to 1.11. Does not change the DOM or form state.
       * @param {{answers: Object<number,string>, level: string|null, isEit: boolean}} input
       * @returns {{noticesByQuestion: Object<number, Array<{message: string, type: 'warn'|'error'}>>, hasErrors: boolean}}
       */
      static evaluateRiskNotices ({ answers, level, isEit }) {
        const exp = level ? CONFIG.RISK_MAP[level] : null;
        const word = v => (v === 'yes' ? 'Yes' : 'No');

        const mismatch = (n, key) =>
          exp && answers[n] && answers[n] !== 'na' && answers[n] !== exp[key]
            ? [{
              message: `<b>Correction required:</b> Not consistent with Risk Level (<b>${level.toUpperCase()}</b>).
          Expected <b>"${word(exp[key])}"</b>.`,
              type: 'error',
            }]
            : [];

        const notices = { 8: mismatch(8, 'sc8'), 9: [], 10: mismatch(10, 'sc10'), 11: [] };

        if (answers[9] === 'yes') {
          notices[9].push({
            message: `<b>Action required:</b> Question 1.9 is "Yes". The <b>POR</b> must complete the
          <b>Section 3 - Check</b> and the <b>Section 5 - Independent Structural Review</b>.`, type: 'warn'
          });
          if (level === 'low') {
            notices[9].push({
              message: `<b>Correction required:</b> This is a non-standard application -
          the Risk Level should <b>not</b> be <b>Low</b>.`, type: 'error'
            });
          }
        }

        if (answers[10] === 'yes') {
          notices[10].push({
            message: `<b>Action required:</b> Question 1.10 is "Yes". The <b>POR</b> must complete this
          check form and the <a
            href="https://hydroshare.bchydro.bc.ca/sites/engineering/HydroWeb%20Documents/Engineering%20Check%20%2526%20Review%20Documents/High-Risk%20Work%20Independent%20Review%20Record.docx?d=w510f42b3084f4baf87b203f351d13ca8"
            target="_blank" rel="noopener noreferrer"><strong>High Risk Work Independent Review Record</strong></a>.`, type: 'warn'
          });
        }

        if (isEit && answers[11] === 'yes') {
          notices[11].push({
            message: `<b>Correction Required:</b> As an EIT for this work type, direct supervision from an
          experienced individual is required. Expected <b> "No" </b> for this question.`, type: 'error'
          });
        }
        if (answers[11] === 'no') {
          notices[11].push({
            message: `<b>Action required:</b> Question 1.11 is "No". As an EIT/Unqualified Engineer for
          this work type, direct supervision is required. The <b>POR / Direct Supervisor</b> must also complete the
          <b>Section 2 - Direct Supervision</b>.`, type: 'warn'
          });
        }

        // One rule for every question, so new error notices can't be forgotten.
        const hasErrors = Object.values(notices).some(list => list.some(n => n.type === 'error'));

        return { noticesByQuestion: notices, hasErrors };
      }
      /**
       * Compares Self-Check answers with the chosen risk level and shows notices on rows 1.8 to 1.11.
       * Also sets `#inconsistent`, which blocks PDF export until the answers are corrected.
       * Rules:
       *   1.8 and 1.10 must match RISK_MAP for the active level (N/A is ignored).
       *   1.9 = Yes needs a Check and an Independent Structural Review, and cannot be Low risk.
       *   1.10 = Yes needs the High Risk Work Independent Review Record.
       *   1.11 = Yes is not allowed for an EIT; 1.11 = No means Direct Supervision is required.
       * @returns {void}
       */
      showRiskConsistencyNotices () {
        const { noticesByQuestion, hasErrors } = CheckForm.evaluateRiskNotices({
          answers: this.formState.sc,
          level: this.getActiveRiskLevel(),
          isEit: this.isEitRole(),
        });

        this.#inconsistent = hasErrors;

        for (const [n, notices] of Object.entries(noticesByQuestion)) {
          this.renderNoticeStack('sc', Number(n), notices);
        }
      }

      /**
       * Renders notices under one checklist row. Skips the DOM write when the HTML is unchanged.
       * @param {string} prefix Section prefix.
       * @param {number} n 1-based question number.
       * @param {Array<{message: string, type?: 'warn'|'error'}>} blocks Notices to show.
       * @returns {void}
       */
      renderNoticeStack (prefix, n, blocks) {
        const stack = getById(`${prefix}${n}_notice_stack`);
        if (!stack) return;
        const html = (blocks ?? [])
          .map(
            ({ message, type = 'warn' }) => `
          <div class="notice row-notice ${type}">
            <span class="material-symbols-sharp">${type === 'error' ? 'error' : 'warning'}</span>
            <span>${message}</span>
          </div>`
          )
          .join('');
        if (this.#noticeCache.get(stack) === html) return;
        this.#noticeCache.set(stack, html);
        stack.innerHTML = html;
        stack.classList.toggle('hidden', !html);
      }

      // ---------- Section visibility ----------

      /**
       * Works out which sections to show from the current answers.
       * Rules:
       *   showDs      Direct Supervision: 1.11 is "No", or the role is EIT.
       *   showCheck   Check: minimum level is "Check", or risk is High.
       *   showPeer    Peer Review: any "No" in the Check, or a risk level is set, or the minimum
       *               level is Peer Review / Type 1 Independent Review.
       *   openS4      Open Peer Review: any "No" in the Check, or minimum level is Peer Review.
       *   openS5      Independent Review: 1.9 is "Yes" and risk is not Low.
       *   finalShown  Section 6: risk is High.
       * @returns {{showDs: boolean, showCheck: boolean, showPeer: boolean, openS4: boolean, openS5: boolean, showChNotice: boolean, finalShown: boolean}}
       */
      computeVisibilityState () {
        const isEit = this.isEitRole();
        const risk = this.getActiveRiskLevel();
        const isHighRisk = risk === 'high';
        const isLowRisk = risk === 'low';
        const minLevel = this.elements.minCheckLevel.value;
        const chHasNo = this.rowHasAnswer(this.elements.chRows, 'no');

        return {
          showDs: this.isSc11No() || isEit,
          showCheck: minLevel === 'Check' || isHighRisk,
          showPeer: chHasNo || !!risk || minLevel === 'Peer Review' || minLevel === 'Type 1 Independent Review Required',
          openS4: chHasNo || minLevel === 'Peer Review',
          openS5: !isLowRisk && this.isSc9Yes(),
          showChNotice: chHasNo,
          finalShown: isHighRisk,
        };
      }

      /**
       * Applies section visibility and required fields without scheduling another refresh.
       * @param {ReturnType<CheckForm['computeVisibilityState']>} state Result of computeVisibilityState.
       * @returns {void}
       */
      applyVisibilityState (state) {
        const e = this.elements;
        e.chNotice.classList.toggle('hidden', !state.showChNotice);
        this.setSectionVisibility(e.cardDs, e.s2Head, e.s2Body, state.showDs);
        this.setDirectSuperRequired(state.showDs);
        this.setRequired(e.cardDs, state.showDs);


        this.setSectionVisibility(e.cardCh, e.s3Head, e.s3Body, state.showCheck);
        this.setCheckerRequired(state.showCheck);
        this.setRequired(e.cardCh, state.showCheck);

        this.setSectionVisibility(e.cardPr, e.s4Head, e.s4Body, state.showPeer, state.openS4);
        if (state.showPeer && state.openS4 && this.#peerRequired === false) {
          this.setSectionOpen(e.s4Head, e.s4Body, true);
        }
        this.#peerRequired = state.openS4;
        this.setRequired(e.cardPr, this.isSectionActive(e.cardPr));

        this.setSectionVisibility(e.cardFinal, e.s6Head, e.s6Body, state.finalShown);
        this.setRequired(e.cardFinal, state.finalShown);

        this.setSectionVisibility(e.cardIr, e.s5Head, e.s5Body, state.openS5);
        this.setRequired(e.cardIr, state.openS5);
      }

      /**
       * Recomputes and applies section visibility.
       * @returns {void}
       */
      syncSectionVisibility () {
        this.applyVisibilityState(this.computeVisibilityState());
        this.syncCssStateClasses();
        this.scheduleUpdateProgress();
      }

      /**
       * Changes expansion only when a section becomes visible or hidden.
       * @param {Element} card Section card.
       * @param {Element} head Section header.
       * @param {Element} body Section body.
       * @param {boolean} visible Whether the section applies.
       * @param {boolean} [openOnShow=true] Whether to expand a newly visible section.
       * @returns {void}
       */
      setSectionVisibility (card, head, body, visible, openOnShow = true) {
        const wasHidden = card.classList.contains('hidden');
        card.classList.toggle('hidden', !visible);
        if (wasHidden !== !visible) this.setSectionOpen(head, body, visible && openOnShow);
      }

      /**
       * Returns whether a section participates in validation, progress, and export.
       * @param {Element|null} card Section card.
       * @returns {boolean}
       */
      isSectionActive (card) {
        if (!card || card.closest('.hidden, [hidden]')) return false;
        if (card === this.elements.cardPr) {
          return !!this.#peerRequired || this.elements.s4Body.classList.contains('open');
        }
        return true;
      }

      /**
       * Opens or closes a section and updates aria-expanded.
       * @param {Element|null} head Section header.
       * @param {Element|null} body Section body.
       * @param {boolean} open Target state.
       * @returns {void}
       */
      setSectionOpen (head, body, open) {
        if (!head || !body) return;
        head.classList.toggle('open', open);
        body.classList.toggle('open', open);
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      /**
       * Makes an input required and enabled, or optional and disabled.
       * @param {Element|null} input Input element.
       * @param {boolean} required Target state.
       * @returns {void}
       */
      #setEnabledRequired (input, required) {
        if (!input) return;
        if (required) {
          input.setAttribute('required', '');
          input.removeAttribute('disabled');
        } else {
          input.removeAttribute('required');
          input.setAttribute('disabled', '');
        }
      }

      /**
       * Enables or disables the Direct Supervisor field.
       * @param {boolean} required True when Direct Supervision applies.
       * @returns {void}
       */
      setDirectSuperRequired (required) {
        this.#setEnabledRequired(this.elements.directSuper, required);
      }

      /**
       * Enables or disables the Checker field.
       * @param {boolean} required True when a Check applies.
       * @returns {void}
       */
      setCheckerRequired (required) {
        this.#setEnabledRequired(this.elements.checker, required);
      }

      /**
       * Makes the date and name inputs of a card required (or disabled).
       * @param {Element|null} element Card element.
       * @param {boolean} required Target state.
       * @returns {void}
       */
      setRequired (element, required) {
        element?.querySelectorAll("input[id$='-date'], input[id$='-name']").forEach(input => this.#setEnabledRequired(input, required));
      }

      // ---------- Role labels ----------

      /**
       * Applies labels that never change, once at startup.
       * @returns {void}
       */
      applyStaticLabels () {
        const e = this.elements;
        setLabelText(e.scNameLabel, 'Professional of Record');
        setText(e.engineerResponseLabel, 'POR Response');
        setLabelText(e.scSigLabel, 'Signature (POR)');
        setText(e.checkerLabel, 'Checker');
        if (e.checkerInput) e.checkerInput.placeholder = 'Checker name...';
        setLabelText(e.chNameLabel, 'Name (Checker)');
        setLabelText(e.chSigLabel, 'Signature (Checker)');
        setText(e.checkerCommentsLabel, 'Checker Comments & Corrections');
      }

      /**
       * Applies the chosen role and refreshes dependent state, optionally presetting question 1.11.
       * An EIT always starts with 1.11 = "No" (direct supervision required).
       * @param {boolean} [resetSc11=true] True to reset the 1.11 answer to match the role.
       * @returns {void}
       */
      updateRoleLabels (resetSc11 = true) {
        this.#refreshState({ resetSc11 });
      }

      /**
       * Updates role labels and presets without triggering another refresh.
       * @param {boolean} resetSc11 Whether to preset question 1.11.
       * @returns {void}
       */
      #applyRoleLabels (resetSc11) {
        const isEit = this.isEitRole();
        const { sc11No, sc11Yes, engLabel, engInput } = this.elements;
        if (resetSc11) {
          if (sc11No) sc11No.checked = isEit;
          if (sc11Yes) sc11Yes.checked = false;
        }
        setText(engLabel, isEit ? 'Engineer-in-Training' : 'Engineer');
        if (engInput) engInput.placeholder = isEit ? 'EIT name...' : 'Engineer name...';
      }

      // ---------- Progress ----------
      /**
        * Counts answered questions and required fields across applicable sections. Does not change the DOM.
        * @returns {{pct: number, sections: Array<{s: object, cnt: number}>}}
        */
      #collectProgress () {
        const sections = this.sectionConfig.map(s => ({ s, cnt: Object.keys(this.formState[s.prefix]).length }));
        const applicableFields = this.elements.allRequiredFields.filter(el => {
          if (el.closest('.hidden, [hidden]')) return false;
          const card = el.closest('.card');
          const control = el.previousElementSibling;
          return !!control && !control.disabled && (!card || this.isSectionActive(card));
        });

        let total = applicableFields.length;
        let answered = applicableFields.filter(el => this.#isUnderlineHidden(el)).length;
        for (const { s, cnt } of sections) {
          if (!this.isSectionActive(s.cardEl)) continue;
          total += s.count;
          answered += cnt;
        }

        const pct = total ? Math.round((answered / total) * 100) : 0;
        return { pct, sections };
      }

      /**
       * Calculates every readiness rule once. Does not change the DOM.
       * Submit and PDF export have different requirements on purpose.
       * @returns {{pct: number, sections: Array, complete: boolean, fieldsValid: boolean,
       *   signaturesUnlocked: boolean, riskConsistent: boolean, canSubmit: boolean, canExportPdf: boolean}}
       */
      getReadinessState () {
        const { pct, sections } = this.#collectProgress();
        const complete = pct === 100;
        const fieldsValid = this.allRequiredFieldsValid();
        const signaturesUnlocked = this.#sig.allOpenEnabled();
        const riskConsistent = !this.#inconsistent;

        return {
          pct,
          sections,
          complete,
          fieldsValid,
          signaturesUnlocked,
          riskConsistent,
          canSubmit: complete && fieldsValid,
          canExportPdf: complete && fieldsValid && signaturesUnlocked && riskConsistent,
        };
      }

      /**
       * Refreshes section counts, completion indicators, and PDF-button state.
       * @returns {ReturnType<CheckForm['getReadinessState']>} The current readiness state.
       */
      updateProgress () {
        clearTimeout(this.#progressTimer);
        this.#progressTimer = null;

        const state = this.getReadinessState();

        for (const { s, cnt } of state.sections) {
          if (s.badge) s.badge.textContent = `${cnt} / ${s.count}`;
          if (!s.num) continue;
          const done = cnt === s.count;
          const wasDone = s.num.classList.contains('complete');
          s.num.classList.toggle('complete', done);
          if (done && !wasDone) s.num.innerHTML = '<span class="material-symbols-sharp"> check </span>';
          else if (!done && (wasDone || s.num.textContent !== s.label)) s.num.textContent = s.label;
        }

        this.elements.progressStrip.classList.toggle('complete', state.complete);
        this.elements.progressBar.value = state.pct;
        this.elements.progressPct.textContent = `${state.pct}`;
        this.elements.exportPdf?.classList.toggle('complete', state.canExportPdf);

        return state;
      }

      /**
       * Debounces updateProgress by 50 ms so bursts of input cause one update.
       * @returns {void}
       */
      scheduleUpdateProgress () {
        if (this.#progressTimer) clearTimeout(this.#progressTimer);
        this.#progressTimer = setTimeout(() => {
          this.#progressTimer = null;
          this.updateProgress();
        }, 50);
      }

      // ---------- Validation ----------

      /**
       * Sets the screen-reader announcement text.
       * @param {string} msg Message.
       * @returns {void}
       */
      showValidationMessage (msg) {
        if (this.elements.validationAnnouncer) this.elements.validationAnnouncer.textContent = msg;
      }

      /**
       * Checks every required field. A field is valid when its underline would be hidden.
       * @returns {boolean} True when all required fields are valid.
       */
      allRequiredFieldsValid () {
        return Array.from(this.elements.allRequiredFields).every(el => this.#isUnderlineHidden(el));
      }

      /**
       * Colours the labels of invalid required fields red for DURATION ms.
       * @returns {void}
       */
      highlightInvalidFields () {
        for (const el of this.elements.allRequiredFields) {
          if (this.#isUnderlineHidden(el)) continue;
          const label = el.parentElement.querySelector('.field-label')
            ?? el.closest('div[class$="-cell"]')?.querySelector('.field-label');
          if (!label) continue;
          label.style.color = 'var(--color-error)';
          setTimeout(() => label.style.removeProperty('color'), DURATION);
        }
      }

      /**
       * Determines whether an underline counts as satisfied without reading computed styles.
       * Hidden or inactive cards, disabled controls, and valid controls count as satisfied.
       * @param {Element} el An underline element.
       * @returns {boolean} True when the field counts as valid.
       */
      #isUnderlineHidden (el) {

        if (el.closest('.hidden, [hidden]')) return true;
        const card = el.closest('.card');
        if (card && !this.isSectionActive(card)) return true;
        const ctrl = el.previousElementSibling;
        if (!ctrl) return true;
        if (ctrl.disabled) return true; // disabled -> not required
        if (ctrl.classList?.contains('role-selector')) return !!ctrl.querySelector('input[type="radio"]:checked');
        if (ctrl.classList?.contains('risk-row')) return !!ctrl.querySelector('.risk-btn.active');
        if (ctrl.classList?.contains('select-wrapper')) return !!ctrl.querySelector('select').validity?.valid;
        if (ctrl.tagName === 'INPUT' || ctrl.tagName === 'SELECT' || ctrl.tagName === 'TEXTAREA') {
          return ctrl.validity?.valid;
        }
        return true;
      }

      /**
       * Announces and toasts the "form not ready" message.
       * @returns {void}
       */
      #notReadyMessage () {
        this.showValidationMessage('Not all required fields are filled / Not all check questions are answered or answered correctly.');
        this.showToast(
          'Not all <b>required (Red Underlines)</b> fields are filled / Not all check questions are answered or answered correctly.',
          'error'
        );
      }

      /**
       * Handles the form's submit event: validates and shows a message when not ready.
       * @returns {void}
       */
      handleSubmitAttempt () {
        if (!this.updateProgress().canSubmit) this.#notReadyMessage();
      }

      /**
       * Checks that the form can be exported to PDF.
       * Requires: all required fields valid, 100% progress, applicable sections' signatures unlocked,
       * and no risk inconsistencies.
       * @returns {boolean} True when export may proceed.
       */
      pdfValidation () {
        if (this.updateProgress().canExportPdf) return true;
        this.highlightInvalidFields();
        this.#notReadyMessage();
        return false;
      }

      // ---------- Clear section ----------

      /**
       * Clears one section's fields, answers, and signatures, then refreshes dependent state.
       * @param {string} sectionId Id of the section body ("s1", "s2", ..., or "sec-info-body").
       * @returns {void}
       */
      clearSection (sectionId) {
        const sec = getById(sectionId);
        if (!sec) return;
        this.clearFormControls(sec);
        this.restoreDefaults(sec);
        this.#sig.refreshPreviews();

        if (sectionId === 's3') this.#sig.setEnabled('ch', false);
        if (sectionId === 's4') this.#sig.setEnabled('pr', false);
        if (sectionId === 's5') this.#sig.setEnabled('ir', false);
        

        this.#refreshState({ resetSc11: sec.contains(this.elements.scRoleEng) });
        this.showToast('Section cleared', 'info');
      }

      /**
       * Resets controls inside a root; the caller refreshes derived form state afterward.
       * @param {ParentNode} root Section or document.
       * @returns {void}
       */
      clearFormControls (root) {
        root.querySelectorAll('input[type="radio"]').forEach(r => {
          r.checked = false;
        });
        root
          .querySelectorAll(
            'input[type="text"], input[type="number"], input[type="date"], input[type="hidden"],   input[type = "file"]'
          )
          .forEach(i => {
            i.value = '';
          });
        root.querySelectorAll('select').forEach(s => {
          s.selectedIndex = 0;
        });
        root.querySelectorAll('textarea').forEach(t => {
          t.value = '';
        });
        root.querySelectorAll('.risk-btn').forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-pressed', 'false');
        });
        root.querySelectorAll('.sig-draw-surface, .sig-upload-area').forEach(el => el.classList.remove('has-signature'));
        this.#comments.clearContent(root);
        this.#comments.clearGalleries(root);
        this.#comments.syncAllHidden();
      }

      /**
       * Restores the revision and role defaults, but only if they live inside the cleared root.
       * @param {ParentNode} [root=document] Cleared root.
       * @returns {void}
       */
      restoreDefaults (root = document) {
        if (root.contains(this.elements.revision)) this.elements.revision.value = '0';
        if (root.contains(this.elements.scRoleEng)) this.elements.scRoleEng.checked = true;
      }

      // ---------- Toast ----------

      /**
       * Hides the global notice.
       * @returns {void}
       */
      hideToast () {
        this.#toast.hide();
      }

      /**
       * Shows a message in the global notice.
       * @param {string} msg Message (HTML allowed).
       * @param {'info'|'success'|'error'|'warn'} [type='info'] Style variant.
       * @returns {void}
       */
      showToast (msg, type = 'info') {
        this.#toast.show(msg, type);
      }

      // ---------- CSS state classes ----------

      /**
       * Mirrors DOM state into CSS classes so stylesheets do not need :has() selectors.
       * @returns {void}
       */
      syncCssStateClasses () {
        document.querySelectorAll('.sec-right').forEach(el => {
          el.classList.toggle('has-role-selector', !!el.querySelector('.role-selector'));
        });
        document.querySelectorAll('.meta-cell').forEach(el => {
          el.classList.toggle('is-disabled', !!el.querySelector('input:disabled, select:disabled, textarea:disabled'));
        });
        document.querySelectorAll('.comments-area').forEach(el => {
          el.classList.toggle('has-fallback-editor', !!el.querySelector('.comments-editor-fallback'));
        });
      }

      // ---------- Reset ----------

      /**
       * Resets the entire form after the user confirms.
       * @returns {void}
       */
      resetForm () {
        if (!confirm('Reset entire form? All data will be lost.')) return;
        this.clearFormControls(document);
        this.restoreDefaults();
        ['ch', 'pr', 'ir'].forEach(p => this.#sig.setEnabled(p, false));
        this.#sig.refreshPreviews();
        this.#refreshState({ resetSc11: true });
        this.showToast('Form reset', 'info');
      }

      // ============================================================
      // 9. PDF export
      // ============================================================

      // --- 1. PDF-Lib signature field injection ---

      /**
       * Adds empty, clickable digital-signature fields to the generated PDF.
       * pdfmake cannot create form fields, so pdf-lib post-processes the file: it adds a
       * signature widget annotation per recorded position and registers them in the AcroForm.
       *
       * Coordinate note: pdfmake measures `top` from the top of the page, but the PDF format
       * measures `y` from the bottom. A rectangle's bottom edge is therefore
       *   y = pageHeight - top - height
       * and the PDF Rect is [left, y, left + width, y + height].
       * @param {Uint8Array} pdfBytes PDF generated by pdfmake.
       * @returns {Promise<Uint8Array>} PDF bytes with signature fields.
       */
      async #addSignatureFields (pdfBytes) {
        if (!this.#sigFields.length) return pdfBytes;
        try {
          if (!window.PDFLib?.PDFDocument) {
            await loadCdnAsset('PDFLIB_JS', 'script', 30000, () =>
              Boolean(window.PDFLib?.PDFDocument && window.PDFLib?.PDFName && window.PDFLib?.PDFString)
            );
          }
          const { PDFDocument, PDFName, PDFString } = window.PDFLib;

          // Keep the original document metadata when adding signature fields.
          const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
          const ctx = doc.context;
          const pages = doc.getPages();
          const widgetRefs = [];

          // pdfmake may lay a node out more than once; keep the last position per field
          const fields = new Map(this.#sigFields.map(sig => [sig.name, sig]));
          for (const sig of fields.values()) {
            const page = pages[sig.page - 1];
            if (!page) continue;
            const y = page.getHeight() - sig.top - sig.height; // flip from top-based to bottom-based coordinates
            // Give each signature widget an empty normal appearance stream.
            const appearance = ctx.register(
              ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, sig.width, sig.height], Resources: {} })
            );
            const widget = ctx.obj({
              Type: 'Annot',
              Subtype: 'Widget',
              FT: 'Sig',
              T: PDFString.of(sig.name),
              TU: PDFString.of(sig.tooltip),
              F: 4, // Print flag
              Rect: [sig.left, y, sig.left + sig.width, y + sig.height],
              AP: { N: appearance },
              P: page.ref,
            });
            const ref = ctx.register(widget);
            page.node.addAnnot(ref);
            widgetRefs.push(ref);
          }

          if (widgetRefs.length > 0) {
            // SigFlags 1 = SignaturesExist.
            const acroForm = ctx.obj({ Fields: ctx.obj(widgetRefs), SigFlags: 1 });
            doc.catalog.set(PDFName.of('AcroForm'), ctx.register(acroForm));
          }
          return await doc.save();
        } catch (error) {
          throw new Error('Could not add PDF signature fields.', { cause: error });
        }
      }

      // --- 2. Main export handler ---

      /**
       * Validates the form, builds the PDF, adds signature fields, and downloads the file.
       * @returns {Promise<void>}
       */
      async exportPdf () {
        if (!this.pdfValidation()) return;
        const button = this.elements.exportPdf;
        if (!button || button.disabled) return;

        button.disabled = true;
        const buttonText = query('.button-text', button);
        const originalText = buttonText?.textContent || 'Save PDF';
        if (buttonText) buttonText.textContent = 'Preparing PDF…';

        try {
          this.#comments.syncAllHidden();
          if (!window.pdfMake?.createPdf)
            await loadCdnAsset('PDFMAKE_JS', 'script', 30000, () => typeof window.pdfMake?.createPdf === 'function');
          if (!window.pdfMake?.createPdf) throw new Error('PDF library failed to load.');
          if (!pdfMakeFontsLoaded) {
            await loadCdnAsset('PDFMAKE_FONTS_JS', 'script', 30000);
            pdfMakeFontsLoaded = true;
          }
          window.pdfMake.addFonts({
            Roboto: {
              normal: 'Roboto-Regular.ttf',
              bold: 'Roboto-Medium.ttf',
              italics: 'Roboto-Italic.ttf',
              bolditalics: 'Roboto-MediumItalic.ttf'
            }
          });

          const definition = await this.#buildPdfDefinition();
          const title = safeFileBase(getById('workTitle')?.value);
          const ts = new Date().toLocaleDateString('en-CA');

          const pdfBytes = await window.pdfMake.createPdf(definition).getBuffer();

          const finalBytes = await this.#addSignatureFields(pdfBytes);
          downloadBlob(new Blob([finalBytes], { type: 'application/pdf' }), `${title}_Check_Form_${ts}.pdf`);
          this.showToast('PDF saved successfully', 'success');
          window.gtag?.('event', 'export_pdf');
        } catch (error) {
          console.error('PDF export failed:', error);
          const message =
            error instanceof Error && /screenshot|image|PDF signature fields/.test(error.message)
              ? error.message
              : 'Could not create the PDF. Please try again.';
          this.showToast(message, 'error');
        } finally {
          button.disabled = false;
          if (buttonText) buttonText.textContent = originalText;
          
        }
      }

      // --- 3. PDF definition builder ---

      /**
       * Returns a section's signature image prepared for the PDF, or '' when unsigned.
       * @param {string} prefix Section prefix.
       * @returns {Promise<string>} PNG data URL, or '' when unsigned.
       */
      async #signatureForPdf (prefix) {
        const dataUrl = getById(`${prefix}_sig_data`)?.value || '';
        if (!dataUrl) return '';
        // Signatures fit within 120 pt wide; 480 px is 4x that, enough for print. Keep PNG for transparency.
        return this.#imageForPdf(dataUrl, `${prefix} signature`, { maxWidth: 480 });
      }

      /**
       * Decodes an image, scales it to the pixel limits, and re-encodes it.
       *
       * Images are only shrunk, never enlarged, and retain their aspect ratio.
       * JPEG has no transparency, so a white background is painted first for JPEG output.
       * @param {string} dataUrl Source image data URL.
       * @param {string} description Name used in error messages.
       * @param {{maxWidth?: number, maxHeight?: number, type?: string}} [opts] Pixel limits and output MIME type.
       * @returns {Promise<string>} Re-encoded data URL (quality 0.85 for JPEG).
       */
      async #imageForPdf (dataUrl, description, { maxWidth = 1200, maxHeight = 400, type = 'image/png' } = {}) {
        const image = new Image();
        image.src = dataUrl;
        try {
          await image.decode();
        } catch {
          throw new Error(`Could not read the ${description} image.`);
        }
        let wRatio = maxWidth / image.naturalWidth;
        let hRatio = maxHeight / image.naturalHeight;
        const scale = Math.min(1, wRatio, hRatio);

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.naturalWidth * scale);
        canvas.height = Math.round(image.naturalHeight * scale);
        const context = canvas.getContext('2d');
        if (!context) throw new Error(`Could not process the ${description} image.`);
        if (type === 'image/jpeg') {
          context.fillStyle = '#fff';
          context.fillRect(0, 0, canvas.width, canvas.height);
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL(type, 0.85);
      }

      /**
       * Tells whether a section card applies and belongs in the PDF.
       * @param {string} cardId Card element id.
       * @returns {boolean}
       */
      #isPdfCardVisible (cardId) {
        return this.isSectionActive(getById(cardId));
      }

      /**
       * Returns the section visibility used for PDF data and document generation.
       * @returns {Object<string, boolean>} Visibility by section prefix.
       */
      #pdfSectionVisibility () {
        return Object.fromEntries(
          SECTION_DEFS.map(({ prefix, cardId }) => [prefix, this.#isPdfCardVisible(cardId)])
        );
      }

      /**
       * Converts a comment box into pdfmake content: text runs with bold / italic / underline /
       * links, ordered and bullet lists, and embedded images.
       * @param {string} id Hidden field id of the comment box.
       * @returns {Promise<Array<Object>>} pdfmake content blocks (empty when there is no content).
       */
      async #commentContent (id) {
        const container = getById(`${id}-editor`);
        let source = container?.matches('.comments-inline-editor') ? container : container?.querySelector('.ql-editor');
        if (!source || (!(source.innerText || source.textContent || '').trim() && !source.querySelector('img[src]'))) {
          source = document.createElement('div');
          source.innerHTML = sanitizeHtml(getById(id)?.value || '');
        }

        const content = [];
        let imageIndex = 0;
        const hasEditorContent = Boolean((source.innerText || source.textContent || '').trim() || source.querySelector('img[src]'));

        /** Converts an embedded image to a page-sized pdfmake image block. */
        const pdfImage = async image => {
          const src = image.getAttribute('src') || '';
          imageIndex += 1;
          if (!SAFE_DATA_IMAGE.test(src)) {
            throw new Error(`The ${id} screenshot ${imageIndex} is not an embedded image. Paste it into the editor and
            try again.`);
          }
          return {
            image: await this.#imageForPdf(src, `${id} screenshot ${imageIndex}`, {
              maxWidth: 2000, maxHeight: 2000, type: 'image/jpeg', }),
            fit: [...PDF_COMMENT_IMAGE_FIT],
            margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]],
          };
        };

        /** Adds the formatting that an element contributes (bold, italics, underline, safe link) to inherited marks. */
        const marksFor = (element, inherited) => {
          const marks = { ...inherited };
          if (element.matches('strong, b')) marks.bold = true;
          if (element.matches('em, i')) marks.italics = true;
          if (element.matches('u')) marks.decoration = 'underline';
          const href = element.getAttribute('href') || '';
          if (element.matches('a[href]') && href && isSafeUrl(href)) {
            marks.link = href;
            marks.color = '#0563C1';
            marks.decoration = 'underline';
          }
          return marks;
        };

        /**
         * Converts inline nodes to pdfmake blocks. Text and inline elements collect into one
         * paragraph; an image ends the current paragraph and becomes its own block.
         */
        const inlineContent = async (nodes, prefix = '') => {
          const blocks = [];
          let runs = prefix ? [{ text: prefix }] : [];
          /** Emits the collected runs as one paragraph. */
          const flush = () => {
            if (!runs.length) return;
            blocks.push({ text: runs, style: 'commentValue', margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]] });
            runs = [];
          };
          /** Walks a node, carrying the active text marks down to its children. */
          const visit = async (node, marks = {}) => {
            if (node.nodeType === Node.TEXT_NODE) {
              if (node.nodeValue) {
                runs.push({ text: node.nodeValue, ...marks });
              }
              return;
            }
            if (node.nodeType !== Node.ELEMENT_NODE) return;
            if (node.matches('img[src]')) {
              flush();
              blocks.push(await pdfImage(node));
              return;
            }
            if (node.matches('br')) {
              runs.push({ text: '\n', ...marks });
              return;
            }
            const nextMarks = marksFor(node, marks);
            for (const child of node.childNodes) await visit(child, nextMarks);
          };
          for (const node of nodes) await visit(node);
          flush();
          return blocks;
        };

        /**
         * Converts a block-level node. Lists get a "• " or "N. " prefix and a left indent of
         * 12 pt per Quill indent level (indent = level * 12).
         */
        const renderBlocks = async node => {
          if (node.nodeType === Node.TEXT_NODE) {
            return node.nodeValue?.trim() ? inlineContent([node]) : [];
          }
          if (node.nodeType !== Node.ELEMENT_NODE) return [];
          if (node.matches('ol, ul')) {
            const rendered = [];
            let number = 0;
            for (const item of [...node.children].filter(child => child.matches('li'))) {
              number += 1;
              const isBullet = item.getAttribute('data-list') === 'bullet' || node.matches('ul');
              const indent = [...item.classList].map(className => /^ql-indent-(\d+)$/.exec(className)).find(Boolean);
              const prefix = isBullet ? '\u2022 ' : `${number}. `;
              const inlineNodes = [...item.childNodes].filter(
                child =>
                  !(child.nodeType === Node.ELEMENT_NODE && child.matches('ol, ul')) &&
                  !(child.nodeType === Node.ELEMENT_NODE && child.matches('.ql-ui'))
              );
              const itemBlocks = await inlineContent(inlineNodes, prefix);
              const leftIndent = indent ? Number(indent[1]) * 12 : 0;
              itemBlocks.forEach(block => {
                if (block.margin) block.margin[0] = leftIndent;
              });
              rendered.push(...itemBlocks);
              for (const nested of [...item.children].filter(child => child.matches('ol, ul'))) {
                rendered.push(...(await renderBlocks(nested)));
              }
            }
            return rendered;
          }
          if (node.matches('p, div')) return inlineContent(node.childNodes);
          if (node.matches('img[src]')) return [await pdfImage(node)];
          return inlineContent([node]);
        };

        if (hasEditorContent) {
          for (const child of source.childNodes) content.push(...(await renderBlocks(child)));
        }
        const galleryImages = [...(getById(`${id}-gallery`)?.querySelectorAll('.image-thumbnail img[src]') || [])];
        if (!source.querySelector('img[src]')) {
          for (const image of galleryImages) content.push(await pdfImage(image));
        }
        return content;
      }

      /**
       * Reads the form into a plain object used to build the PDF.
       * Reads checklist and field values for all sections; signatures and comments are loaded
       * only for sections marked visible.
       * @param {Object<string, boolean>} visible Section visibility by key (info, sc, ds, ch, pr, ir, fT1).
       * @returns {Promise<Object>} Data object grouped by section.
       */
      async #collectPdfData (visible) {
        /** Trimmed value of an input by id. */
        const value = id => getById(id)?.value?.trim() || '';
        /** Value of a Work Info field, or null when its cell is disabled (so it is omitted from the PDF). */
        const enabledMetaValue = id => (getById(id)?.closest('.meta-cell.is-disabled') ? null : value(id));
        /** Selected value of a radio group. */
        const checked = name => query(`input[name="${name}"]:checked`)?.value || '';
        /** Display text for a yes / no / na radio group. */
        const answer = name => answerLabel(checked(name));
        /** Question and answer text for every row of a section. */
        const checklist = prefix =>
          [...(getById(`${prefix}-rows`)?.querySelectorAll('.check-row') || [])].map(row => {
            const selected = row.querySelector('input[type="radio"]:checked');
            return {
              question: row.querySelector('.check-text')?.textContent.trim() || '',
              answer: selected
                ? query(`label[for="${CSS.escape(selected.id)}"]`, row)?.textContent.trim() || selected.value
                : 'Not answered',
            };
          });

        const sigOf = {};
        for (const prefix of CONFIG.SIG_PREFIXES) {
          sigOf[prefix] = visible[prefix] ? await this.#signatureForPdf(prefix) : '';
        }
        // Which section each comment box belongs to (decides whether it is exported).
        const commentSections = {
          checkerComments: 'ch',
          engineerResponse: 'ch',
          reviewerComments: 'pr',
          engineerResponse_2: 'pr',
          ind_reviewerComments: 'ir',
          ind_engineerResponse_2: 'ir',
        };
        const comments = {};
        for (const [id] of CONFIG.COMMENT_FIELDS) {
          comments[id] = visible[commentSections[id]] ? await this.#commentContent(id) : [];
        }

        return {
          workInfo: {
            title: value('workTitle'),
            revision: value('revision'),
            role: checked('sc_role'),
            riskLevel: query('.risk-btn.active')?.textContent.trim() || '',
            deliverable: value('deliverable'),
            minCheckLevel: value('minCheckLevel'),
            engineer: value('engineer'),
            directSupervisor: enabledMetaValue('direct-supervisor'),
            checker: enabledMetaValue('checker'),
          },
          selfCheck: {
            sectionTitle: '1. Self Check',
            prefix: 'sc',
            checklist: checklist('sc'),
            name: value('sc-name'),
            date: value('sc-date'),
            signature: sigOf.sc,
          },
          directSupervision: {
            sectionTitle: '2. Direct Supervision',
            prefix: 'ds',
            checklist: checklist('ds'),
            supervisor: enabledMetaValue('direct-supervisor'),
          },
          check: {
            sectionTitle: '3. Check',
            prefix: 'ch',
            checklist: checklist('ch'),
            name: value('ch-name'),
            date: value('ch-date'),
            signature: sigOf.ch,
            comments: comments.checkerComments,
            response: comments.engineerResponse,
            addressed: answer('ch_c'),
          },
          peerReview: {
            sectionTitle: '4. Peer Review',
            prefix: 'pr',
            checklist: checklist('pr'),
            name: value('pr-name'),
            date: value('pr-date'),
            signature: sigOf.pr,
            comments: comments.reviewerComments,
            response: comments.engineerResponse_2,
            addressed: answer('pr_c'),
          },
          independentReview: {
            sectionTitle: '5. Independent Structural Review',
            prefix: 'ir',
            checklist: checklist('ir'),
            name: value('ir-name'),
            date: value('ir-date'),
            signature: sigOf.ir,
            comments: comments.ind_reviewerComments,
            response: comments.ind_engineerResponse_2,
            addressed: answer('ir_c'),
          },
          tier1Reviewer: {
            date: value('fT1-date'),
            assignedReviewer: value('fT1-name'),
            tlSignature: sigOf.fT1,
          },
        };
      }

      /**
       * Collects current PDF data without validating the form or downloading a PDF.
       * @returns {Promise<Object>} Data object grouped by section.
       */
      collectPdfData () {
        this.#comments.syncAllHidden();
        return this.#collectPdfData(this.#pdfSectionVisibility());
      }

      /**
       * Builds the pdfmake document definition: A4 page, styles, applicable content sections,
       * and a `pageBreakBefore` callback that records signature-field positions.
       * @returns {Promise<Object>} pdfmake document definition.
       */
      async #buildPdfDefinition () {
        const visible = this.#pdfSectionVisibility();

        const [data, logo] = await Promise.all([this.#collectPdfData(visible), this.#logoDataUrl()]);
        this.#sigFields = [];
        this.#sigTooltips = {};

        const content = [this.#buildFormHeader(logo)];
        if (visible.info) content.push(this.#buildWorkInfoSection(data.workInfo));
        if (visible.sc) content.push(this.#buildSelfCheckSection(data.selfCheck, visible.ds ? data.directSupervision : null));
        if (visible.ch) content.push(this.#buildCheckSection(data.check));
        if (visible.pr) content.push(this.#buildPeerReviewSection(data.peerReview));
        if (visible.ir) content.push(this.#buildIndependentReviewSection(data.independentReview));
        if (visible.fT1) content.push(this.#buildTier1Section(data.tier1Reviewer));

        return {
          version: '1.7',
          subset: 'PDF/A-3b',
          tagged: true,
          displayTitle: true,
          pageSize: 'A4',
          pageMargins: [...PDF_PAGE_MARGINS],
          permissions: {
            modifying: true,
            copying: true,
            annotating: true,
            fillingForms: true,
            contentAccessibility: true,
            documentAssembly: true
          },
          info: {
            title: 'BC Hydro Distribution Engineering Check & Review Form',
            author: 'Kan Tang',
            subject: 'Check & Review Form',
            keywords: 'EGBC Compliance',
            creator: 'Kan Tang',
            producer: 'Kan Tang',
          },
          content,
          styles: {
            header: { fontSize: PDF_FONT_SIZES.xl, bold: true, color: '#0074a4', margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8]] },
            subheader: { fontSize: PDF_FONT_SIZES.lg, bold: true, color: '#046a38', margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[16], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]] },
            sectionTitle: { fontSize: PDF_FONT_SIZES.lg, bold: true, fillColor: '#E8F0FE', margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]] },
            label: { bold: true, fontSize: PDF_FONT_SIZES.sm, color: '#333333' },
            value: { fontSize: PDF_FONT_SIZES.base, color: '#000000' },
            commentValue: { fontSize: PDF_FONT_SIZES.base, color: '#000000', lineHeight: 1.3 },
            warning: { fontSize: PDF_FONT_SIZES.xs, italics: true, color: '#fa4616', margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]] },
            tableHeader: { bold: true, fontSize: PDF_FONT_SIZES.sm, color: '#ffffff', fillColor: '#05a1c6' },
          },
          defaultStyle: { font: 'Roboto', fontSize: PDF_FONT_SIZES.base },
          /**
           * Records the position of each "sigfield:*" node during layout.
           * Always returns false, so it does not request a page break.
           * @param {Object} node Current pdfmake layout node.
           * @param {Object} nodeContainer Access to neighboring layout nodes.
           * @returns {boolean} Always false.
           */
          pageBreakBefore: (node, nodeContainer) => {
            const id = String(node.id ?? '');
            

            if (id.startsWith('sigfield:') && node.startPosition) {
              const name = id.slice('sigfield:'.length);
              const prefix = name.slice(0, -'_digital_signature'.length);
              const { pageNumber, pageInnerWidth, left, top } = node.startPosition;
              // The node starts inside the cell padding; the widget should start at the cell border.
              // Field geometry (points):
              //   left   = node left - horizontal padding      (back out to the cell border)
              //   top    = node top  - vertical padding
              //   width  = innerWidth - fixed column 1 - fixed column 2 - 4 * horizontal padding - 2
              //            The '*' column gets what remains. The two fixed columns each add a left and
              //            right padding (2 * 2 = 4 paddings), and 2 pt is allowed for the four 0.5 pt
              //            vertical border lines.
              //   height = cell height + 2 * vertical padding   (the full cell)
              this.#sigFields.push({
                name,
                tooltip: this.#sigTooltips[name] ?? 'Digital signature',
                page: pageNumber,
                left: left - SIG_CELL_HORIZONTAL_PADDING,
                top: top - SIG_CELL_PADDING,
                width:
                  pageInnerWidth -
                  SIG_TABLE_FIXED_COLUMN_WIDTHS[0] -
                  SIG_TABLE_FIXED_COLUMN_WIDTHS[1] -
                  SIG_CELL_HORIZONTAL_PADDING * 4 -
                  2,
                height: this.#signatureCellHeight(prefix) + SIG_CELL_PADDING * 2,
              });
            }
            return false;
          },
        };
      }

      /**
       * Creates the empty placeholder node that marks where a PDF signature field goes.
       * @param {string} prefix Section prefix.
       * @param {string} label Name shown in the field's tooltip.
       * @returns {{text: string, fontSize: number, id: string, margin: number[]}} pdfmake node.
       */
      #signatureField (prefix, label) {
        const name = `${prefix}_digital_signature`;
        this.#sigTooltips[name] = `Digital signature: ${label}`;
        return { text: ' ', fontSize: PDF_FONT_SIZES.base, id: `sigfield:${name}`, margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0]] };
      }

      /**
       * Height of a signature cell in points.
       * The Independent Review cell is taller because it holds a signature and a professional seal:
       *   height = 2 * SIG_CELL_HEIGHT + 2 * SIG_CELL_PADDING   (for "ir")
       *   height = SIG_CELL_HEIGHT                               (all others)
       * @param {string} prefix Section prefix.
       * @returns {number} Height in points.
       */
      #signatureCellHeight (prefix) {
        return prefix === 'ir' ? SIG_CELL_HEIGHT * 2 + SIG_CELL_PADDING * 2 : SIG_CELL_HEIGHT;
      }

      /**
       * Fits and centers a signature image within its table cell.
       * @param {string} signatureUrl Signature image data URL.
       * @param {string} prefix Section prefix.
       * @returns {Object} pdfmake image node.
       */
      #signatureImage (signatureUrl, prefix) {
        return {
          image: signatureUrl,
          fit: [120, this.#signatureCellHeight(prefix)],
          alignment: 'center',
          verticalAlignment: 'middle',
        };
      }

      // ---------- PDF helpers ----------

      /**
       * Builds a name / date / signature table. Without an image, the signature cell holds an
       * empty field that becomes a clickable signature box.
       * @param {string} name Typed name.
       * @param {string} date Date text.
       * @param {string} signatureUrl Signature image data URL, or ''.
       * @param {string} title Role title shown on the name column.
       * @param {string} prefix Section prefix.
       * @returns {Object} pdfmake table node.
       */
      #buildSignatureBlock (name, date, signatureUrl, title, prefix) {
        
        return this.#signatureTable(
          [
            { text: `${title} Name`, style: 'label' },
            { text: 'Date', style: 'label' },
            { text: prefix === 'ir' ? 'Signature and Seal' : 'Signature', style: 'label' },
          ],
          [
            { text: name || 'N/A', style: 'value' },
            { text: date || 'N/A', style: 'value' },
            signatureUrl
              ? this.#signatureImage(signatureUrl, prefix)
              : this.#signatureField(prefix, title),
          ],
          prefix,
        );
      }

      /**
       * Builds a three-column signature table with a fixed-height signing row.
       * @param {Object[]} headerCells Three header cells.
       * @param {Object[]} valueCells Three value cells.
       * @param {string} prefix Section prefix (sets the row height and the keep-together id).
       * @returns {Object} pdfmake table node.
       */
      #signatureTable (headerCells, valueCells, prefix) {
        return {
          id: `keep-table:signature:${prefix}`,
          table: {
            widths: [...SIG_TABLE_FIXED_COLUMN_WIDTHS, '*'],
            // The signing row has a fixed height so the field can match the cell exactly
            heights: row => (row === 1 ? this.#signatureCellHeight(prefix) : undefined),
            body: [headerCells.map(cell => ({ ...cell, fillColor: '#EDEDED' })), valueCells],
          },
          layout: this.#borderedTableLayout(),
          margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]],
          unbreakable: true,
        };
      }

      /**
       * Table layout with thin grey borders and the shared cell padding.
       * @returns {Object} pdfmake layout object.
       */
      #borderedTableLayout () {
        return {
          hLineColor: () => '#BFBFBF',
          vLineColor: () => '#BFBFBF',
          hLineWidth: () => PDF_TABLE_BORDER_WIDTH,
          vLineWidth: () => PDF_TABLE_BORDER_WIDTH,
          paddingLeft: () => SIG_CELL_HORIZONTAL_PADDING,
          paddingRight: () => SIG_CELL_HORIZONTAL_PADDING,
          paddingTop: () => SIG_CELL_PADDING,
          paddingBottom: () => SIG_CELL_PADDING,
        };
      }

      /**
       * Creates the light horizontal-line layout used by PDF information and checklist tables.
       * @returns {Object} pdfmake layout object.
       */
      #lightHorizontalLines () {
        return {
          hLineWidth: (i, node) => {
            if (i === 0) {
              return 0;
            }
            return (i === node.table.headerRows) ? 2 : 0.5;
          },
          vLineWidth: () => {
            return 0;
          },
          hLineColor: (i) => {
            return i === 1 ? 'black' : '#BFBFBF';
          },
          paddingLeft: (i) => {
            return i === 0 ? 0 : 8;
          },
          paddingRight: (i, node) => {
            return (i === node.table.widths.length - 1) ? 0 : 8;
          }
        };
      }

      /**
       * Builds the comments / response table with the response below the comments.
       * @param {Object[]} comments pdfmake content for comments.
       * @param {Object[]} response pdfmake content for the engineer response.
       * @returns {Object} pdfmake node.
       */
      #buildCommentsBlock (comments, response) {
        /** Cell content, or "None" when empty. */
        const cell = content => ({
          stack: content.length ? content : [{ text: 'None', style: 'value' }],
        });
        return {
          stack: [
            {
              id: 'keep-table:comments',
              table: {
                widths: ['*'],
                body: [
                  [{ text: 'Comments & Corrections', style: 'label', fillColor: '#EDEDED' }],
                  [cell(comments)],
                  [{ text: 'Engineer Response', style: 'label', fillColor: '#EDEDED' }],
                  [cell(response)],

                ],
              },
              layout: this.#borderedTableLayout(),
              margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4]],
            },
          ],
          margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8]],
          unbreakable: ![...comments, ...response].some(b => b.image) && comments.length + response.length <= 10,
        };
      }

      /**
       * Builds a checklist table (question and response).
       * @param {Array<{question: string, answer: string}>} rows Checklist rows.
       * @param {string} sectionId Checklist section identifier.
       * @returns {Object} pdfmake table node.
       */
      #buildChecklistBlock (rows, sectionId) {
        return {
          layout: this.#lightHorizontalLines(),
          table: {
            id: `checklist:${sectionId}`,
            widths: ['*', 50],
            headerRows: 1,
            keepWithHeaderRows: 1,
            body: [
              [
                { text: 'Checklist item', style: 'tableHeader' },
                { text: 'Response', style: 'tableHeader' },
              ],
              ...rows.map(({ question, answer }) => [
                { text: question, style: 'value' },
                { text: answer, style: 'value', verticalAlignment: 'middle', alignment: 'left', },
              ]),
            ],
          },
          margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[4], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8]],
          unbreakable: true,
        };
      }

      /**
       * Downloads the BC Hydro logo as a data URL (cached). Gives up after 4 s.
       * @returns {Promise<string>} Data URL, or '' when the logo cannot be loaded.
       */
      async #logoDataUrl () {
        if (this.#logoCache) return this.#logoCache;
        try {
          const response = await fetch(BC_HYDRO_LOGO_URL, { signal: AbortSignal.timeout(4000) });
          if (!response.ok) return '';
          this.#logoCache = await readBlobAsDataUrl(await response.blob());
          return this.#logoCache;
        } catch {
          return '';
        }
      }

      // ---------- PDF section builders ----------
      /**
       * Builds the PDF page header: logo (or a text fallback) and the form title.
       * @param {string} logo Logo data URL, or ''.
       * @returns {Object} pdfmake node.
       */
      #buildFormHeader (logo) {
        return {
          columns: [
            logo ? { width: 100, image: logo } : { width: 'auto', text: 'BC Hydro', bold: true, color: '#046a38', fontSize: PDF_FONT_SIZES.xl },
            {
              width: '*',
              text: 'Distribution Engineering\nCheck & Review Form',
              style: 'header',
              alignment: 'right',
            },
          ],
          margin: [PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[0], PDF_SPACE_SIZES[8]],
        };
      }

      /**
       * Builds the Work Information table. Rows whose value is null (disabled fields) are left out.
       * @param {Object} info Work info data.
       * @returns {Object} pdfmake node.
       */
      #buildWorkInfoSection (info) {
        return {
          stack: [
            { text: 'Work Information', style: 'sectionTitle' },
            {
              layout: this.#lightHorizontalLines(),
              table: {
                widths: ['30%', '70%'],
                body: [
                  ['Work Title', info.title || ''],
                  ['Revision', info.revision || ''],
                  ['Your Role', info.role || ''],
                  ['Risk Level', info.riskLevel || ''],
                  ['Deliverable / Milestone', info.deliverable || ''],
                  ['Minimum Check Level', info.minCheckLevel || ''],
                  [info.role === 'Engineer-in-Training' ? 'Engineer-in-Training' : 'Engineer', info.engineer || ''],
                  ['Direct Supervisor', info.directSupervisor],
                  ['Checker', info.checker],
                ]
                  .filter(row => row[1] !== null)
                  .map(row => [
                    { text: row[0], style: 'label' },
                    { text: row[1], style: 'value' },
                  ]),
              },
            },
          ],
        };
      }

      /**
       * Builds a PDF section title and its checklist table as an unbreakable stack.
       * @param {{prefix: string, sectionTitle: string, checklist: Array<{question: string, answer: string}>}} data Section data.
       * @returns {Object} pdfmake node.
       */
      #buildListTable (data) {
        return {
          stack: [
            { id: 'section-title:' + data.prefix, text: data.sectionTitle, style: 'sectionTitle' },
            this.#buildChecklistBlock(data.checklist, data.prefix),
          ],
          unbreakable: true,
        };
      }
      /**
       * Builds Section 1 (Self-Check), with Section 2 nested before the signature when it applies.
       * @param {Object} data Self-check data.
       * @param {Object|null} [directSupervision] Direct supervision data, or null.
       * @returns {Object} pdfmake node.
       */
      #buildSelfCheckSection (data, directSupervision = null) {
        return {
          stack: [
            { id: 'section-title:sc', text: '1. Self-Check', style: 'sectionTitle' },
            this.#buildChecklistBlock(data.checklist, 'sc'),
            ...(directSupervision ? [this.#buildDirectSupervisionSection(directSupervision)] : []),
            this.#buildSignatureBlock(data.name, data.date, data.signature, 'Professional of Record', 'sc'),
          ],
          unbreakable: true,
        };
      }

      /**
       * Builds Section 2 (Direct Supervision).
       * @param {Object} data Direct supervision data.
       * @returns {Object} pdfmake node.
       */
      #buildDirectSupervisionSection (data) {
        return {
          stack: [
            { id: 'section-title:ds', text: '2. Direct Supervision', style: 'sectionTitle' },
            this.#buildChecklistBlock(data.checklist, 'ds'),
          ],
        };
      }

      /**
       * Builds Section 3 (Check).
       * @param {Object} data Check data.
       * @returns {Object} pdfmake node.
       */
      #buildCheckSection (data) {
        return {
          stack: [

            this.#buildListTable(data),
            this.#buildCommentsBlock(data.comments, data.response),
            this.#buildSignatureBlock(data.name, data.date, data.signature, 'Checker', 'ch'),
          ],
        };
      }

      /**
       * Builds Section 4 (Peer Review).
       * @param {Object} data Peer review data.
       * @returns {Object} pdfmake node.
       */
      #buildPeerReviewSection (data) {
        return {
          stack: [
            this.#buildListTable(data),
            this.#buildCommentsBlock(data.comments, data.response),
            this.#buildSignatureBlock(data.name, data.date, data.signature, 'Peer Reviewer', 'pr'),
          ],
        };
      }

      /**
       * Builds Section 5 (Independent Structural Review).
       * @param {Object} data Independent review data.
       * @returns {Object} pdfmake node.
       */
      #buildIndependentReviewSection (data) {
        return {
          stack: [
            this.#buildListTable(data),
            this.#buildCommentsBlock(data.comments, data.response),
            this.#buildSignatureBlock(data.name, data.date, data.signature, 'Independent Reviewer', 'ir'),
          ],
        };
      }

      /**
       * Builds Section 6 (assigned Tier 1 Reviewer and Team Lead signature).
       * @param {Object} data Tier 1 reviewer data.
       * @returns {Object} pdfmake node.
       */
      #buildTier1Section (data) {
        return {
          stack: [
            { text: '6. Team Lead: Tier 1 Reviewer Appointment & Signature', style: 'sectionTitle' },
            this.#signatureTable(
              [
                { text: 'Assigned Type 1 Reviewer', style: 'label' },
                { text: 'Date', style: 'label' },
                { text: 'DE Team Lead Signature', style: 'label' },
              ],
              [
                { text: data.assignedReviewer || 'N/A', style: 'value' },
                { text: data.date || 'N/A', style: 'value' },
                data.tlSignature
                  ? this.#signatureImage(data.tlSignature, 'fT1')
                  : {
                    text: 'Not signed',
                    style: 'value',
                    italics: true,
                  },
              ],
              'fT1'
            ),
          ],
          unbreakable: true,
        };
      }

      // ---------- Save snapshot ----------

      /**
       * Builds the snapshot markup and its form state from the current controls.
       * @returns {{clone: Element, formState: Object}} Snapshot markup and state.
       */
      #buildSnapshot () {
        this.#comments.syncAllHidden();
        const clone = document.documentElement.cloneNode(true);
        const formState = {};

        const closingReference = clone.querySelector('#card-re.is-closing');
        if (closingReference) {
          closingReference.classList.remove('is-closing');
          closingReference.removeAttribute('inert');
          closingReference.removeAttribute('aria-hidden');
          this.setSectionOpen(closingReference.querySelector('#sec-re-head'), closingReference.querySelector('#sec-re-body'), false);
        }

        /** Finds the clone's copy of a live control: by id first, then by radio / checkbox name and value. */
        const findCloneControl = live => {
          if (live.id) {
            try {
              const byId = clone.querySelector(`#${CSS.escape(live.id)}`);
              if (byId) return byId;
            } catch {
              console.error('Error finding element by id'); /* fall through to name lookup */
            }
          }
          const type = (live.getAttribute('type') || '').toLowerCase();
          const name = live.getAttribute('name');
          if (name && (type === 'radio' || type === 'checkbox')) {
            try {
              return clone.querySelector(`input[type="${type}"][name="${CSS.escape(name)}"][value="${CSS.escape(live.value)}"]`);
            } catch {
              console.error('Error finding element by name and value'); /* no match */
            }
          }
          return null;
        };

        for (const live of document.querySelectorAll('input, textarea, select')) {
          const el = findCloneControl(live);
          if (!el) continue;
          const key = live.id || live.name;
          if (!key) continue;

          if (el.tagName === 'TEXTAREA') {
            el.textContent = live.value;
            formState[key] = live.value;
            continue;
          }
          if (el.tagName === 'SELECT') {
            Array.from(el.options).forEach(o => o.removeAttribute('selected'));
            if (live.selectedIndex >= 0) el.options[live.selectedIndex]?.setAttribute('selected', '');
            formState[key] = { value: live.value, selectedIndex: live.selectedIndex };
            continue;
          }
          const type = el.getAttribute('type')?.toLowerCase();
          if (type === 'radio' || type === 'checkbox') {
            if (live.checked) el.setAttribute('checked', '');
            else el.removeAttribute('checked');
            formState[key] = live.checked;
            continue;
          }
          el.setAttribute('value', live.value);
          formState[key] = live.value;
        }

        const progressVal = this.elements.progressBar.value;
        clone.querySelector('#progressBar')?.setAttribute('value', progressVal);
        formState.progressBar = progressVal;

        for (const [fieldId] of CONFIG.COMMENT_FIELDS) {
          const editor = commentSurface(fieldId, clone);
          if (editor && getById(fieldId)?.value) editor.replaceChildren();
        }
        clone.querySelectorAll('script[data-snapshot-form-state]').forEach(script => script.remove());

        // Metadata block (checked state also lives in the cloned attributes above).
        // "<" is escaped as \u003c so the JSON can never close its own <script> tag.
        const metaScript = document.createElement('script');
        metaScript.type = 'application/json';
        metaScript.dataset.snapshotFormState = '';
        metaScript.textContent = JSON.stringify(formState).replace(/</g, '\\u003c');
        clone.appendChild(metaScript);
        return { clone, formState };
      }

      /**
       * Returns the current snapshot form state without downloading a file.
       * Comment editors are synchronized before their values are collected.
       * @returns {Object} Snapshot form state.
       */
      getSnapshotState () {
        return this.#buildSnapshot().formState;
      }

      /**
       * Saves a standalone HTML snapshot with the current controls and JSON state.
       * An in-progress reference-card exit is saved in its closed state.
       * @returns {void}
       */
      saveSnapshot () {
        const { clone } = this.#buildSnapshot();
        const blob = new Blob([`<!DOCTYPE html>\n${clone.outerHTML}`], { type: 'text/html;charset=utf-8' });
        const safe = safeFileBase(this.elements.workTitle.value, { underscores: true });
        const ts = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, never contains "/"
        let filename = `${safe}_Check_Form_${ts}.html`;
        if (window.location.protocol === 'file:') {
          const chosen = prompt('Save snapshot as:', filename);
          if (!chosen) return;
          filename = chosen.endsWith('.html') ? chosen : `${chosen}.html`;
        }
        downloadBlob(blob, filename);
        this.showToast('Snapshot saved', 'success');
        window.gtag?.('event', 'save_snapshot');
      }

      // ---------- Cleanup ----------

      /**
       * Removes the delegated listeners and pending progress timer, and cleans up comment editors.
       * @returns {void}
       */
      destroy () {
        this.#comments.destroy();
        document.removeEventListener('click', this.#boundClick);
        document.removeEventListener('change', this.#boundChange);
        document.removeEventListener('input', this.#boundInput);
        document.removeEventListener('keydown', this.#boundKeydown);
        document.removeEventListener('focusin', this.#boundFocusin);
        document.removeEventListener('pointerdown', this.#boundPointerdown);
        getById('check_form')?.removeEventListener('submit', this.#boundSubmit);
        if (this.#progressTimer) {
          clearTimeout(this.#progressTimer);
          this.#progressTimer = null;
        }
      }
    }

    // ============================================================
    // 9. Reader mode (Edge Immersive Reader / Chrome Reading mode)
    // Reader views strip form controls, so mirror the form as text.
    // ============================================================

    /**
     * Renders a hidden plain-text copy of the form (#readerSummary) for reader modes.
     * The summary is refreshed on pageshow and visibilitychange, or by calling render directly.
     */
    const readerSummary = (() => {
      const clean = s => (s || '').replace(/\s+/g, ' ').trim();
      const labelOf = el => {
        const lbl = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        return clean(lbl?.textContent);
      };
      const valueOf = el => {
        if (el.tagName === 'SELECT') {
          return el.selectedOptions[0]?.disabled || !el.value ? '' : clean(el.selectedOptions[0]?.textContent);
        }
        return clean(el.value);
      };
      const el = (tag, text) => {
        const node = document.createElement(tag);
        node.textContent = text;
        return node;
      };

      function cellText (cell) {
        const title = clean(cell.querySelector('.field-label')?.textContent);
        const checked = [...cell.querySelectorAll('input[type=radio]:checked')].map(r => labelOf(r) || r.value);
        const pressed = [...cell.querySelectorAll('[aria-pressed="true"]')].map(b => clean(b.textContent));
        const fields = [...cell.querySelectorAll('input:not([type=radio]):not([type=hidden]), select, textarea')]
          .map(valueOf)
          .filter(Boolean);
        const value = [...checked, ...pressed, ...fields].join(', ');
        return `${title}: ${value || 'Not provided'}`;
      }

      function rowText (row) {
        const num = clean(row.querySelector('.check-num')?.textContent);
        const text = clean(row.querySelector('.check-text')?.textContent);
        const r = row.querySelector('input[type=radio]:checked');
        const answer = r ? answerLabel(r.value, r.value) : 'Not answered';
        const notice = clean(row.querySelector('.row-notice-stack:not(.hidden)')?.textContent);
        return `${num} ${text} — ${answer}${notice ? ` (${notice})` : ''}`;
      }

      function render () {
        const host = getById('readerSummary');
        if (!host) return;
        const frag = document.createDocumentFragment();
        frag.append(el('h1', 'Distribution Engineering Check & Review Form'));
        const pct = getById('progressPct')?.textContent;
        if (pct != null) frag.append(el('p', `Completion: ${pct}%`));

        document.querySelectorAll('#check_form .card:not(.hidden)').forEach(card => {
          const title = clean(card.querySelector('.sec-title')?.textContent);
          const badge = clean(card.querySelector('.sec-badge')?.textContent);
          frag.append(el('h2', badge ? `${title} (${badge})` : title));
          const own = n => n.closest('.card') === card;
          const handled = new Set();
          card.querySelectorAll('.meta-cell, .check-row').forEach(n => {
            if (!own(n)) return;
            n.querySelectorAll('input, select, textarea').forEach(i => handled.add(i));
            frag.append(el('p', n.classList.contains('check-row') ? rowText(n) : cellText(n)));
          });
          card.querySelectorAll('input:not([type=radio]):not([type=hidden]), select, textarea').forEach(f => {
            if (handled.has(f) || !own(f)) return;
            const label = labelOf(f) || f.getAttribute('aria-label') || f.name || f.id;
            if (label) frag.append(el('p', `${clean(label)}: ${valueOf(f) || 'Not provided'}`));
          });
        });
        host.replaceChildren(frag);
      }

      

      function init () {
        render();
        window.addEventListener('pageshow', render);
        document.addEventListener('visibilitychange', render);
      }
      return { init, render };
    })();

    // ============================================================
    // 10. Boot
    // ============================================================

    /**
     * Starts the app: builds the form markup if the page does not already contain it
     * (a saved snapshot does), creates CheckForm, then starts the reader summary.
     * @returns {void}
     */
    function boot () {
      if (!getById('check_form')) new HtmlBuilder().mount();
      for (const [fieldId] of CONFIG.COMMENT_FIELDS) {
        const hidden = getById(fieldId);
        const editor = commentSurface(fieldId);
        if (hidden?.value && editor && !editor.hasChildNodes()) {
          editor.innerHTML = sanitizeHtml(hidden.value);
        }
      }
      window.__checkFormInstance = new CheckForm();
      // Reader summary runs after CheckForm has built the question rows
      setTimeout(() => readerSummary.init(), 0);
    }

    if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
    else boot();

    // Console examples: CheckFormAPI.getState(), CheckFormAPI.getSnapshotState(), CheckFormAPI.collectPdfData()
    window.CheckForm = CheckForm;
    window.CheckFormAPI = Object.freeze({
      get instance () {
        if (!window.__checkFormInstance) throw new Error('CheckForm has not initialized yet.');
        return window.__checkFormInstance;
      },
      getState: () => Object.fromEntries(
        Object.entries(window.CheckFormAPI.instance.formState).map(([section, answers]) => [section, { ...answers }])
      ),
      getSnapshotState: () => window.CheckFormAPI.instance.getSnapshotState(),
      collectPdfData: () => window.CheckFormAPI.instance.collectPdfData(),
      getReadinessState: () => window.CheckFormAPI.instance.getReadinessState(),
      allRequiredFieldsValid: () => window.CheckFormAPI.instance.allRequiredFieldsValid(),
      computeVisibilityState: () => window.CheckFormAPI.instance.computeVisibilityState(),
      getRadioValue: name => window.CheckFormAPI.instance.getRadioValue(name),
      getActiveRiskLevel: () => window.CheckFormAPI.instance.getActiveRiskLevel(),
      evaluateRiskNotices: input => CheckForm.evaluateRiskNotices(input),
      setRiskLevel: level => window.CheckFormAPI.instance.setRiskLevel(level),
      updateProgress: () => window.CheckFormAPI.instance.updateProgress(),
      answerLabel,
      sanitizeHtml,
      CONFIG,
    });

  