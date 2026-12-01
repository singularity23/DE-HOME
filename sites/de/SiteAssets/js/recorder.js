javascript: (function () {
  /**
   * Vanilla JavaScript User Action Recorder
   *
   * Captures:
   * - Event type
   * - Timestamp
   * - Element tag, id and class
   * - CSS selector
   * - Semantic field name
   * - Form field value
   * - Action name
   * - Visible button/link text
   *
   * Sensitive fields such as passwords are excluded by default.
   *
   * Usage:
   *   const recorder = createUserActionRecorder();
   *
   *   console.log(recorder.getRecords());
   *   recorder.clear();
   *   recorder.stop();
   */
  function createUserActionRecorder(options = {}) {
    const {
      captureValues = true,

      excludeSelectors = ['input[type="password"]', 'input[type="hidden"]', '[data-no-record]'],

      events = ['click', 'dblclick', 'change', 'input', 'submit', 'focus', 'blur', 'keydown'],

      debug = false,
    } = options;

    const records = [];
    const registeredEvents = [];

    // =========================================================
    // Utilities
    // =========================================================

    function normalizeText(value) {
      return value?.replace(/\s+/g, ' ').trim() || null;
    }

    function cssEscape(value) {
      if (window.CSS?.escape) {
        return CSS.escape(value);
      }

      return String(value).replace(/([^\w-])/g, '\\$1');
    }

    function escapeAttributeValue(value) {
      return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    }

    function isExcluded(element) {
      if (!(element instanceof Element)) {
        return false;
      }

      return excludeSelectors.some((selector) => {
        try {
          return Boolean(element.closest(selector));
        } catch {
          return false;
        }
      });
    }

    function isFormField(element) {
      if (!(element instanceof Element)) {
        return false;
      }

      return element.matches('input, textarea, select') || element.isContentEditable;
    }

    // =========================================================
    // CSS selector generation
    // =========================================================

    function isUniqueSelector(selector) {
      try {
        return document.querySelectorAll(selector).length === 1;
      } catch {
        return false;
      }
    }

    function getCssSelector(element) {
      if (!(element instanceof Element)) {
        return null;
      }

      const tag = element.tagName.toLowerCase();

      // ---------------------------------------------------------
      // 1. ID
      // ---------------------------------------------------------

      if (element.id) {
        const selector = `#${cssEscape(element.id)}`;

        if (isUniqueSelector(selector)) {
          return selector;
        }
      }

      // ---------------------------------------------------------
      // 2. Stable data attributes
      // ---------------------------------------------------------

      const preferredAttributes = ['data-testid', 'data-test', 'data-qa', 'data-cy'];

      for (const attr of preferredAttributes) {
        const value = element.getAttribute(attr);

        if (!value) {
          continue;
        }

        const selector = `${tag}[${attr}="${escapeAttributeValue(value)}"]`;

        if (isUniqueSelector(selector)) {
          return selector;
        }
      }

      // ---------------------------------------------------------
      // 3. Name
      // ---------------------------------------------------------

      const name = element.getAttribute('name');

      if (name) {
        const selector = `${tag}[name="${escapeAttributeValue(name)}"]`;

        if (isUniqueSelector(selector)) {
          return selector;
        }
      }

      // ---------------------------------------------------------
      // 4. Build DOM path
      // ---------------------------------------------------------

      const path = [];
      let current = element;

      while (current && current instanceof Element && current !== document.documentElement) {
        let selector = current.tagName.toLowerCase();

        // Stop when we reach a unique ID.
        if (current.id) {
          const idSelector = `#${cssEscape(current.id)}`;

          if (isUniqueSelector(idSelector)) {
            path.unshift(idSelector);
            break;
          }
        }

        // Add useful classes.
        const classes = Array.from(current.classList).filter(Boolean).map(cssEscape);

        if (classes.length) {
          selector += `.${classes.join('.')}`;
        }

        const parent = current.parentElement;

        if (parent) {
          const sameTagSiblings = Array.from(parent.children).filter((sibling) => sibling.tagName === current.tagName);

          if (sameTagSiblings.length > 1) {
            const index = sameTagSiblings.indexOf(current) + 1;

            selector += `:nth-of-type(${index})`;
          }
        }

        path.unshift(selector);

        const fullSelector = path.join(' > ');

        if (isUniqueSelector(fullSelector)) {
          return fullSelector;
        }

        current = parent;
      }

      return path.join(' > ') || tag;
    }

    // =========================================================
    // Semantic form field name
    // =========================================================

    function getSemanticName(element) {
      if (!(element instanceof Element)) {
        return null;
      }

      // ---------------------------------------------------------
      // 1. <label for="field-id">
      // ---------------------------------------------------------

      if (element.id) {
        const labels = Array.from(document.querySelectorAll('label'));

        const label = labels.find((item) => item.htmlFor === element.id);

        const text = normalizeText(label?.innerText);

        if (text) {
          return text;
        }
      }

      // ---------------------------------------------------------
      // 2. Field nested inside <label>
      // ---------------------------------------------------------

      const parentLabel = element.closest('label');

      if (parentLabel) {
        const text = normalizeText(parentLabel.innerText);

        if (text) {
          return text;
        }
      }

      // ---------------------------------------------------------
      // 3. aria-label
      // ---------------------------------------------------------

      const ariaLabel = normalizeText(element.getAttribute('aria-label'));

      if (ariaLabel) {
        return ariaLabel;
      }

      // ---------------------------------------------------------
      // 4. aria-labelledby
      // ---------------------------------------------------------

      const labelledBy = element.getAttribute('aria-labelledby');

      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.innerText)
          .filter(Boolean)
          .join(' ');

        const normalized = normalizeText(text);

        if (normalized) {
          return normalized;
        }
      }

      // ---------------------------------------------------------
      // 5. name
      // ---------------------------------------------------------

      const name = normalizeText(element.getAttribute('name'));

      if (name) {
        return name;
      }

      // ---------------------------------------------------------
      // 6. placeholder
      // ---------------------------------------------------------

      const placeholder = normalizeText(element.getAttribute('placeholder'));

      if (placeholder) {
        return placeholder;
      }

      // ---------------------------------------------------------
      // 7. ID
      // ---------------------------------------------------------

      return element.id || null;
    }

    // =========================================================
    // Form field values
    // =========================================================

    function getFieldValue(element) {
      if (!captureValues) {
        return undefined;
      }

      // Never record passwords.
      if (element instanceof HTMLInputElement && element.type === 'password') {
        return '[REDACTED]';
      }

      // Checkbox
      if (element instanceof HTMLInputElement && element.type === 'checkbox') {
        return {
          value: element.value,
          checked: element.checked,
        };
      }

      // Radio
      if (element instanceof HTMLInputElement && element.type === 'radio') {
        return {
          value: element.value,
          checked: element.checked,
        };
      }

      // Select
      if (element instanceof HTMLSelectElement) {
        if (element.multiple) {
          return Array.from(element.selectedOptions).map((option) => option.value);
        }

        return element.value;
      }

      // Input / textarea
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        return element.value;
      }

      // contenteditable
      if (element.isContentEditable) {
        return normalizeText(element.innerText);
      }

      return undefined;
    }

    // =========================================================
    // Actionable element
    // =========================================================

    function getActionElement(target) {
      if (!(target instanceof Element)) {
        return null;
      }

      /*
       * Important:
       *
       * The actual event target may be:
       *
       * <button>
       *   <svg>...</svg>
       *   <span>Save</span>
       * </button>
       *
       * We want the button, not the inner span/svg.
       */

      return (
        target.closest(`
      button,
      a,
      input[type="button"],
      input[type="submit"],
      input[type="reset"],
      [role="button"],
      [role="link"],
      [onclick]
    `) || target
      );
    }

    // =========================================================
    // Visible action text
    // =========================================================

    function getVisibleText(element) {
      if (!(element instanceof Element)) {
        return null;
      }

      // ---------------------------------------------------------
      // Input buttons
      // ---------------------------------------------------------

      if (element instanceof HTMLInputElement && ['button', 'submit', 'reset'].includes(element.type)) {
        return normalizeText(element.value);
      }

      /*
       * Clone the element so decorative content can be removed
       * without changing the live DOM.
       */

      const clone = element.cloneNode(true);

      if (!(clone instanceof Element)) {
        return null;
      }

      clone.querySelectorAll(['[aria-hidden="true"]', 'script', 'style', 'template'].join(',')).forEach((child) => child.remove());

      return normalizeText(clone.textContent);
    }

    // =========================================================
    // Action name
    // =========================================================

    function getActionName(element) {
      if (!(element instanceof Element)) {
        return null;
      }

      // ---------------------------------------------------------
      // 1. aria-label
      // ---------------------------------------------------------

      const ariaLabel = normalizeText(element.getAttribute('aria-label'));

      if (ariaLabel) {
        return ariaLabel;
      }

      // ---------------------------------------------------------
      // 2. aria-labelledby
      // ---------------------------------------------------------

      const labelledBy = element.getAttribute('aria-labelledby');

      if (labelledBy) {
        const text = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.innerText)
          .filter(Boolean)
          .join(' ');

        const normalized = normalizeText(text);

        if (normalized) {
          return normalized;
        }
      }

      // ---------------------------------------------------------
      // 3. Visible text
      // ---------------------------------------------------------

      const visibleText = getVisibleText(element);

      if (visibleText) {
        return visibleText;
      }

      // ---------------------------------------------------------
      // 4. title
      // ---------------------------------------------------------

      const title = normalizeText(element.getAttribute('title'));

      if (title) {
        return title;
      }

      // ---------------------------------------------------------
      // 5. name
      // ---------------------------------------------------------

      const name = normalizeText(element.getAttribute('name'));

      if (name) {
        return name;
      }

      // ---------------------------------------------------------
      // 6. ID fallback
      // ---------------------------------------------------------

      return element.id || null;
    }

    // =========================================================
    // Element information
    // =========================================================

    function getElementInfo(element) {
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || null,

        class: typeof element.className === 'string' ? element.className || null : null,

        selector: getCssSelector(element),
      };
    }

    // =========================================================
    // Event recorder
    // =========================================================

    function record(event) {
      const originalTarget = event.target;

      if (!(originalTarget instanceof Element)) {
        return;
      }

      if (isExcluded(originalTarget)) {
        return;
      }

      const field = isFormField(originalTarget);

      /*
       * For fields:
       *     Record the actual form field.
       *
       * For actions:
       *     Find the nearest actionable ancestor.
       */
      const target = field ? originalTarget : getActionElement(originalTarget);

      if (!target || isExcluded(target)) {
        return;
      }

      const entry = {
        timestamp: new Date().toISOString(),

        event: event.type,

        type: field ? 'field' : 'action',

        ...getElementInfo(target),
      };

      // ---------------------------------------------------------
      // Form field information
      // ---------------------------------------------------------

      if (field) {
        entry.semanticName = getSemanticName(target);

        entry.value = getFieldValue(target);

        entry.actionName = null;
        entry.visibleText = null;
      }

      // ---------------------------------------------------------
      // Action information
      // ---------------------------------------------------------
      else {
        entry.semanticName = null;

        entry.actionName = getActionName(target);

        entry.visibleText = getVisibleText(target);
      }

      // ---------------------------------------------------------
      // Keyboard information
      // ---------------------------------------------------------

      if (event instanceof KeyboardEvent) {
        entry.key = event.key;
        entry.code = event.code;
      }

      records.push(entry);

      if (debug) {
        console.log('[UserActionRecorder]', entry);
      }
    }

    // =========================================================
    // Register listeners
    // =========================================================

    function addListener(eventName) {
      document.addEventListener(eventName, record, true);

      registeredEvents.push(eventName);
    }

    events.forEach(addListener);

    // =========================================================
    // Public API
    // =========================================================

    return {
      /**
       * Return a copy of all records.
       */
      getRecords() {
        return [...records];
      },

      /**
       * Return records as formatted JSON.
       */
      toJSON() {
        return JSON.stringify(records, null, 2);
      },

      /**
       * Clear all recorded events.
       */
      clear() {
        records.length = 0;
      },

      /**
       * Stop recording.
       */
      stop() {
        registeredEvents.forEach((eventName) => {
          document.removeEventListener(eventName, record, true);
        });

        registeredEvents.length = 0;
      },
    };
  }

  function init() {
    const recorder = createUserActionRecorder();
    console.log(recorder.getRecords());
  }
})();
