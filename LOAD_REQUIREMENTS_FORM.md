# DE Load Requirements Form — User Guide

**Form:** [`Load_Requirements_Form.html`](sites/de/SiteAssets/html/Load_Requirements_Form.html) · **Form revision:** 1.1

---

## 1. What is this form?

The **Load Requirements Form** records a high-level assessment of a new customer load on a distribution feeder. It is linked to a DESRT request and produces a PDF record.

As you fill it in, the form:

- **works out the estimated peak demand** from the customer's CEC load and customer type;
- **compares it with the feeder's available capacity** and tells you when the request must go to Distribution Planning;
- **checks every field** before it creates the PDF, and takes you to anything that is missing.

You do **not** need to install anything. Open the page in a web browser (Microsoft Edge or Google Chrome is recommended).

---

## 2. The short version

1. Choose the stage at the top: **Unconfirmed** or **Confirmed**.
2. Paste the **DESRT link** of the request.
3. Fill in the feeder and customer information.
4. Answer the two **Distribution Planning** questions.
5. Outline the potential scope of each requirement. Paste screenshots where they help.
6. Fill in the **Sign-off**, then click **Complete (PDF)**. To stop and continue later, click **Download draft (.html)**.

The page also has a folded **How to fill this in** panel with the same steps.

---

## 3. Stages

| Stage           | Use it when                          | What changes                                                                       |
| --------------- | ------------------------------------ | ---------------------------------------------------------------------------------- |
| **Unconfirmed** | The load is not confirmed yet.       | Sign-off asks for the completed date and name only.                                |
| **Confirmed**   | The customer has confirmed the load. | Sign-off adds a **Signature and seal** box. The form is valid for up to 18 months. |

In both stages, the review **does not reserve** circuit capacity. The **Use & Limitations** panel at the top lists the rules for the chosen stage.

---

## 4. Filling in the form

### 4.1 Project details

| Field                          | Notes                                                                                                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **DESRT link**                 | Open the request in DESRT, copy the whole address from the browser bar, and paste it here. The form checks it is a DESRT request link and shows it as `DESRT: <number>`. |
| **Project name / address**     | Used in the file names.                                                                                                                                                  |
| **Feeder ID**                  | For example `CSQ 12F411`.                                                                                                                                                |
| **Target in-service date**     | A date in the past is allowed but shown with a warning.                                                                                                                  |
| **Peak demand** (kVA)          | Feeder peak demand at the target in-service date.                                                                                                                        |
| **Technical limit** (kVA)      | Must be more than 0. The **Feeder Load Forecast** link in Use & Limitations has this and the peak demand.                                                                |
| **Customer CEC load** (kW)     | Must be more than 0.                                                                                                                                                     |
| **Customer type**              | Sets the demand factor (see below).                                                                                                                                      |
| **Demand factor**              | Filled in and locked by the customer type. Choose **Other** to type your own (more than 0, at most 1).                                                                   |
| **Estimated peak demand** (kW) | Calculated: CEC load × demand factor.                                                                                                                                    |

**Demand factors by customer type:** Residential 0.4 · Commercial 0.5 · Industrial 0.9 · BCH Fast Chargers – Urban 0.5 · BCH Fast Chargers – Rural 0.3 · External Fast Chargers 0.5 · Other (enter your own).

### 4.2 Distribution Planning involvement

Answer both Yes/No questions:

- Is a new switchgear required?
- Are feeder level topology changes required?

The form shows **Send to Planning for review** when either answer is **Yes**, or when the estimated peak demand is over the available capacity. The alert lists each reason.

**How the capacity check works:** the estimated peak demand (kW) is converted to kVA at a power factor of 0.98, then compared with the available capacity, which is **Technical limit − Peak demand**.

> Example: technical limit 5000 kVA and peak demand 3000 kVA leave 2000 kVA. An estimated peak demand of 1962 kW is 2002 kVA, so the alert shows. 1960 kW is exactly 2000 kVA, so it does not.

### 4.3 Requirements

For each row, outline the potential scope, notes or dependencies:

- Protection Requirements
- UD/URD Line Modifications
- Civil Work Requirements
- Feeder topology modifications (shown only when "Are feeder level topology changes required?" is **Yes**)

Use **Additional requirements not noted above** for anything else, such as outage mitigations or constructability.

**Screenshots:** press **Ctrl + V** in any of these boxes. Images over 5 MB are refused. Large screenshots are shrunk to at most 1400 px and saved as JPEG, so drafts stay small.

### 4.4 Appendices

Below the form you can add appendices, each with a title and a rich-text body. Appendices are **saved in the draft but not included in the PDF**.

### 4.5 Sign-off

Enter the **Completed date** (a future date is allowed but shown with a warning) and **Completed by**. In the Confirmed stage, sign and seal in the **Signature and seal** box, or leave it empty: the PDF then gets a digital signature field that can be signed later in Adobe Acrobat.

---

## 5. Saving and finishing

### Download draft (.html)

Saves a copy of the page with everything you have entered, named like `Project_Unconfirmed_Load_Requirements_2026-12-20.html`. You can change the name before it downloads. **Open the saved file in your browser to continue later.** The form stores nothing online.

### Unsaved work

While you have changes that are not in a downloaded draft, the browser asks before you leave or close the page. The form also keeps those changes in this browser, on this computer. When you open the form again, a banner offers to **Restore work** or **Discard** it. Downloading a draft or resetting the form removes the kept copy; **Complete (PDF)** does not, because the PDF can't be edited.

### Complete (PDF)

Checks every required field first. If something is missing or wrong, a notice lists each problem as a link: click one to jump to that field. When everything is valid, a PDF with the same name pattern downloads.

### Reset form

Clears everything after you confirm.

---

## 6. Troubleshooting

| Problem                                     | What to do                                                                                          |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The DESRT link is marked wrong              | Copy the whole address of the request from the browser bar in DESRT and paste it again.             |
| I can't type in Demand factor               | It is set by the customer type. Choose **Other** to enter your own.                                 |
| "The PDF tools couldn't load…"              | Check your network connection, then click **Complete (PDF)** again. Your entries are kept.          |
| The PDF downloaded without signature fields | The signature tool couldn't load. Check your network connection and click **Complete (PDF)** again. |
| A pasted image is refused                   | It is over 5 MB. Paste a smaller screenshot.                                                        |
| "Your work isn't being kept"                | The form is too large for the browser to keep. Click **Download draft (.html)** to save your work.  |

---

## Appendix — Notes for developers

The form is a single HTML file with no build step, organised like the Check Review Form:

| #   | Part                   | Purpose                                                                                                                                                                                                                                                                |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Configuration          | `REVISION`, `PUBLISHED`, `STAGES`, `POWER_FACTOR`, `CONFIG` (Use & Limitations, `DEMAND_FACTORS`, `PROJECT_FIELDS`, `SIGNOFF_FIELDS`, `REQUIREMENTS`, `PLANNING_PANEL`, `DESRT_URL`, `IMAGE_MAX_SIZE`, `PASTED_IMAGE`), `CDN` (URL + SRI pairs) and `HYDROSHARE_FILES` |
| 2   | DOM + asset helpers    | `getById`, script loading (HydroShare copy first, then jsDelivr with SRI), `readBlobAsDataUrl`, `compressPastedImage`, `downloadBlob`                                                                                                                                  |
| 3   | Sanitization           | DOMPurify when loaded, allowlist fallback                                                                                                                                                                                                                              |
| 4   | `HtmlBuilder`          | Builds all markup with DOM calls                                                                                                                                                                                                                                       |
| 5   | `Toast` + `AppModal`   | Notices, and the confirm / prompt dialog                                                                                                                                                                                                                               |
| 6   | `LoadRequirementsForm` | Stage, rich editors, DESRT link, field validation, `capacityStatus()`, PDF export (pdfmake + pdf-lib signature field), snapshots                                                                                                                                       |
| 7   | Boot                   | Builds the markup (unless restored from a snapshot) and starts                                                                                                                                                                                                         |

**To add or change a field**, edit `CONFIG.PROJECT_FIELDS` or `SIGNOFF_FIELDS`; the comment above `PROJECT_FIELDS` lists every option (`kind`, `unit`, `required`, `min`, `max`, `positive`, `warnIf`, `example`, `showValid`). **To change demand factors**, edit `CONFIG.DEMAND_FACTORS`. **To add a requirement row**, add it to `CONFIG.REQUIREMENTS` (use `showWhen` to tie it to a Planning question). Bump `REVISION` and `PUBLISHED` when the form changes.

**Tests:** `sites/de/SiteAssets/js/Load_Requirements_Form.test.js` (unit, jsdom) and `e2e/load-requirements-form.spec.js` (Playwright: load, validation links, Planning alert threshold, draft round trip, unsaved work, pasted-image compression). See [CONTRIBUTING.md](CONTRIBUTING.md).
