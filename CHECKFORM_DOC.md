# CheckForm Documentation

**Source:** [`sites/de/SiteAssets/html/DE_Check_Review_Form.html`](sites/de/SiteAssets/html/DE_Check_Review_Form.html) (form revision `1.0`, see `REVISION`)

**CheckForm** is the BC Hydro Distribution Engineering (DE) **Check & Review Form**. It records the EGBC-compliant check and review of a piece of DE work and produces a signed PDF record.

This document has two parts:

| Part                                                             | For                                              | Read this if you want to…                                           |
| ---------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------- |
| **[Part A – User Guide](#part-a--user-guide)**                   | Engineers, EITs, checkers, reviewers, Team Leads | Fill in, save, and complete a Check & Review Form                   |
| **[Part B – Developer Reference](#part-b--developer-reference)** | People maintaining the page's code               | Understand the architecture, API, rules in code, and known pitfalls |

---

# Part A – User Guide

## A1. What the form does

- Guides you through the **required review path** for your work: Self-Check → Check → Peer Review → Independent Structural Review → Team Lead sign-off.
- Works out **which sections you need** from your risk level, your role, and your answers. You only see what applies.
- Supports both **Professional Engineers** and **Engineers-in-Training (EIT)**, who need Direct Supervision.
- Lets you **save your progress** to a file and pick it up later.
- Produces a **PDF record** (PDF/A-3b) with your signatures embedded, or with empty digital-signature fields for anyone who has not signed yet.

## A2. Quick start (6 steps)

1. **Open the form** — `DE_Check_Review_Form.html` on HydroShare, or a saved copy from your computer.
2. **Fill in Work Information** (top card):
   - Work title and revision
   - **Your Role** — *Engineer* or *Engineer-in-Training*
   - **Risk Level** — *Low*, *Medium*, or *High*
   - **Deliverable** — Memo, Standard Form, Settings Sheet, Preliminary Design, Detailed Design, Final Design, In Construction, or Report

   *Minimum Check / Review Level* fills itself in from the risk level — you cannot change it.
   Not sure which role or risk level applies? Click the **?** next to *Your Role* or *Risk Level* to open the reference card.
3. **Section 1 – Self-Check** — answer all 11 questions, fix any **red** notices (see [A4](#a4-red-and-yellow-notices-under-questions-18111)), then sign as Professional of Record.
4. **Complete every other section that appears** (see [A3](#a3-which-sections-you-need-to-complete)).
5. **Save Progress** at any time to download a copy you can reopen later (see [A7](#a7-saving-and-coming-back-later)).
6. When the progress bar reaches **100 %** and there are no red notices, click **Complete (PDF)** (see [A8](#a8-completing-the-form-pdf)).

## A3. Which sections you need to complete

Sections appear automatically. You do not choose them.

| Section                                                   | Appears when…                                        | Who completes it                         |
| --------------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------- |
| **Work Information**                                      | Always                                               | Engineer / EIT                           |
| **1. Self-Check** (11 questions)                          | Always                                               | Professional of Record (POR)             |
| **2. Direct Supervision** (5 statements)                  | Your role is EIT, **or** you answer 1.11 = No        | POR / Direct Supervisor                  |
| **3. Check** (10 questions)                               | Risk is **Medium** or **High**                       | Checker, with POR responses              |
| **4. Peer Review** (9 questions)                          | Any risk level is set — **optional** unless required | Team Lead / Peer Reviewer                |
| **5. Independent Structural Review** (7 items)            | 1.9 = Yes **and** risk is not Low                    | Independent reviewer, with POR responses |
| **6. Team Lead: Tier 1 Reviewer Appointment & Signature** | Risk is **High**                                     | Team Lead                                |

**About Peer Review (Section 4):**
- It is shown but collapsed and **optional** — it does not hold up completion unless you open it.
- If you **expand it**, its fields count and must be completed.
- If **any answer in Section 3 – Check is "No"**, Peer Review becomes **required** and opens automatically. A notice tells you your Team Lead must complete it.

**Minimum Check / Review Level by risk:**

| Risk   | Minimum Check / Review Level       |
| ------ | ---------------------------------- |
| Low    | Self-Check                         |
| Medium | Check                              |
| High   | Type 1 Independent Review Required |

## A4. Red and yellow notices under questions 1.8–1.11

Questions 1.8–1.11 are **Yes / No only** and are checked against your risk level and role.

- **Red (error)** — must be fixed. The PDF cannot be created while any red notice shows.
- **Yellow (warning)** — tells you what else you must complete. Does not block the PDF.

**Expected answers by risk level:**

| Question                       | Low | Medium | High |
| ------------------------------ | --- | ------ | ---- |
| 1.8 — Is this Low-Risk work?   | Yes | No     | No   |
| 1.10 — Is this High-Risk work? | No  | No     | Yes  |

**All notices:**

| Question | When                      | Notice                                                                              |
| -------- | ------------------------- | ----------------------------------------------------------------------------------- |
| 1.8      | Answer doesn't match risk | 🔴 Correction required — not consistent with the Risk Level                          |
| 1.9      | Yes                       | 🟡 POR must complete Section 3 – Check and Section 5 – Independent Structural Review |
| 1.9      | Yes, and risk is Low      | 🔴 Non-standard structural design cannot be Low risk                                 |
| 1.10     | Answer doesn't match risk | 🔴 Correction required — not consistent with the Risk Level                          |
| 1.10     | Yes                       | 🟡 Complete the *High Risk Work Independent Review Record* (link provided)           |
| 1.11     | Yes, and you are an EIT   | 🔴 An EIT requires direct supervision — answer "No"                                  |
| 1.11     | No                        | 🟡 POR / Direct Supervisor must complete Section 2 – Direct Supervision              |

> **Tip:** When you choose *Engineer-in-Training*, 1.11 is set to **No** for you and Section 2 appears.

## A5. Names that fill in automatically

To save retyping, some name fields mirror each other as you type:

| Situation                                   | These fields stay the same                     |
| ------------------------------------------- | ---------------------------------------------- |
| No Direct Supervision needed                | Work Info *Engineer* ↔ Section 1 name          |
| Direct Supervision needed (EIT / 1.11 = No) | Work Info *Direct Supervisor* ↔ Section 1 name |
| Always                                      | Work Info *Checker* ↔ Section 3 name           |

The *Direct Supervisor* field is only enabled when Section 2 applies; the *Checker* field only when Section 3 applies.

## A6. Signatures and comments

### Signing

Each signature block has two tabs:
- **Upload** (default) — choose or drag in an image: PNG, JPEG, GIF, or WEBP, up to **5 MB**.
- **Draw** — click **Open signature pad** and sign with mouse, pen, or finger. Double-click the pad to clear it; press **Esc** to close without saving.

**Review signatures are locked at first.** In Sections 3, 4, and 5, the signature stays locked (and the question text shows red) until **"Are all comments and corrections addressed?"** is answered **Yes** or **N/A**.

**Section 5 (Independent Structural Review)** has no on-screen signature — the reviewer **signs and seals the PDF** afterwards.

**Leaving a signature blank is fine** if someone will sign digitally later: the PDF gets an empty, clickable digital-signature box in that spot. (The Team Lead block in Section 6 shows "Not signed" instead.)

### Comments and responses

Sections 3, 4, and 5 each have a **reviewer comments** box and a **POR response** box.
- Basic formatting: bold, italic, underline, numbered list, link.
- **Paste screenshots** straight in with **Ctrl+V**. The boxes grow to fit. Large screenshots are shrunk to at most 1400 px and saved as JPEG, so saved files stay small.
- Screenshots must be pasted (embedded) — a linked web image will stop the PDF from being created.
- If the rich editor cannot load (e.g. network blocked), you get a plain box with a warning; pasting screenshots still works.

## A7. Saving and coming back later

- Click **Save Progress** to download an `.html` copy named `<Work_Title>_Check_Form_<YYYY-MM-DD>.html`. Everything you entered — answers, names, signatures, comments — is inside.
- To continue, **open that file** in your browser and carry on.
- If you are already working from a saved file, you are asked for a filename first.
- A saved copy keeps the **form version it was saved with**. To get the latest form, start a new one from HydroShare.

**Clearing:**
- Each section has a **Clear** button that empties just that section (clearing Section 1 also clears Section 2, which sits inside it).
- **Reset Form** clears everything after you confirm.

## A8. Completing the form (PDF)

Use the **progress bar** and the **"answered / total"** badge on each section to see what's left. A section number turns into a ✓ when all its questions are answered. Fields with a **red underline** are required.

**Complete (PDF)** works only when all four are true:

1. ✅ Progress is **100 %**
2. ✅ All required (red-underlined) fields are filled
3. ✅ In every active review section, *"Are all comments and corrections addressed?"* is **Yes** or **N/A**
4. ✅ No **red** notices on questions 1.8–1.11

If something is missing, a message appears and the labels of empty required fields turn red for a few seconds.

When ready, the PDF downloads as `<Work Title>_Check_Form_<YYYY-MM-DD>.pdf`. It contains only the sections that apply to your work.

## A9. Troubleshooting

| Problem                                          | What to do                                                                                          |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| **Complete (PDF)** does nothing / shows an error | Check the four conditions in [A8](#a8-completing-the-form-pdf); look for red labels and red notices |
| Can't sign in Section 3, 4, or 5                 | Answer *"Are all comments and corrections addressed?"* with Yes or N/A                              |
| Can't change *Minimum Check / Review Level*      | It's set from the Risk Level — change the risk level instead                                        |
| "…screenshot N is not an embedded image"         | Delete that image and paste the screenshot with Ctrl+V instead of linking it                        |
| Peer Review is showing but I don't need it       | Leave it collapsed — it isn't required unless a Check answer is "No"                                |
| Section 2 appeared unexpectedly                  | You're an EIT, or answered 1.11 = No                                                                |
| Signature upload rejected                        | Use PNG, JPEG, GIF, or WEBP under 5 MB                                                              |
| Missing BC Hydro logo in the PDF                 | The logo couldn't be fetched; a text header is used instead — the PDF is still valid                |

**Keyboard:** Enter or Space opens/closes a section header; Esc closes the signature pad.

## A10. Form workflow at a glance

```
Start
  ↓
[Work Information: title, revision, role, risk level, deliverable]
  │   risk → Minimum Check / Review Level (Low: Self-Check · Medium: Check · High: Type 1)
  ↓
[1. Self-Check: 11 questions + POR name/date/signature]
  │   1.8 / 1.10 must match the risk level (errors block the PDF)
  │   1.9 = Yes with Low risk → error
  │   EIT with 1.11 = Yes → error
  ↓
[EIT or 1.11 = No?] ── yes → [2. Direct Supervision: 5 statements; Direct Supervisor required]
  ↓
[Risk Medium or High?] ── yes → [3. Check: 10 questions, comments, "addressed?", checker signature]
  ↓
[Any risk set?] ── yes → [4. Peer Review offered (optional)]
  │                        └─ any "No" in Check → Peer Review required and opened
  ↓
[1.9 = Yes and risk ≠ Low?] ── yes → [5. Independent Structural Review: 7 items, comments,
  │                                    "addressed?", sign & seal in the PDF]
  ↓
[Risk High?] ── yes → [6. Team Lead: assigned Type 1 Reviewer + TL signature]
  ↓
[Save Progress → HTML snapshot]  (any time)
  ↓
[Complete (PDF)] requires:
  100 % progress · all required fields valid · ch/pr/ir "addressed" = Yes or N/A · no risk errors
  ├─ not ready → red labels + error toast
  └─ ready → PDF/A-3b download, unsigned blocks get digital-signature fields
  ↓
End
```

## A11. Reference links

The form links to:
- DE Doc Hub (SharePoint): *DE Check and Review Practice*, *DE Global Risk Assessment*, *Risk Assessment – Project Based Work*
- HydroShare: *High Risk Work Independent Review Record*

---

# Part B – Developer Reference

## B1. Technical overview

The page is a single, self-contained HTML file that builds its own markup, works out which sections apply from the risk level, role, and answers, validates the result, and exports a signed PDF.

**Key capabilities:**
- Work Information card plus six numbered sections (Self-Check, Direct Supervision, Check, Peer Review, Independent Structural Review, Team Lead Tier 1 appointment)
- Section visibility driven by risk level, role, question 1.9 / 1.11, and "No" answers in the Check
- Inline risk-consistency notices on questions 1.8–1.11 that block PDF export while they show errors
- Signatures by upload (default tab) or by drawing in a modal pen pad; Check / Peer / Independent signatures stay locked until "comments addressed" is Yes or N/A
- Six rich-text comment boxes (Quill, loaded lazily, with a contenteditable fallback) that accept pasted screenshots
- Progress bar and per-section "answered / total" badges
- PDF export with pdfmake + pdf-lib (PDF/A-3b, tagged, A4) that adds clickable signature fields for unsigned blocks
- HTML snapshot ("Download draft") with the current values written into its fields
- A console API (`window.CheckFormAPI`) for inspecting state and for tests

### Boot sequence

```javascript
// End of the <script type="module"> block
function boot () {
  if (!getById('check_form')) new HtmlBuilder().mount();   // a snapshot already has the markup
  // restore comment editor HTML from hidden inputs (snapshot case)
  window.__checkFormInstance = new CheckForm();             // builds rows, binds events, refreshes state
  setTimeout(() => readerSummary.init(), 0);
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
```

### Console access

```javascript
CheckFormAPI.getState();            // { sc: {1: 'yes', ...}, ds: {}, ch: {}, pr: {}, ir: {} }
CheckFormAPI.getReadinessState();   // { pct, complete, fieldsValid, signaturesUnlocked, riskConsistent, checkerDiffers, canSubmit, canExportPdf, ... }
CheckFormAPI.computeVisibilityState();
await CheckFormAPI.collectPdfData();
CheckFormAPI.setRiskLevel('high');
```

---

## B2. Architecture

The page is one HTML file: a large `<style>` block, a minimal `<body>` (an `#app` host and a footer), and one `<script type="module">` organised into numbered parts:

| #   | Part                   | Responsibility                                                                                                 |
| --- | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | Configuration          | `CONFIG` (question text, risk rules, comment fields, limits), `SECTION_DEFS`, CDN URLs, PDF geometry constants |
| 2   | DOM + asset helpers    | `getById`, `query`, `queryAll`, `loadAsset`, `loadCdnAsset`, `safeFileBase`, `downloadBlob`                    |
| 3   | Sanitization           | `sanitizeHtml` (DOMPurify, or an allowlist walker), `isSafeUrl`, `escapeHtml`                                  |
| 4   | `HtmlBuilder`          | Builds the whole form with DOM calls (no HTML strings)                                                         |
| 5   | `Toast`                | Global notice banner (`#globalNotice`)                                                                         |
| 6   | `SignatureManager`     | Upload / draw tabs, file validation, draw modal and pen model, previews, locking                               |
| 7   | `CommentEditorManager` | Lazy Quill, fallback editors, pasted images, editor sizing                                                     |
| 8   | `CheckForm`            | Orchestration: rows, events, visibility, notices, progress, validation, PDF export, snapshots                  |
| 9   | `readerSummary`        | Plain-text mirror of the form for browser reader modes                                                         |
| 10  | Boot                   | `boot()` and `window.CheckFormAPI`                                                                             |

`CheckForm` owns one `SignatureManager`, one `CommentEditorManager`, and one `Toast` (private fields `#sig`, `#comments`, `#toast`).

### Sections and element IDs

| Section                                               | Prefix | Card          | Header / body                       | Rows       | Questions | Notes                                                             |
| ----------------------------------------------------- | ------ | ------------- | ----------------------------------- | ---------- | --------- | ----------------------------------------------------------------- |
| Work Information                                      | `info` | `#card-info`  | `#sec-info-head` / `#sec-info-body` | —          | —         | Always shown                                                      |
| Reference                                             | `re`   | `#card-re`    | `#sec-re-head` / `#sec-re-body`     | —          | —         | Opened by the `?` help links next to *Your Role* and *Risk Level* |
| 1. Self-Check                                         | `sc`   | `#card-sc`    | `#sec1-head` / `#s1`                | `#sc-rows` | 11        | Always shown                                                      |
| 2. Direct Supervision                                 | `ds`   | `#card-ds`    | `#sec2-head` / `#s2`                | `#ds-rows` | 5         | Nested inside Section 1's body                                    |
| 3. Check                                              | `ch`   | `#card-ch`    | `#sec3-head` / `#s3`                | `#ch-rows` | 10        |                                                                   |
| 4. Peer Review                                        | `pr`   | `#card-pr`    | `#sec4-head` / `#s4`                | `#pr-rows` | 9         |                                                                   |
| 5. Independent Structural Review                      | `ir`   | `#card-ir`    | `#sec5-head` / `#s5`                | `#ir-rows` | 7         | Signature is a "sign & seal after PDF" placeholder                |
| 6. Team Lead: Tier 1 Reviewer Appointment & Signature | `fT1`  | `#card-final` | `#sec6-head` / `#s6`                | —          | —         | Assigned Type 1 Reviewer + TL signature                           |

Naming conventions used throughout:
- Question radios: name `<prefix><n>`, id `<prefix><n>_<yes|no|na>` (e.g. `sc8_yes`); question text id `<prefix><n>_text`; notice area `<prefix><n>_notice_stack`.
- "Comments addressed" radios: name `<prefix>_c` (`ch_c`, `pr_c`, `ir_c`).
- Signature blocks: `<prefix>-date`, `<prefix>-name`, `<prefix>SigContainer`, `<prefix>SigUpload`, hidden `<prefix>_sig_data`.
- Comment boxes: hidden input `<id>`, editor `<id>-editor`, gallery `<id>-gallery`, label `for_<id>`.

---

## B3. API Reference

### `CheckForm` — lifecycle

#### `constructor()`
Caches elements (`#cacheElements`), builds `sectionConfig`, creates the `SignatureManager`, `CommentEditorManager`, and `Toast`, registers the button actions, and calls `init()`. Created by `boot()`; the instance is `window.__checkFormInstance` / `CheckFormAPI.instance`.

Registered button actions (`#clickActions`, keyed by button id):

| Button                          | Action                                      |
| ------------------------------- | ------------------------------------------- |
| `clearWorkInfoBtn`              | `clearSection('sec-info-body')`             |
| `clearSec1Btn` … `clearSec6Btn` | `clearSection('s1')` … `clearSection('s6')` |
| `resetFormBtn`                  | `resetForm()`                               |
| `saveSnapshotBtn`               | `saveSnapshot()` ("Save Progress")          |
| `exportPdfBtn`                  | `exportPdf()` ("Complete (PDF)")            |
| `dismissNoticeBtn`              | `hideToast()`                               |

#### `init()`
Builds the question rows unless the page already has them (a saved snapshot), decides whether the page is **restored**, applies static labels, attaches listeners, initialises signatures, re-renders signature previews, and runs a full state refresh.

A page counts as restored (`isRestored = true`) when it already contains rows **and** it was opened from `file:`, has a checked radio, or has a work title. On a restored page, question 1.11 is not reset to match the role.

#### `#refreshState({ resetSc11 })` *(private)*
The single "recompute everything" pass: role labels → `formState` from the DOM → risk notices → section visibility → CSS state classes → progress → comment editor heights. Used by `init()`, `updateRoleLabels()`, `clearSection()`, and `resetForm()`.

#### `attachEventListeners()` / `destroy()`
Adds (or removes) delegated `click`, `change`, `input`, `keydown`, `focusin`, and `pointerdown` listeners on `document`, plus a `submit` listener on `#check_form`. `destroy()` also clears the progress timer and tears down Quill listeners.

---

### `CheckForm` — rows

#### `buildAllRows()`
Calls `buildRows()` for each `SECTION_DEFS` entry that has `items` (sc, ds, ch, pr, ir), then `cacheRowRadios()`.

#### `buildRows(container, prefix, items, binarySet = new Set())`
Builds one section's rows. Each row is `.check-row` containing the number (`"1.8"`), the text, a `.pill-group` radiogroup with Yes / No / N/A, and a hidden `.row-notice-stack`.

- Question text is written with `innerHTML` (it comes from trusted `CONFIG`).
- Questions in `binarySet` get `pill-group--yes-no`; their N/A radio is rendered **disabled and blank** so columns stay aligned.

#### `cacheRowRadios()`
Caches `sc11_no`, `sc11_yes`, and `sc9_yes` (they exist only after rows are built).

---

### `CheckForm` — events

All interaction goes through delegated handlers.

- **`#handleClick(e)`** — in order: reference card open/close (animated, respects `prefers-reduced-motion`), signature tabs, "Open signature pad", clear inline signature, signature modal actions (`data-action="close-sig-modal" | "save-sig-modal" | "clear-sig-modal"`), section header toggle (ignores clicks on interactive children), risk buttons, then registered button ids.
- **`#handleChange(e)`** — schedules a progress update; radios go to `#onRadioChange`; a change to `#minCheckLevel` re-runs `syncSectionVisibility()`.
- **`#handleInput(e)`** — mirrors linked name fields (see below), then schedules a progress update.
- **`#handleKeydown(e)`** — Escape closes the signature modal; Enter/Space on the reference close control or a section header activates it.
- **`focusin` / `pointerdown`** — entering a comment box triggers lazy editor initialisation.
- **`submit`** — prevented; calls `handleSubmitAttempt()`.

#### `#onRadioChange(radio)` *(private)*
Updates `formState`. Then:
- `sc11` or `sc_role` → `updateRoleLabels(name === 'sc_role')` (full refresh; changing the role resets 1.11).
- `ch_c` / `pr_c` / `ir_c` → re-applies the signature lock for that section and updates progress.
- anything else → `showRiskConsistencyNotices()` and `syncSectionVisibility()`.

#### Linked name fields
`LINKED_NAME_IDS = engineer, sc-name, direct-supervisor, checker, ch-name`.

| Condition                                     | Fields kept equal                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------- |
| Direct Supervision does **not** apply         | Work Info *Engineer* (`#engineer`) ↔ Section 1 name (`#sc-name`)                   |
| Direct Supervision applies (EIT or 1.11 = No) | Work Info *Direct Supervisor* (`#direct-supervisor`) ↔ Section 1 name (`#sc-name`) |
| Always                                        | Work Info *Checker* (`#checker`) ↔ Section 3 name (`#ch-name`)                     |

Sync happens only on user `input` events and writes `.value` directly, so it cannot loop.

---

### `CheckForm` — role

#### `isEitRole()` → `boolean`
`true` when `sc_role` is `"Engineer-in-Training"`.

#### `updateRoleLabels(resetSc11 = true)`
Runs `#refreshState({ resetSc11 })`. With `resetSc11`, question 1.11 is preset: **No** for an EIT, unanswered for an Engineer. The Work Info engineer label becomes *Engineer* or *Engineer-in-Training* (placeholder *Engineer name...* / *EIT name...*).

#### `applyStaticLabels()`
Run once at start-up. Sets the labels that do not depend on role: Section 1 name → *Professional of Record*, Section 1 signature → *Signature (POR)*, Section 3 response → *POR Response*, checker labels and placeholder.

---

### `CheckForm` — risk and notices

#### `setRiskLevel(level)`
`level` is `'low' | 'medium' | 'high'`. Marks the matching risk button active (`aria-pressed`), sets `#minCheckLevel` from `CONFIG.RISK_TO_CHECK_LEVEL` and dispatches `change` on it (which re-runs section visibility), refreshes risk notices, and schedules a progress update. Risk → level mapping: see [A3](#a3-which-sections-you-need-to-complete).

#### `getActiveRiskLevel()` → `'low' | 'medium' | 'high' | null`

#### `static evaluateRiskNotices({ answers, level, isEit })` → `{ noticesByQuestion, hasErrors }`
Pure function (no DOM access). `answers` is `formState.sc`. Returns notices for questions 8–11:

| Question | Condition                                    | Notice                                                                                   |
| -------- | -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1.8      | Answer ≠ `RISK_MAP[level].sc8` (N/A ignored) | **error** — "Correction required: Not consistent with Risk Level … Expected …"           |
| 1.9      | Yes                                          | warn — POR must complete Section 3 – Check and Section 5 – Independent Structural Review |
| 1.9      | Yes and risk = Low                           | **error** — non-standard application cannot be Low risk                                  |
| 1.10     | Answer ≠ `RISK_MAP[level].sc10`              | **error** — as for 1.8                                                                   |
| 1.10     | Yes                                          | warn — complete the *High Risk Work Independent Review Record* (linked)                  |
| 1.11     | Yes and role = EIT                           | **error** — EIT requires direct supervision, expected "No"                               |
| 1.11     | No                                           | warn — POR / Direct Supervisor must complete Section 2 – Direct Supervision              |

`hasErrors` is `true` when any notice is an error.

#### `showRiskConsistencyNotices()`
Calls `evaluateRiskNotices` with the current state, stores `hasErrors` in the private `#inconsistent` flag (which blocks PDF export), and renders each list with `renderNoticeStack('sc', n, notices)`.

#### `renderNoticeStack(prefix, n, blocks)`
Writes `.notice.row-notice.<type>` blocks into `#<prefix><n>_notice_stack` and hides the stack when empty. Skips the DOM write when the HTML has not changed (`#noticeCache`).

---

### `CheckForm` — section visibility

#### `syncSectionVisibility()` / `computeVisibilityState()` / `applyVisibilityState(state)`
`computeVisibilityState()` is read-only and returns:

| Flag           | Rule                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `showDs`       | 1.11 = No **or** role is EIT                                                                                                    |
| `showCheck`    | minimum level is *Check* **or** risk is High (i.e. Medium or High risk)                                                         |
| `showPeer`     | any "No" in the Check **or** any risk level is set **or** minimum level is *Peer Review* / *Type 1 Independent Review Required* |
| `openS4`       | any "No" in the Check **or** minimum level is *Peer Review* — Peer Review becomes **required**                                  |
| `openS5`       | 1.9 = Yes **and** risk is not Low — shows Section 5                                                                             |
| `showChNotice` | any "No" in the Check — shows "A 'No' answer requires your Team Lead to complete a Peer Review"                                 |
| `finalShown`   | risk is High — shows Section 6                                                                                                  |

`applyVisibilityState(state)` shows/hides each card, opens a card the first time it appears, and toggles `required`/`disabled` on that card's `-date` / `-name` inputs. It also enables and requires the Work Info *Direct Supervisor* field with `showDs` and the *Checker* field with `showCheck`. When Peer Review becomes required it is forced open.

`syncSectionVisibility()` = compute + apply + `syncCssStateClasses()` + scheduled progress update.

#### `isSectionActive(card)` → `boolean`
Whether a section counts for progress, validation, signature locking, and the PDF. A card inside `.hidden`/`[hidden]` is inactive. **Peer Review is special:** it is active only when required (`openS4`) or when the user has expanded it, so a visible-but-collapsed optional Peer Review does not block completion.

#### `setSectionVisibility(card, head, body, visible, openOnShow = true)` / `setSectionOpen(head, body, open)` / `toggleSection(head)`
Show/hide a card (changing its open state only on a visibility change), set `open` + `aria-expanded`, or toggle a section from its header (focusing the first control on expand).

#### `setRequired(card, required)` / `setDirectSuperRequired(required)` / `setCheckerRequired(required)`
Toggle `required` and `disabled` together on the given inputs.

---

### `CheckForm` — progress and validation

#### `getReadinessState()` → object
Read-only. Combines every readiness rule:

```javascript
{
  pct,                 // 0–100
  sections,            // [{ s: sectionConfig entry, cnt: answered count }]
  complete,            // pct === 100
  fieldsValid,         // allRequiredFieldsValid()
  signaturesUnlocked,  // every active ch / pr / ir section has "comments addressed" = Yes or N/A
  riskConsistent,      // no error notices on 1.8–1.11
  checkerDiffers,      // Checker isn't the Engineer or the Direct Supervisor
  canSubmit,           // complete && fieldsValid
  canExportPdf,        // complete && fieldsValid && signaturesUnlocked && riskConsistent && checkerDiffers
}
```

`pct` counts the questions of every **active** section plus every applicable `.required-field-underline` (not hidden, control not disabled, card active), and the answered/satisfied share of those.

#### `updateProgress()` → readiness state
Updates the badges (`"n / total"`), swaps a section number for a check mark when all its questions are answered, sets `#progressBar` / `#progressPct`, toggles `.complete` on the progress strip, and toggles `.complete` on the PDF button when `canExportPdf`.

#### `scheduleUpdateProgress()`
Debounces `updateProgress()` by 50 ms.

#### `allRequiredFieldsValid()` → `boolean`
`true` when every `.required-field-underline` is satisfied. Satisfaction is decided in JavaScript (`#isUnderlineHidden`), **not** from computed styles. The underline's `previousElementSibling` is the control:
- hidden card, inactive card, missing or disabled control → satisfied
- `.role-selector` → a role radio is checked
- `.risk-row` → a risk button is active
- `.select-wrapper` → the inner `<select>` is valid
- `input` / `select` / `textarea` → `validity.valid`

#### `highlightInvalidFields()`
Colours the labels of unsatisfied required fields red for 5 s.

#### `handleSubmitAttempt()` / `pdfValidation()` → `boolean`
Show the "Not all required (Red Underlines) fields are filled / Not all check questions are answered or answered correctly." toast and screen-reader message when `canSubmit` / `canExportPdf` is false. `pdfValidation()` also highlights invalid fields.

#### `showValidationMessage(msg)`
Writes `msg` to the `#validationMessages` live region.

---

### `CheckForm` — clearing and reset

#### `clearSection(sectionId)`
`sectionId` is `'sec-info-body'` or `'s1'` … `'s6'`. Clears radios, text/number/date/hidden/file inputs, selects, risk buttons, signature previews, comment editors, and galleries inside that body; restores defaults (revision `0`, role Engineer) if those fields are inside it; re-locks the ch / pr / ir signature for `s3` / `s4` / `s5`; runs a full refresh; shows "Section cleared".

Clearing `s1` also clears the nested Direct Supervision rows, because Section 2 lives inside Section 1's body.

#### `resetForm()`
After `confirm('Reset entire form? All data will be lost.')`, clears the whole document, restores defaults, locks the ch / pr / ir signatures, re-renders previews, refreshes with `resetSc11: true`, and shows "Form reset".

#### `clearFormControls(root)` / `restoreDefaults(root = document)`
The building blocks used by the two methods above.

---

### `CheckForm` — PDF export

#### `async exportPdf()`
1. `pdfValidation()` — stops if `canExportPdf` is false.
2. Disables the button and shows "Preparing PDF…".
3. Syncs comment editors, loads pdfmake and its Roboto fonts (HydroShare copy first, then jsDelivr).
4. Builds the document definition (`#buildPdfDefinition`) and renders it with `pdfMake.createPdf(...).getBuffer()`.
5. `#addSignatureFields` loads pdf-lib and adds an empty, clickable signature widget (`FT: 'Sig'`, AcroForm `SigFlags: 1`) for every unsigned signature block.
6. Downloads `<Work Title>_Check_Form_<YYYY-MM-DD>.pdf`, shows a "PDF saved" notice that suggests downloading a draft too, and sends a GA `export_pdf` event.

Errors show a toast; image and signature-field errors show their own message.

**Document settings:** PDF 1.7, `subset: 'PDF/A-3b'`, `tagged: true`, A4 (`595.28 × 841.89 pt`), margins `[40, 25, 40, 30]`, Roboto font, all permissions granted.

**Content:** header (BC Hydro logo fetched from bchydro.com, text fallback after 4 s), then only the **active** sections in order — Work Info, Self-Check (with Direct Supervision nested when it applies), Check, Peer Review, Independent Structural Review, Tier 1. Work Info omits *Direct Supervisor* / *Checker* when those cells are disabled.

**Signature blocks:** a three-column table (name 150 pt, date 150 pt, signature `*`). An electronic signature is embedded as an image (scaled to ≤ 480 px wide). Without one:
- sc / ch / pr / ir → an empty digital-signature field named `<prefix>_digital_signature` covering the whole cell. The Independent Review cell is twice as tall to fit a signature **and seal**.
- fT1 → the text "Not signed" (no field).

**Comments:** Quill/fallback HTML is converted to pdfmake runs (bold, italics, underline, safe links, ordered/bullet lists with Quill indents). Pasted screenshots must be `data:image/…` URLs; they are re-encoded as JPEG (≤ 2000 px) and fitted to the page width.

#### `collectPdfData()` → `Promise<Object>`
Returns the data object used for the PDF (`workInfo`, `selfCheck`, `directSupervision`, `check`, `peerReview`, `independentReview`, `tier1Reviewer`) without validating or downloading. Useful for tests.

---

### `CheckForm` — snapshots

#### `saveSnapshot()`
Clones `document.documentElement`, copies every live control's state into attributes of the clone (`value`, `checked`, `selected`, textarea text), writes the progress value, and empties comment editor DOM whose HTML is in the hidden input. Downloads `<Work_Title>_Check_Form_<YYYY-MM-DD>.html`; when the page itself was opened from `file:`, the user is prompted for the filename first. Sends a GA `save_snapshot` event.

Opening the snapshot re-runs `boot()`: the markup already exists, so `HtmlBuilder` is skipped, comment HTML is restored from the hidden inputs, and `CheckForm` treats the page as restored.

#### `getSnapshotState()` → `Object`
The current form state as an object, without downloading.

---

### `CheckForm` — utilities

| Method                                          | Returns / does                                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `getRadioValue(name)`                           | Checked value of a radio group, or `null`                                                                    |
| `rowHasAnswer(rowsEl, value)`                   | Whether any row in a section has the given answer                                                            |
| `isSc11No()` / `isSc9Yes()`                     | Shortcuts used by the visibility rules                                                                       |
| `syncLinkedFields(source, ...targets)`          | Copies a value into linked inputs and clears their red label colour                                          |
| `syncCssStateClasses()`                         | Sets `.has-role-selector`, `.is-disabled` (meta cells), `.has-fallback-editor` so CSS does not need `:has()` |
| `showToast(msg, type = 'info')` / `hideToast()` | Global notice; `type` is `info`, `success`, `error`, or `warn`                                               |
| `formState`                                     | `{ sc, ds, ch, pr, ir }` → `{ [questionNumber]: 'yes' \| 'no' \| 'na' }` cache of answers                    |

---

### `SignatureManager`

Signature prefixes: `CONFIG.SIG_PREFIXES = ['sc', 'ch', 'pr', 'ir', 'fT1']` (`ir` has no electronic signature widget — only a "S&S after converting to PDF" placeholder).

| Method                                      | Purpose                                                                                                                                                               |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `init()`                                    | Sets up the canvas pen, upload controls (click, change, drag-and-drop), and tooltips                                                                                  |
| `setTab(tabBtn)`                            | Activates the draw or upload tab (the **upload** tab is the default)                                                                                                  |
| `setSignature(prefix, dataUrl, tab)`        | Stores a data URL in `#<prefix>_sig_data` and updates the preview                                                                                                     |
| `setPreview(prefix, dataUrl, tab = 'draw')` | Shows/clears the inline preview (`.has-signature`) and hides an open tooltip                                                                                          |
| `clearInline(prefix)`                       | Removes the signature and resets the file input                                                                                                                       |
| `refreshPreviews()`                         | Re-renders all previews from the hidden inputs (snapshot load, clear, reset)                                                                                          |
| `isEnabledByComments(prefix)`               | For ch / pr / ir: `<prefix>_c` is Yes or N/A. Others: always `true`                                                                                                   |
| `setEnabled(prefix, enabled)`               | Locks/unlocks the widget (`.is-locked`, `aria-disabled`, disables buttons and empties file inputs)                                                                    |
| `updateGating(prefix)`                      | Applies the lock and colours the "Are all comments and corrections addressed?" text red while locked                                                                  |
| `allOpenEnabled()`                          | `false` if any active ch / pr / ir section is still locked                                                                                                            |
| `open(prefix)` / `close(save)` / `isOpen()` | Draw modal. `open` loads the saved signature onto the canvas and traps focus; `close(true)` saves (a blank canvas saves as no signature); focus returns to the opener |
| `clearCanvas()`                             | Erases the modal canvas (also on double-click)                                                                                                                        |

**Uploads:** PNG, JPEG, GIF, or WEBP up to 5 MiB (`CONFIG.SIGNATURE_FILE_TYPES`, `CONFIG.SIGNATURE_MAX_SIZE`); other files show an error toast.

**Pen model** (per animation frame, frame-rate independent):
1. Lazy brush — the brush stays still until the pointer is more than 6 px away (hides jitter).
2. Exponential position smoothing at 26 Hz with 2 % friction: `alpha = 1 − e^(−hz·dt)`.
3. Width from speed — 12 px when still down to 4 px at ≥ 1100 px/s, smoothed at 26 Hz.
4. Quadratic curves through segment midpoints, so strokes have no corners.

The canvas bitmap is sized at `CSS size × devicePixelRatio` each time the modal opens.

**Tooltips:** each signature container and the Peer Review header use popovers shown after 150 ms on hover/focus and hidden after 100 ms (hoverable, WCAG 1.4.13). Signature tooltips are suppressed once a signature exists.

---

### `CommentEditorManager`

Six comment boxes (`CONFIG.COMMENT_FIELDS`), initialised in pairs (`CONFIG.COMMENT_PAIRS`):

| Section               | Reviewer comments      | Engineer / POR response  |
| --------------------- | ---------------------- | ------------------------ |
| 3. Check              | `checkerComments`      | `engineerResponse`       |
| 4. Peer Review        | `reviewerComments`     | `engineerResponse_2`     |
| 5. Independent Review | `ind_reviewerComments` | `ind_engineerResponse_2` |

| Method                                                      | Purpose                                                                                                                                                                                   |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ensureInitialized(target, focusAfterInit)`                 | On first focus/pointerdown in a box, loads DOMPurify (optional), Quill 2.0.3 JS and CSS, then quill-image-compress (optional), once, then initialises that pair. If Quill fails, shows a warning toast and uses fallback editors |
| `setHtml(fieldId, html)`                                    | Replaces a box's content (sanitised)                                                                                                                                                      |
| `syncHidden(fieldId)` / `syncAllHidden()`                   | Copies editor HTML into the hidden input(s)                                                                                                                                               |
| `isEditorEmpty(editorOrHtml)` / `htmlToPlainText(html)`     | Emptiness tests (images count as content)                                                                                                                                                 |
| `showImageModal(dataUrl)`                                   | Full-size preview of a pasted image (fallback editor)                                                                                                                                     |
| `clearContent(root)` / `clearGalleries(root)` / `destroy()` | Cleanup                                                                                                                                                                                   |

Quill toolbar: bold, italic, underline, ordered list, link, clean. In fallback mode, a contenteditable `div.comments-inline-editor` accepts pasted images (inserted at the caret as data URLs) and shows a "Ctrl+V to paste screenshots" hint.

Editors are sized by CSS (they grow with their content); paired editors share a grid row (`grid-template-rows: auto auto`). There is no JS height syncing.

**Pasted images** are scaled to fit `CONFIG.PASTED_IMAGE.maxDimension` (1400 px) and saved as JPEG at `jpegQuality` (0.82). Quill does this through the [quill-image-compress](https://github.com/benwinding/quill-image-compress) module (registered as `modules/imageCompressor` when it loads); the fallback editor uses the page's own `compressPastedImage(blob)`, which keeps the original when it is already smaller.

---

### `HtmlBuilder`

Builds the form markup with `HtmlBuilder.el(tag, attrs, ...kids)` (attribute rules: `false`/`null` skip, `true` → empty attribute, `class` → `className`, `text` → `textContent`).

- `new HtmlBuilder(host = '#app').mount()` builds `div#check_form.shell` (header + `form#main`) and appends it to the host (or `document.body`).
- One builder per card: `buildInfoCard`, `buildReferenceCard`, `buildSelfCheckCard` (includes `buildDirectSupervisionCard`), `buildCheckCard`, `buildPeerReviewCard`, `buildIndependentReviewCard`, `buildFinalCard`; plus `buildHeader`, `buildProgress`, `buildGlobalNotice`, `buildSigModal`, `buildActions`.
- Shared pieces: `secHead`, `secBody`, `textCell`, `selectCell`, `roleCell`, `riskCell`, `commentsGrid`, `addressedRow`, `dateNameCell`, `sigCell`, `sigGrid`, `answerPills`, `underline`, `clearBtn`.
- `build()` also injects Google Analytics (`initializeAnalytics`, tag `G-MYQM69XE6F`) and writes the revision into the footer (`updateRevision`).

---

### `Toast`

`show(msg, type = 'info', duration = 5000)` writes `msg` into `#globalNoticeText` with **`innerHTML`** and hides it after `duration`; a newer message replaces the current one. `hide()` hides it immediately.

---

### Module-level helpers

| Helper                                                           | Purpose                                                                                                                                                                            |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadAsset(src, kind, timeoutMs, isReady)`                       | Loads one script/stylesheet; rejects on error, timeout, or a failed `isReady` check (e.g. a captive portal returning HTML)                                                         |
| `loadCdnAsset(key, kind = 'script', timeoutMs = 10000, isReady)` | Tries the HydroShare copy (`CDN_ALT`, relative when already on `https://hydroshare.bchydro.bc.ca`) first, then jsDelivr (`CDN`)                                                    |
| `sanitizeHtml(html)`                                             | DOMPurify with an allowlist (`p br strong em u ol ul li a img span div`; attrs `href src alt class data-list`), or a `<template>`-based allowlist walker when DOMPurify is missing |
| `isSafeUrl(value)`                                               | Allows relative URLs, `#`, `http(s)`, `mailto`, `tel`, `file`, and PNG/JPEG/GIF/WEBP data URLs; strips control characters before checking the scheme                               |
| `escapeHtml(text)` / `answerLabel(value)`                        | Escaping; `'yes' → 'Yes'`, `'no' → 'No'`, `'na' → 'N/A'`                                                                                                                           |
| `safeFileBase(title, { fallback = 'DE', underscores })`          | Filename-safe title, max 80 chars                                                                                                                                                  |
| `downloadBlob(blob, filename)`                                   | Downloads through a temporary anchor                                                                                                                                               |
| `readBlobAsDataUrl(blob)`                                        | FileReader wrapper                                                                                                                                                                 |

---

### `window.CheckFormAPI`

Frozen object exposed for the console and tests:

| Member                                                                 | Description                                   |
| ---------------------------------------------------------------------- | --------------------------------------------- |
| `instance`                                                             | The `CheckForm` instance (throws before boot) |
| `getState()`                                                           | Copy of `formState`                           |
| `getSnapshotState()`                                                   | Snapshot JSON state                           |
| `collectPdfData()`                                                     | PDF data object (Promise)                     |
| `getReadinessState()` / `updateProgress()`                             | Readiness rules                               |
| `allRequiredFieldsValid()`                                             | Required-field check                          |
| `computeVisibilityState()`                                             | Visibility flags                              |
| `getRadioValue(name)` / `getActiveRiskLevel()` / `setRiskLevel(level)` | Shortcuts                                     |
| `evaluateRiskNotices(input)`                                           | The static, pure notice rules                 |
| `answerLabel`, `sanitizeHtml`, `CONFIG`                                | Helpers and configuration                     |

`window.CheckForm` is the class itself.

---

### Static configuration (`CONFIG`)

| Key                                           | Value                                                                                                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SC_ITEMS`                                    | 11 Self-Check questions. 1.8 "Low-Risk", 1.9 "non-standard structural design", 1.10 "High-Risk", 1.11 "qualified Professional Registrant … to self-check" |
| `DS_ITEMS`                                    | 5 Direct Supervision statements                                                                                                                           |
| `CH_ITEMS`                                    | 10 Check questions (3.1 is the checker's own qualification)                                                                                               |
| `PR_ITEMS`                                    | 9 Peer Review questions                                                                                                                                   |
| `IR_ITEMS`                                    | 7 Independent Structural Review items                                                                                                                     |
| `RISK_MAP`                                    | `{ low: { sc8: 'yes', sc10: 'no' }, medium: { sc8: 'no', sc10: 'no' }, high: { sc8: 'no', sc10: 'yes' } }`                                                |
| `BINARY_QUESTIONS`                            | `{ sc: Set([8, 9, 10, 11]), ch: Set([1]) }` — Yes/No only                                                                                                 |
| `RISK_TO_CHECK_LEVEL`                         | `{ low: 'Self-Check', medium: 'Check', high: 'Type 1 Independent Review Required' }`                                                                      |
| `COMMENT_FIELDS` / `COMMENT_PAIRS`            | The six comment boxes and how they pair                                                                                                                   |
| `SIG_PREFIXES`                                | `['sc', 'ch', 'pr', 'ir', 'fT1']`                                                                                                                         |
| `EMPTY_EDITOR_HTML`                           | `'<p><br></p>'`                                                                                                                                           |
| `COMMENT_EDITOR_MIN_HEIGHT`                   | `150` (px)                                                                                                                                                |
| `SIGNATURE_FILE_TYPES` / `SIGNATURE_MAX_SIZE` | PNG, JPEG, GIF, WEBP / 5 MiB                                                                                                                              |

Other constants: `SECTION_DEFS` (prefix, number, card id per section), `REVISION`, `CDN` / `CDN_ALT`, `PDF_PAGE_SIZE`, `PDF_PAGE_MARGINS`, `SIG_CELL_HEIGHT` (40 pt), `SIG_TABLE_FIXED_COLUMN_WIDTHS` (`[150, 150]`), `LINKED_NAME_IDS`, `ROW_NAME_RE` (`/^(sc|ds|ch|pr|ir)(\d+)$/`).

Deliverable options: Memo, Standard Form, Settings Sheet, Preliminary Design, Detailed Design, Final Design, In Construction, Report.

---

## B4. Common Patterns

### Pattern 1: Risk level drives both visibility and validation

```javascript
CheckFormAPI.setRiskLevel('high');
// minCheckLevel → "Type 1 Independent Review Required" (change event dispatched)
// computeVisibilityState(): showCheck, showPeer, finalShown = true
// → Section 3 Check and Section 6 Tier 1 appear and open; Peer Review appears (optional)
// showRiskConsistencyNotices(): 1.8 must be "No", 1.10 must be "Yes"

CheckFormAPI.evaluateRiskNotices({ answers: { 8: 'yes', 10: 'no' }, level: 'high', isEit: false });
// → { noticesByQuestion: { 8: [error], 9: [], 10: [error], 11: [] }, hasErrors: true }
// → PDF export is blocked until both answers are corrected
```

### Pattern 2: Role and Direct Supervision

```javascript
// User selects "Engineer-in-Training"
// #onRadioChange → updateRoleLabels(true) → #refreshState({ resetSc11: true })
// - 1.11 is preset to "No" (an EIT answering "Yes" gets an error notice)
// - Section 2 Direct Supervision appears; Work Info "Direct Supervisor" becomes enabled + required
// - Section 1 name now mirrors the Direct Supervisor field instead of the Engineer field
```

### Pattern 3: Optional vs required Peer Review

```javascript
// Any risk level → Section 4 is visible but collapsed and NOT counted (isSectionActive === false)
// User expands it voluntarily → it becomes active and its fields count toward 100 %
// Any "No" in Section 3 → openS4: Section 4 is forced open and required,
//                         and #chNotice tells the user a Team Lead Peer Review is needed
```

### Pattern 4: Signature locking in review sections

```javascript
// Section 3/4/5 signatures start locked.
// "Are all comments and corrections addressed?" (ch_c / pr_c / ir_c) = Yes or N/A
//   → SignatureManager.updateGating(prefix) unlocks the widget
// While an active section is locked, getReadinessState().signaturesUnlocked === false
//   → canExportPdf === false
```

### Pattern 5: Electronic vs digital signatures in the PDF

```javascript
// Electronic: the user uploads or draws → #<prefix>_sig_data holds a PNG data URL → embedded as an image
// Digital: no image → #signatureField() leaves a 'sigfield:<prefix>_digital_signature' marker;
//   pdfmake's pageBreakBefore callback records its page and position;
//   #addSignatureFields() uses pdf-lib to place a clickable /Sig widget over the cell.
//   y is flipped from top-based (pdfmake) to bottom-based (PDF): y = pageHeight − top − height
```

---

## B5. Gotchas

### 1. Setting radios from code does not update state

`formState`, notices, visibility, and progress are updated only by the delegated `change` handler or a full refresh.

```javascript
// ❌ formState and visibility stay stale
document.getElementById('sc11_no').checked = true;

// ✅ fire the event the form listens for
const r = document.getElementById('sc11_no');
r.checked = true;
r.dispatchEvent(new Event('change', { bubbles: true }));

// ✅ or, after bulk changes, refresh once
CheckFormAPI.instance.updateRoleLabels(false);   // full #refreshState without resetting 1.11
```

### 2. Required-field validation depends on markup order, not CSS

A required control must be **immediately followed** by its `.required-field-underline` (`HtmlBuilder.underline()`), because `#isUnderlineHidden` reads `underline.previousElementSibling`. The list of underlines is cached at start-up (`elements.allRequiredFields`), so underlines added later are ignored.

### 3. Visible ≠ required for Peer Review

Use `isSectionActive(card)`, not `!card.classList.contains('hidden')`, to decide whether a section counts. A collapsed, optional Peer Review is visible but inactive.

### 4. Comment editors are lazy

Quill is not loaded until a user focuses a comment box. Until then, the editors are plain placeholders and their content lives in the hidden inputs. Call `syncAllHidden()` (already done by `exportPdf`, `collectPdfData`, and `getSnapshotState`) before reading the hidden inputs.

### 5. Screenshots must be embedded

The PDF accepts only `data:image/png|jpeg|gif|webp` images in comments. A linked image (an `http` URL) makes export fail with "The … screenshot N is not an embedded image".

### 6. `innerHTML` sinks are trusted-only

`Toast.show()` / `showToast()`, `renderNoticeStack()`, and `buildRows()` (question text) write HTML directly. Pass only trusted strings; user content must go through `sanitizeHtml()` / `escapeHtml()`.

### 7. Radio names are parsed

`ROW_NAME_RE = /^(sc|ds|ch|pr|ir)(\d+)$/` maps radio names to `formState`. Renaming a prefix or adding a section requires updating `SECTION_DEFS`, `ROW_NAME_RE`, and the `formState` shape (`{ sc, ds, ch, pr, ir }`, set in two places: the `formState` field and `#hydrateFormStateFromDom`).

### 8. Signature field geometry is coupled to the table layout

The PDF widget width is computed from `SIG_TABLE_FIXED_COLUMN_WIDTHS`, `SIG_CELL_HORIZONTAL_PADDING`, and the 0.5 pt borders; the height from `#signatureCellHeight()`. Change the signature table and these constants together, or the clickable field will not line up with the cell.

### 9. Snapshots opened from disk are "restored"

Any snapshot opened via `file:` counts as restored even if empty, so 1.11 is not preset from the role on load. Snapshots carry the full page (including the script), so a snapshot keeps the code version it was saved with.

### 10. Icons are a fixed subset

The Material Symbols stylesheet in `<head>` requests only the icons the form uses (`icon_names=percent,info_i,clear_all,…`). A new `HtmlBuilder.icon('name')` renders as plain text until its name is added to that URL.

### 11. Minimum Check / Review Level is locked

`#minCheckLevel` is a disabled `<select>` set only by `setRiskLevel()`. The *Peer Review* option exists in the rules but cannot be chosen through the UI.

---

## B6. Related Modules & Integration Points

### Hosting (SharePoint / HydroShare)
- **Page:** `/sites/de/SiteAssets/html/DE_Check_Review_Form.html`
- Older variants (`CheckReviewForm.html`, `DE_Check_Review_Form_prefixed.html` and others) are archived in `sites/de/SiteAssets/html/_archive/`; this document covers `DE_Check_Review_Form.html` only.
- Reference links: see [A11](#a11-reference-links).

### External libraries (lazy-loaded; HydroShare copy first, then jsDelivr)

| Library                  | Version | Loaded when                                           |
| ------------------------ | ------- | ----------------------------------------------------- |
| Quill (JS + snow CSS)    | 2.0.3   | First focus in a comment box                          |
| quill-image-compress     | 2.0.3   | After Quill (optional — pasted images kept as-is otherwise) |
| DOMPurify                | 3.5.1   | With Quill (optional — fallback sanitizer otherwise)  |
| pdfmake + `vfs_fonts.js` | 0.3.14  | First PDF export                                      |
| pdf-lib                  | 1.17.1  | PDF export with at least one unsigned signature block |

Same-origin copies live in `/sites/de/SiteAssets/js/` and `/sites/de/SiteAssets/css/quill.snow.css`. Fonts (Google Fonts) and Material Symbols are loaded in `<head>`.

### Analytics
Google Analytics `G-MYQM69XE6F` is injected at build; events `export_pdf` (title, date) and `save_snapshot`.

### Accessibility
- Section headers are `role="button"` with `aria-expanded` / `aria-controls`; Enter/Space toggle them.
- Answer groups are `role="radiogroup"` labelled by the question text; signature tabs use `tablist` / `tab` / `tabpanel`.
- Signature modal: `role="dialog"`, `aria-modal`, focus trap, Escape to close, focus returned to the opener.
- Live regions: `#globalNotice` (`status`), `#validationMessages` (assertive alert), row notice stacks (`polite`).
- `.sr-only` "(required)" hints on required labels; tooltips are hoverable and dismissable.
- `readerSummary` renders a text mirror into `#readerSummary` for browser reader modes, on start-up and again on `pageshow` / `visibilitychange`. The `<article id="readerSummary" class="sr-only">` host is written directly in the page's `<body>` (not built by `HtmlBuilder`, where the equivalent line is commented out to avoid a duplicate).

### Tests
`npm test` runs `node --test "sites/de/SiteAssets/js/*.test.js"`. Tests that load this page:
- `CheckForm.Optimized261108.pdf.test.js`
- `CheckForm.Optimized261108.sections.test.js`
- `CheckForm.reference-card.test.js`
- `DE_Check_Review_Form.tooltip.test.js`

`npm run test:e2e` runs the Playwright browser tests in `e2e/` (`check-review-form.spec.js`, `layout-stability.spec.js`): load, risk-driven sections, PDF validation notice, reference card, draft round trip, pasted-image compression (Quill and fallback) and a layout-shift budget. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to run and add tests.
