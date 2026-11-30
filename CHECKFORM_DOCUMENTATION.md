# CheckForm Documentation

**Source:** [`sites/de/SiteAssets/html/DE_Check_Review_Form.html`](sites/de/SiteAssets/html/DE_Check_Review_Form.html) (form revision `1.0`, see `REVISION`)

**Source:** [`sites/de/SiteAssets/html/DE_Check_Review_Form.html`](sites/de/SiteAssets/html/DE_Check_Review_Form.html) (form revision `1.0`, see `REVISION`)

## 1. Overview

**CheckForm** is the BC Hydro Distribution Engineering (DE) **Check & Review Form**: a single, self-contained HTML page that records the EGBC-compliant check and review of a piece of DE work. The page builds its own markup, works out which sections apply from the risk level, role, and answers, validates the result, and exports a signed PDF.
**CheckForm** is the BC Hydro Distribution Engineering (DE) **Check & Review Form**: a single, self-contained HTML page that records the EGBC-compliant check and review of a piece of DE work. The page builds its own markup, works out which sections apply from the risk level, role, and answers, validates the result, and exports a signed PDF.

**Why it exists:**
- Enforces consistent engineering governance and risk assessment across DE work
- Derives the required review path (Self-Check → Check → Peer Review → Independent Structural Review → Team Lead sign-off) from the risk level and Self-Check answers
- Accommodates both Engineers (Professional of Record) and Engineers-in-Training (EIT) / inexperienced engineer, who need Direct Supervision
- Produces a PDF/A-3b record with embedded electronic signatures or empty digital-signature fields
- Lets users save progress as a standalone HTML snapshot and reopen it later

**Key capabilities:**
- Work Information card plus six numbered sections (Self-Check, Direct Supervision, Check, Peer Review, Independent Structural Review, Team Lead Tier 1 appointment)
- Minium Check & Review Level depends on risk level, role, question 1.9 (non-standard) / 1.11 (experienced or not)
- Inline risk-consistency notices on questions 1.8–1.11 that block PDF export while they show errors
- Signatures by upload (default tab) or by drawing in a modal pen pad; Check / Peer / Independent signatures stay locked until "comments addressed" is Yes or N/A
- Six rich-text comment boxes (Quill, loaded lazily, with a contenteditable fallback) that accept pasted screenshots
- Progress bar and per-section "answered / total" badges
- HTML snapshot ("Save Progress") with the form state embedded as JSON, during the check & review process
- Once proper check & review has been done (100% progress + comments are addressed), PDF export (PDF/A-3b, tagged, A4) that adds clickable signature fields for unsigned blocks

---

## 2. Quick Start

### Using the form

1. Open `DE_Check_Review_Form.html` (on HydroShare or from disk).
2. **Work Information:** enter the work title and revision, pick **Your Role** (Engineer / Engineer-in-Training), pick a **Risk Level** (Low / Medium / High), and choose the deliverable. *Minimum Check / Review Level* is filled in from the risk level and cannot be edited.
3. **Section 1 – Self-Check:** answer the 11 questions. Fix any red notices under 1.8–1.11. Sign as Professional of Record.
4. Complete each section that appears (see [Section visibility](#syncsectionvisibility--computevisibilitystate--applyvisibilitystate)):
   - **2 – Direct Supervision** (EIT, or 1.11 = No)
   - **3 – Check** (Medium or High risk)
   - **4 – Peer Review** (always offered once a risk level is set; required when the Check has a "No")
   - **5 – Independent Structural Review** (1.9 = Yes and risk is not Low)
   - **6 – Team Lead: Tier 1 Reviewer Appointment & Signature** (High risk)
5. Click **Save Progress** at any time to download an HTML snapshot; reopen it later to continue.
6. When the progress bar reaches 100 % and no errors remain, click **Complete (PDF)**.


## 3. Architecture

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
| 4. Peer Review                                        | `pr`   | `#card-pr`    | `#sec4-head` / `#s4`                | `#pr-rows` | 9         | Optional. Shown but collapsed once *Risk Level* is picked         |
| 5. Independent Structural Review                      | `ir`   | `#card-ir`    | `#sec5-head` / `#s5`                | `#ir-rows` | 7         | Signature is a "sign & seal after PDF" placeholder                |
| 6. Team Lead: Tier 1 Reviewer Appointment & Signature | `fT1`  | `#card-final` | `#sec6-head` / `#s6`                | —          | —         | Assigned Type 1 Reviewer + TL signature                           |


| Risk   | Minimum Check / Review Level       |
| ------ | ---------------------------------- |
| Low    | Self-Check                         |
| Medium | Check                              |
| High   | Type 1 Independent Review Required |

Section 1 Questions:

| Question | Condition                                    | Notice                                                                                   |
| -------- | -------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 1.8      | Answer ≠ `RISK_MAP[level].sc8` (N/A ignored) | **error** — "Correction required: Not consistent with Risk Level … Expected …"           |
| 1.9      | Yes                                          | warn — POR must complete Section 3 – Check and Section 5 – Independent Structural Review |
| 1.9      | Yes and risk = Low                           | **error** — non-standard application cannot be Low risk                                  |
| 1.10     | Answer ≠ `RISK_MAP[level].sc10`              | **error** — as for 1.8                                                                   |
| 1.10     | Yes                                          | warn — complete the *High Risk Work Independent Review Record* (linked)                  |
| 1.11     | Yes and role = EIT                           | **error** — EIT requires direct supervision, expected "No"                               |
| 1.11     | No                                           | warn — POR / Direct Supervisor must complete Section 2 – Direct Supervision              |


## Appendix: Form Workflow
## Appendix: Form Workflow

```
Start
  ↓
[Work Information: title, revision, role, risk level, deliverable]
  │   risk → Minimum Check / Review Level (Low: Self-Check · Medium: Check · High: Type 1)
[Work Information: title, revision, role, risk level, deliverable]
  │   risk → Minimum Check / Review Level (Low: Self-Check · Medium: Check · High: Type 1)
  ↓
[1. Self-Check: 11 questions + POR name/date/signature]
  │   1.8 / 1.10 must match the risk level (errors block the PDF)
  │   1.9 = Yes with Low risk → error
  │   EIT with 1.11 = Yes → error
[1. Self-Check: 11 questions + POR name/date/signature]
  │   1.8 / 1.10 must match the risk level (errors block the PDF)
  │   1.9 = Yes with Low risk → error
  │   EIT with 1.11 = Yes → error
  ↓
[EIT or 1.11 = No?] ── yes → [2. Direct Supervision: 5 statements; Direct Supervisor required]
[EIT or 1.11 = No?] ── yes → [2. Direct Supervision: 5 statements; Direct Supervisor required]
  ↓
[Risk Medium or High?] ── yes → [3. Check: 10 questions, comments, "addressed?", checker signature]
[Risk Medium or High?] ── yes → [3. Check: 10 questions, comments, "addressed?", checker signature]
  ↓
[Any risk set?] ── yes → [4. Peer Review offered (optional)]
  │                        └─ any "No" in Check → Peer Review required and opened
[Any risk set?] ── yes → [4. Peer Review offered (optional)]
  │                        └─ any "No" in Check → Peer Review required and opened
  ↓
[1.9 = Yes and risk ≠ Low?] ── yes → [5. Independent Structural Review: 7 items, comments,
  │                                    "addressed?", sign & seal in the PDF]
[1.9 = Yes and risk ≠ Low?] ── yes → [5. Independent Structural Review: 7 items, comments,
  │                                    "addressed?", sign & seal in the PDF]
  ↓
[Risk High?] ── yes → [6. Team Lead: assigned Type 1 Reviewer + TL signature]
[Risk High?] ── yes → [6. Team Lead: assigned Type 1 Reviewer + TL signature]
  ↓
[Save Progress → HTML snapshot]  (any time)
[Save Progress → HTML snapshot]  (any time)
  ↓
[Complete (PDF)] requires:
  100 % progress · all required fields valid · ch/pr/ir "addressed" = Yes or N/A · no risk errors
  ├─ not ready → red labels + error toast
  └─ ready → PDF/A-3b download, unsigned blocks get digital-signature fields
[Complete (PDF)] requires:
  100 % progress · all required fields valid · ch/pr/ir "addressed" = Yes or N/A · no risk errors
  ├─ not ready → red labels + error toast
  └─ ready → PDF/A-3b download, unsigned blocks get digital-signature fields
  ↓
End
```
