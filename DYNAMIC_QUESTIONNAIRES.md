# Dynamic questionnaires

The admin portal manages JSON questionnaire definitions at **Admin → Questionnaires**. Owners can edit visible copy on an active questionnaire, or use **Copy as draft** / **Add questionnaire** to prepare a separate draft. Saving a draft does not affect clients; **Make active** publishes it for its visa audience and makes the previously active questionnaire inactive.

**Create questionnaire** and **Copy as draft** save the new draft immediately and add it to the questionnaire list. A saved copy can be copied again, and remains available after refreshing or leaving the editor. Subsequent **Save changes** updates that draft. If creation fails, the error is shown without switching to an unsaved copy; the creation dialog stays open for retry.

## Stages

| Stage | Stored status | Meaning |
| --- | --- | --- |
| **Active** | `active` | What clients see for that visa audience (one per audience). |
| **Inactive** | `archived` | Was active once and has since been replaced. **Reactivate** (list “⋯” menu or editor) makes it active again. |
| **Draft** | `draft` | Created or copied but never made active. **Make active** publishes it. |

Only the labels changed; the stored status values are the same as before, so no data migration is needed.

## Storage and lifecycle

- Editable definitions live in Firestore collection `questionnaireDefinitions`.
- Every successful create/update also writes an immutable copy to `questionnaireDefinitionRevisions`.
- Submitted applications store `questionnaireDefinitionRef` (`id`, `revision`, and display `version`) so the exact historical JSON can be identified after later edits or deletion.
- `active` definitions are live and readable by authenticated clients. `draft` definitions are shown as **Test** questionnaires in the owner-facing editor and remain server/admin-only. Archived definitions stay out of the editor while their immutable revision history remains available.
- Publishing a Test definition keeps the client-facing active selection unambiguous: the server archives the previous live definition for the same audience and snapshots both revisions.
- Browser writes are denied by Firestore rules. Mutations go through the signed admin-session API and Firebase Admin SDK.

The client portal repository's `firestore.rules` is the authoritative combined ruleset for the shared Firebase project because it contains both client resource-access rules and questionnaire rules. Deploy shared-project Firestore rules from `plylegal-client-portal`; do not deploy the admin portal rules file independently.

## Client behavior

The client loads the active definition for the application visa type and, for temporary-work applications, subclass context. A managed page replaces a registered client page whose route exactly matches `page.route`. Routes are therefore existing page slots; adding an entirely new URL still requires a client release.

The JSON owns rendering, required-field validation, conditional visibility, saved section, review wording, and final completion checks for each overridden page. A definition revision change invalidates the previous completion stamp and requires that page to be reviewed again. Submission performs a fresh Firestore lookup and fails closed if the current definition cannot be verified.

## Minimal schema example

```json
{
  "id": "temporary-work-482-v1",
  "visaType": "temporary-work",
  "visaContexts": ["482"],
  "title": "482 questionnaire",
  "version": "1.0.0",
  "status": "active",
  "schemaVersion": 1,
  "revision": 0,
  "pages": [
    {
      "id": "character",
      "route": "/intake/temporary-work/all-applicants/character",
      "title": "Character",
      "sectionKey": "temporary_work_character",
      "scope": "shared",
      "order": 10,
      "completionKey": "temporary-work/all-applicants/character",
      "questions": [
        {
          "id": "has_charge",
          "answerKey": "has_charge",
          "label": "Has any applicant ever been charged with an offence?",
          "type": "yesNo",
          "required": true,
          "options": [
            { "value": "yes", "label": "Yes" },
            { "value": "no", "label": "No" }
          ]
        },
        {
          "id": "charge_details",
          "answerKey": "charge_details",
          "label": "Give details",
          "type": "textarea",
          "required": true,
          "visibleIf": [
            { "field": "has_charge", "op": "equals", "value": "yes" }
          ],
          "clearWhenHidden": true
        }
      ]
    }
  ]
}
```

Supported question types are `text`, `textarea`, `radio`, `select`, `checkbox`, `dateParts`, and `yesNo`. `repeater` remains reserved for developer-supplied components and cannot be activated from the global builder. Supported condition operators are `equals`, `notEquals`, `in`, `notIn`, `exists`, and `notExists`.

The editor allows the owner to change questionnaire structure, wording, options and rules in a draft before making it active. Built-in client pages continue to protect their existing answer keys, fields and validation so saved answers remain readable; their supported wording and option labels can be edited directly. Adding a previously absent help text or placeholder converts that page to the dynamic renderer so the new copy is actually displayed.

Definitions override registered client page slots; they do not create new URLs or own the client navigation. **Add page** is available only when the selected visa flow has an unused registered page route. Removing a managed built-in page restores that built-in client page rather than removing the step from the journey.

## Promoted (certified) built-in pages — full builder control

Built-in pages start on the legacy renderer (`metadata.renderer: "legacy"`): the client shows
its hand-written page; wording edits and question removal are supported. A page is **promoted** once its route
is listed in a certified-routes list (for temporary work: `TEMPORARY_WORK_CERTIFIED_ROUTES` in
`src/lib/questionnaireBuiltInTemporaryWorkDynamic.js`) after the Client Portal parity suite
proves it renders and saves identically (`plylegal-client-portal/e2e/questionnaire-dynamic-parity.spec.js`).

- The built-in catalog marks promoted pages `metadata.dynamicParity: "certified"` without a renderer.
- Saved definitions are migrated on load/save (`migrateLegacyQuestionnaireDefinition`): a legacy
  page whose baseline is certified adopts the certified structure, keeps administrator-edited
  wording, and becomes fully editable. Make it active to publish it.
- Everything is then editable: add/remove/reorder questions, types, required, options,
  conditions (including `anyOf` groups), repeating lists (table + pop-up or inline cards),
  popup sections (`metadata.group` on fields), half-width pairs (`metadata.width`).
- Removing a question hides it from clients; stored answers are preserved.
- Behaviour that lived in page code is expressed as data via parity rules
  (`src/lib/questionnaireDynamicParity.js`): profile prefill, defaults, date formats, storage
  adapters (`metadata.answerLayout`), option sources (`applicantIds`).

See the workspace `AGENTS.md` for the certification procedure.

## Headings and explanatory text

Use **Add content here** between questions to add a Question, a **Heading** or **Explanatory text**.
Headings and text are stored as items in the page's `questions` array:

```json
{ "id": "details-family_name-heading", "type": "heading", "label": "Personal Information" }
{ "id": "paragraph-12", "type": "paragraph", "label": "Enter names exactly as shown in your passport." }
```

They show to clients in exactly that position, may have a `visibleIf` rule, and never collect answers
(no `answerKey`, `required`, `options` or validation; they are not counted as questions). Older dynamic
pages that repeated `metadata.group` on each question are converted automatically when opened or saved;
answer keys and stored answers are unchanged. Locked legacy pages keep their original structure.

## Follow-up questions (new layout)

A follow-up is an ordinary question with a `visibleIf` rule on an earlier answer; the definition stays a
flat ordered list (page `questions`, or a repeater's `metadata.fields` for its Add/Edit popup). In the new
builder layout the canvas shows a short summary under the question that reveals them ("If “Yes” → Other
Names"); the pencil on that question, or on a choice question's **Add follow-up question**, opens one
dialog with the question, a branch per answer and every follow-up, including record popup fields and
follow-ups of follow-ups. From there administrators add a follow-up for an answer, choose which answers
show it (one answer saves `equals`, several save `in`; any further rules are kept), reorder within an
answer, change a popup field's answer type, and delete. New follow-ups are inserted directly after the
questions their trigger already reveals. The tree is built by `src/lib/questionnaireConditionalBranches.js`.
Legacy pages open the same dialog for wording edits and question removal. The classic layout is unchanged.

## Deleting questions

Every question, including built-in defaults on legacy pages, can be removed. Each question card has a trash button next to
its pencil, and the question editor and follow-up dialog have **Delete**. A confirmation names the question
and explains that it disappears for future clients while answers clients have already saved are kept (the
client never deletes stored keys a page no longer manages, `preserveUnmanagedAnswers`). The question goes
together with its follow-ups, which the confirmation lists. If any other display rule (on this page, a popup
field or another page, including `anyOf` groups) reads its answer, deletion is blocked and the confirmation
names those items. Page `metadata.prefill` rules and repeater table columns for the removed answers are
removed, and the confirmation lists them. Removing the final field in a popup removes that list in the same confirmation. Empty pages remain empty and allow Continue; they never restore the built-in questions. Logic: `src/lib/questionnaireQuestionDeletion.js`.

Removal is separate from dynamic-renderer certification. The server records original descriptors in `metadata.removedQuestions` (and answer keys in `removedAnswerKeys`) on the page or repeater. Save, reload, catalog migration and publication retain those removals. Other structural edits to uncertified pages remain protected. The client uses `questionnaires/removals.js`, `useQuestionnaireForm` and `QuestionnaireForm` to hide removed legacy fields and ignore only their validation errors; remaining form controls keep their original implementation. Completion and review use the remaining definition questions. Saved answers are retained, including nested popup and member data.

Local proof: run `node scripts/export-question-removal-fixture.mjs` in the admin repo, then `npx playwright test -c playwright.parity.config.mjs e2e/questionnaire-question-removal.spec.js --workers=1` in the client with its localStorage server on port 5015. No live Firebase writes are needed.

## Builder sidebar (matches the Client Portal)

The builder sidebar lists sections as the client sidebar does: the client's navigation labels
(e.g. "Other Names", not the page heading "Main Applicant's Other Details"), its order and grouping
(by default: Getting Started, Included Applicants, Main Applicant with Other Family after Contact Details, Spouse/Partner,
Child, then All Applicants and the other route groups), and one running step number over the numbered items,
so there are no gaps. Pages hidden from the new layout, and Other Family member template pages (which the
client lists without numbers), take no number. The number on the right is the page's client-facing question
count. Labels come from `src/lib/questionnaireNavigation.js`, which mirrors
`plylegal-client-portal/src/lib/routes.js` (a unit test compares the two when both repos are present); update
both together. Page headings are unchanged. A page whose route the client does not list keeps its heading as
its label, and an optional `page.metadata.navigationTitle` overrides the label. Saved definitions need no migration.

Sections can be reordered directly in the sidebar with drag and drop or the move arrows, within their existing
group. On a standard questionnaire, the first move saves `navigation: { mode: "ordered", sectionOrder: [...] }`
using stable template routes, and updates `page.order`. The client applies that order to its sidebar and
Next/Previous routes for each person; Included Applicants Continue opens the new first section. Standard groups,
fallback pages, progress, submission requirements and stored answers are preserved. Workflow steps stay fixed.
Legacy section order can be changed without dynamic-renderer certification; the answer structure remains protected.
The shared sorting logic is mirrored in admin `questionnaireSectionOrder.js` and client `questionnaires/sectionOrder.js`.

Local proof: with the client's localStorage server on port 5015, run
`npx playwright test -c playwright.parity.config.mjs e2e/questionnaire-section-order.spec.js --workers=2`.
The test exports fixtures from the sibling admin repository using `scripts/export-section-order-fixtures.mjs`.

## Custom structure (definition-driven navigation)

A questionnaire can own its sidebar instead of using the Client Portal's hard-coded route tables:
`navigation: { mode: "definition", groups: [...] }`. See "Flexible structure" in the workspace `AGENTS.md` for the
data model, the client/admin files involved and the end-to-end proof. In short:

- **Add section** creates a brand-new section with its own title under any group (including Main Applicant), with
  generated, collision-free `id` / `route` / `sectionKey` / `completionKey` that never change when the title does.
  It always uses the dynamic renderer. Shipped Client Portal pages can still be added from the same dialog.
- **Who this questionnaire covers** (structure panel) includes or excludes groups and orders them. Excluded groups
  keep their sections and every saved answer; clients simply stop seeing, counting or being blocked by them.
- Sidebar groups and sections, questions on a page and the fields of a repeater all reorder by drag and drop, with
  move-earlier / move-later buttons as the keyboard fallback. The order is stored in the definition
  (`navigation.groups`, `page.order`, array order).
- `completeAdminQuestionnairePages` no longer pads these definitions with the built-in fallback pages.

## Client preview (builder)

**Client preview** in the builder header opens a large modal dialog containing the real Client Portal
in an iframe. The editor keeps its full width behind the dialog. Close it with the close button,
Escape, or the backdrop to return to editing. Desktop/mobile controls resize the preview inside
the dialog. It is not an
imitation: the client renders the same layout, sidebar (`DefinitionNavigation`), dynamic renderer,
legacy pages (with `QuestionnaireCopyProvider` wording/removal), validation, repeaters, progress and
Previous/Continue. It shows the builder's **in-memory** definition, so saving or making the
questionnaire active is not required.

- The preview sends the current definition over `postMessage` after verifying the message origin
  and sender window. Messages carry the definition, navigation, reset, location and invalid
  state; definitions and credentials are never placed in URLs.
- The iframe starts at `/preview/bootstrap?token=…`. The admin API
  `POST /api/questionnaire-definitions/preview-session` requires a signed-in **super admin**
  (`canAccessQuestionnaireBuilder`) and mints a 15-minute token signed with
  `PREVIEW_TOKEN_SECRET`. The client verifies it in `/api/preview/session` before activating.
- Sample applicants (main, spouse, two children where the groups are included, and one Other
  Family member) are fictional. The **Preview as** selector and the selected builder section
  choose the applicant; child template routes expand per child. Preview answers are kept per
  person and **Reset preview answers** reseeds them.
- Compatible builder edits preserve unsaved form answers and open popup fields; newly added
  fields receive their defaults. Reset still clears the sample answers. Reopening the preview
  verifies a fresh session and discards the previous visa context, definition and answers.
- Isolation is enforced at the store/service boundary, not by hiding buttons:
  `lib/adapters/effective.js` routes every adapter call to an in-memory preview adapter while the
  runtime is active; `draftStore`/`applicationsStore`/`appDataStore` and the CRM helpers return
  “skipped”; a fetch guard blocks CRM, upload, dependant and remote-definition calls. Submission
  updates only the synthetic preview application.
- Invalid edits never replace the last valid preview: the admin validates before sending and the
  dialog shows “Awaiting a valid update”; the client also rejects malformed definitions/messages.
  Both portals check options, follow-ups and nested repeater fields with matching validators.
- Preview never falls back to the published definition (or a published legacy page) for a route
  the builder did not send. Code-owned workflow pages (start, Included Applicants, Other Family
  index, submit) keep their real UI.

Environment (both apps):

| Variable | App | Purpose |
| --- | --- | --- |
| `PREVIEW_TOKEN_SECRET` | admin + client | Shared secret that signs/verifies preview sessions (also used by WorkDrive document previews in the client). Development falls back to a local-only default; production must set it. |
| `NEXT_PUBLIC_CLIENT_PORTAL_URL` | admin | Client Portal origin, e.g. `http://localhost:5000`. |

Code: admin `lib/questionnairePreviewAdmin.js`, `lib/questionnairePreviewToken.server.js`,
`components/admin/QuestionnaireClientPreview.jsx`; client `lib/questionnairePreview/*`,
`components/questionnaire/PreviewSessionProvider.jsx`, `app/preview/bootstrap`, `app/api/preview/session`.
Tests: admin `src/lib/questionnairePreviewAdmin.test.mjs`; client
`src/lib/questionnairePreview/__tests__/preview.node.test.js` and
`e2e/questionnaire-client-preview.spec.js` (local mode; set `PLAYWRIGHT_SERVER_COMMAND` when `pnpm`
is unavailable, e.g. `PLAYWRIGHT_SERVER_COMMAND="npx next dev --webpack -p 5000"`).
