# Purchase Order Management App

SAP UI5 application for uploading, previewing, creating, updating, searching, bulk-editing, and auditing purchase orders.

The app is organized around five routed pages:

- Upload workspace: parse Excel/CSV files, preview data, validate rows, upload to SAP, export failed rows.
- Upload history: inspect previous upload and bulk-edit sessions.
- History detail: review one session and navigate to the affected purchase order.
- Purchase order list: search, filter, sort, select, and bulk-edit purchase orders.
- Purchase order detail: inspect one expanded purchase order with item search and related sections.

## Application Routing

Routes are configured in [webapp/manifest.json](webapp/manifest.json).

| Route | Pattern | View | Main controller | Purpose |
| --- | --- | --- | --- | --- |
| `upload` | empty hash | `UploadPage` | `UploadPage.controller.js` | Default page for file upload, preview, validation, import, and failed-row export. |
| `history` | `history` | `HistoryPage` | `HistoryPage.controller.js` | Lists normalized upload and bulk-edit sessions. |
| `historyDetail` | `history/session/{sessionKey}` | `HistoryDetailPage` | `HistoryDetailPage.controller.js` | Shows one history session with captured field-level changes. |
| `purchaseOrders` | `purchase-orders` | `PurchaseOrdersPage` | `PurchaseOrdersPage.controller.js` | Lists purchase orders and owns the filter, sort, selection, and bulk-edit workflow. |
| `purchaseOrderDetail` | `purchase-order/{purchaseOrderId}` | `PurchaseOrderDetailPage` | `PurchaseOrderDetailPage.controller.js` | Shows one expanded purchase order and its related business sections. |

The root view [webapp/view/App.view.xml](webapp/view/App.view.xml) contains only the `sap.m.App` navigation container. UI5 routing injects routed pages into that container.

## Shared Models

[webapp/Component.js](webapp/Component.js) creates shared JSON models before routing starts.

| Model | Owner | Treatment |
| --- | --- | --- |
| default unnamed model | `manifest.json` | OData V4 model for `/sap/opu/odata4/sap/api_purchaseorder_2/srvd_a2x/sap/purchaseorder/0001/`. Used by PO list, detail, value help, and direct PATCH updates. |
| `upload` | `Component.js` | Stores selected file, parse state, preview tabs, validation issues, custom-field rows, backend results, and failed/success rows. |
| `history` | `Component.js` | Stores normalized history sessions, raw session rows, selected detail session, counters, and status messages. |
| `ui` | `Component.js` | Stores the system-derived language and theme mode used across pages. |

`Component.js` prioritizes the browser/OS language (`en` or `fr`, falling back to `en`) before the i18n bundle is created. `Component.applyThemeMode()` follows the OS color scheme, applies `sap_horizon` or `sap_horizon_dark`, and toggles the matching body CSS classes.

## Code Organization

The codebase follows a UI5 pattern where XML views describe layout, controllers manage interaction state, and utility modules hold reusable business logic.

| Layer | Main files | Responsibility |
| --- | --- | --- |
| Bootstrap | `webapp/index.html`, `webapp/manifest.json`, `webapp/Component.js` | Load UI5, configure services/routes/models, apply system language/theme, and create shared app state. |
| Views | `webapp/view/*.view.xml` | Declare SAPUI5 controls, bindings, actions, and page structure. Views should stay declarative and avoid business rules. |
| Controllers | `webapp/controller/*.controller.js` | Handle route events, user actions, JSON-model updates, busy/error states, navigation, and calls into utility modules. |
| Upload utilities | `UploadService.js`, `PreviewModelBuilder.js` | Parse files, validate rows, build previews, call upload/history endpoints, normalize results, and export templates/failed rows. |
| Bulk-edit utilities | `PurchaseOrderBulkEditHelper.js`, `PurchaseOrderUpdateService.js`, `PurchaseOrderBulkEditFieldCatalog.js` | Describe editable sections/fields, build editor rows, prepare update payloads, call OData PATCH endpoints, and decorate save results. |
| History utilities | `HistoryFormatter.js` | Normalize backend/local history records and rebuild field-level change details for the history pages. |
| Tests | `webapp/test/**` | QUnit and OPA entry points for service logic and UI smoke journeys. |

### Controller Responsibilities

Controllers intentionally keep page-specific state close to the page model:

- `UploadPage.controller.js` owns the file lifecycle: selection, drag/drop, parsing, preview search, custom-field rows, import, result display, and failed-row export.
- `HistoryPage.controller.js` owns the history list lifecycle: load, filter, counters, empty/error messages, and detail navigation.
- `HistoryDetailPage.controller.js` owns one selected history session: rebuild related change rows and route back/open affected POs.
- `PurchaseOrdersPage.controller.js` owns the PO workbench: table filters, sorting, row selection, bulk-edit drafts, target records, save orchestration, and export.
- `PurchaseOrderDetailPage.controller.js` owns the read-only detail display: expanded PO load, derived counters, supplier address, child arrays, item search, and section switching.

### Utility Responsibilities

Utility modules are where business rules live:

- `UploadService.js` is the upload boundary. Keep file parsing, template mapping, custom fields, backend upload calls, history fetches, local history fallback, and Excel/CSV export behavior there.
- `PreviewModelBuilder.js` is preview-only. It selects dynamic columns, escapes user-supplied cell values, filters preview rows, and produces HTML table fragments for the upload page.
- `HistoryFormatter.js` is history-only. It accepts inconsistent backend/local record shapes and returns normalized session rows and change entries.
- `PurchaseOrderBulkEditHelper.js` is the bulk-edit rules engine. It decides editable sections, field options, editor rows, dependent values, and user-friendly update results.
- `PurchaseOrderUpdateService.js` is the OData boundary. It owns service-root URLs, CSRF token fetches, entity-key formatting, value-help reads, expanded PO loads, and PATCH calls.
- `PurchaseOrderBulkEditFieldCatalog.js` is generated metadata. Regenerate or update the catalog when service metadata changes instead of hard-coding new field lists in controllers.

## Runtime Services

- Uploads call the ABAP HTTP endpoint `zhttps_po_upload` through `/sap/bc/http/sap/zhttps_po_upload`; the SAP client is provided by the `MY_ABAP_SYSTEM` destination.
- The local proxy target is `https://8bfa82b9-0ee4-455e-9b3b-1986c18999ef.abap.eu10.hana.ondemand.com`.
- Upload requests pass the selected file name in the `X-Filename` request header.
- Purchase order reads, detail loads, value help, and PATCH saves use the OData V4 main service configured in `manifest.json`.
- Bulk edits for upload-backed entities build the same flat payload shape consumed by `UploadService.uploadPurchaseOrders()`.

## Deploy to SAP BTP

This repository includes an MTA descriptor for Cloud Foundry deployment to the SAP BTP HTML5 Applications Repository.

Prerequisites:

- Cloud Foundry CLI installed and logged in with `cf login -a <api-endpoint>`.
- MultiApps CF plugin installed: `cf install-plugin multiapps`.
- MTA Build Tool installed: `npm install -g mbt`.
- The subaccount has the `html5-apps-repo`, `destination`, and `xsuaa` entitlements.
- Destination service destinations exist for the backend routes used by [webapp/xs-app.json](webapp/xs-app.json):
  - `MY_ABAP_SYSTEM` for `/sap/bc/http/sap/zhttps_po_upload`.
  - `ZPOS_BACKEND` for `/sap/opu/odata4/**` and `/sap/opu/odata/sap/**`.

Build and deploy:

```sh
npm run build:btp
cf deploy mta_archives/purchase-order-pfe_0.0.1.mtar
```

Or run both steps:

```sh
npm run deploy:btp
```

## Flow From Every Page

### Upload Page

File: [webapp/view/UploadPage.view.xml](webapp/view/UploadPage.view.xml)
Controller: [webapp/controller/UploadPage.controller.js](webapp/controller/UploadPage.controller.js)

1. User opens the default route or navigates back to upload.
2. User drops or browses for `.csv`, `.xlsx`, or `.xls`.
3. `UploadPage.controller.js` resets the `upload` model, stores file metadata, and calls `UploadService.parseFile()`.
4. `UploadService` detects generic CSV/XLSX versus official template workbook.
5. Parsed rows are normalized, validated, and converted into a backend payload.
6. `PreviewModelBuilder` builds preview tabs with dynamic columns, escaped HTML tables, filter options, row counts, and search state.
7. User can search preview rows and choose a target preview column.
8. User can add custom fields, which are merged into the payload before upload.
9. Import is blocked if validation has errors.
10. On import, `UploadPage.controller.js` calls `UploadService.uploadPurchaseOrders()`.
11. Backend results are normalized into success and failed rows.
12. User can export failed rows. Template uploads keep the template workbook shape; generic uploads export CSV.
13. User can navigate to purchase orders or history from the page header/actions.

### History Page

File: [webapp/view/HistoryPage.view.xml](webapp/view/HistoryPage.view.xml)
Controller: [webapp/controller/HistoryPage.controller.js](webapp/controller/HistoryPage.controller.js)

1. Route match calls `UploadService.fetchHistory()`.
2. `HistoryFormatter` normalizes backend/local rows into session-level records.
3. The `history` model stores both `rawSessions` and displayed `sessions`.
4. Search filters the displayed table by timestamp, user, file name, PO input/result, action, change summary, and message.
5. Opening a row stores `selectedSession` and navigates to `history/session/{sessionKey}`.
6. Header actions can navigate to purchase orders.

### History Detail Page

File: [webapp/view/HistoryDetailPage.view.xml](webapp/view/HistoryDetailPage.view.xml)
Controller: [webapp/controller/HistoryDetailPage.controller.js](webapp/controller/HistoryDetailPage.controller.js)

1. Route receives a synthetic `sessionKey`.
2. Controller searches `history>/rawSessions` first so detail still works after list search.
3. `HistoryFormatter.buildSessionHistory()` merges rows with the same backend session and result number.
4. The selected session shows status, totals, message, PO references, and captured field-level changes.
5. `onOpenPurchaseOrder()` navigates to the created/result PO when available, otherwise the input PO.
6. Back navigation returns through browser history or falls back to the history list route.

### Purchase Orders Page

File: [webapp/view/PurchaseOrdersPage.view.xml](webapp/view/PurchaseOrdersPage.view.xml)
Controller: [webapp/controller/PurchaseOrdersPage.controller.js](webapp/controller/PurchaseOrdersPage.controller.js)

1. Route match applies current list state and refreshes the table binding.
2. Search bar creates an OR filter across PO number, supplier, company code, purchasing org, purchasing group, and creator.
3. Adaptive filter fields come from `PurchaseOrderBulkEditFieldCatalog.PurchaseOrder_Type`, plus manually added `PurchaseOrder`.
4. Selected adaptive filters render as filter chips.
5. String filters use partial `Contains` matching.
6. Numeric and boolean filters are coerced before OData filters are built.
7. Date fields render `DatePicker` inputs with `yyyy-MM-dd` values.
8. `Edm.Date` fields use exact date equality.
9. `Edm.DateTimeOffset` fields use a full-day range from selected date at `00:00:00Z` up to the next day.
10. Sorting supports latest updated, latest created, highest PO, and lowest PO.
11. Bulk edit mode switches the table into multi-select mode and persists selection in `/bulkEdit/selectedMap` and `/bulkEdit/selectedRows`.
12. `Select Filtered Rows` requests all filtered binding contexts, not only rendered growing-table rows.
13. Bulk-edit section, field, target records, value, and draft queue are managed in the `purchaseOrders` page model.
14. Save loads each selected purchase order with expanded child sections, builds update plans, augments dependent fields, sends updates, decorates results, and appends bulk-edit history.
15. Successful save clears selection/drafts; partial failure restores drafts and shows result details.

### Purchase Order Detail Page

File: [webapp/view/PurchaseOrderDetailPage.view.xml](webapp/view/PurchaseOrderDetailPage.view.xml)
Controller: [webapp/controller/PurchaseOrderDetailPage.controller.js](webapp/controller/PurchaseOrderDetailPage.controller.js)

1. Route receives `purchaseOrderId`.
2. Controller binds `/PurchaseOrder(PurchaseOrder='...')` and expands items, schedule lines, account assignments, item notes, header notes, partners, and supplier address.
3. Custom field metadata is loaded from `UploadService.fetchAvailableCustomFields()`.
4. Controller computes supplier address display text, counters, total quantity, flattened child collections, and additional custom-field display rows.
5. Item search filters only the view model `/items` array so the loaded PO object is not mutated.
6. Section tabs switch between header, items, schedule lines, account assignments, header notes, item notes, partners, and additional fields.
7. Header actions can return to the PO list.

## Upload Data Treatment

### Supported Files

- `.csv`
- `.xlsx`
- `.xls`

### Official Template Sheets

The official workbook template is stored at [webapp/assets/Template/PO_UPLOAD_TEMPLATE.xlsx](webapp/assets/Template/PO_UPLOAD_TEMPLATE.xlsx).

Expected sheet names:

- `1 - PurchaseOrder`
- `2 - PurchaseOrderItem`
- `3 - ScheduleLine`
- `4 - AccountAssignment`
- `5 - PONote`
- `6 - ItemNote`

Template parsing expects:

- API headers on row 4.
- Business labels on row 5.
- Data rows from row 8 onward.

### Create Versus Update Grouping

- Create rows use `ID` when `Purchase Order` is empty.
- Update rows use `Purchase Order`.
- Temporary `ID` values are ignored for update grouping once a PO number exists.
- Child rows must match a header group.
- Item child rows also require matching purchase order item context.

### Payload Sections

`UploadService` maps parsed rows into:

- `headers`
- `items`
- `schedule_lines`
- `account_assign`
- `po_notes`
- `item_notes`
- optional `customFields`

Notes are also attached to OData-style nested note arrays before upload when matching header/item rows exist.

## Purchase Order Filters

The PO list filter system is treated as server-side OData filtering.

- Quick search builds one OR filter across common header fields.
- Adaptive filters build AND filters from selected field chips.
- Text/string fields use `FilterOperator.Contains`.
- Boolean fields accept `true`, `false`, `1`, `0`, `yes`, `no`, `y`, and `n`.
- Numeric fields are converted with `Number()` and ignored if invalid.
- Date fields use `DatePicker` controls.
- `Edm.DateTimeOffset` filters are converted to day ranges to make date selection useful for timestamp fields.
- Filter values are written to the JSON model before filters are rebuilt so live-change filtering does not lag.

## Bulk Edit Treatment

Bulk edit is owned by [webapp/controller/PurchaseOrdersPage.controller.js](webapp/controller/PurchaseOrdersPage.controller.js) and supported by [webapp/util/PurchaseOrderBulkEditHelper.js](webapp/util/PurchaseOrderBulkEditHelper.js), [webapp/util/PurchaseOrderUpdateService.js](webapp/util/PurchaseOrderUpdateService.js), and [webapp/util/UploadService.js](webapp/util/UploadService.js).

Supported sections:

- Header
- Items
- Schedule Lines
- Account Assignments
- Header Texts
- Item Texts

Treatment:

- Field metadata comes from the generated field catalog.
- Section selection resolves the active entity type and editable fields.
- Non-header child sections require target records.
- Header text and item text sections support editable key fields such as text object type and language.
- Draft changes are queued before save.
- Draft changes are grouped by section when saving.
- Purchase orders are loaded with expanded child entities before update plans are built.
- Helper logic augments dependent fields such as schedule quantity unit and order price unit.
- PATCH-capable updates are sent through `PurchaseOrderUpdateService.updateRecords()`.
- Upload-backed updates are converted to flat upload payload rows and sent through `UploadService.uploadPurchaseOrders()`.
- Results are decorated for the UI and successful change entries are appended to bulk-edit history.

## File-by-File Treatment

### Root and Configuration

| File | Treatment |
| --- | --- |
| [package.json](package.json) | Defines npm scripts, UI5 tooling, and the `xlsx` dependency used for workbook parsing/export. |
| [ui5.yaml](ui5.yaml) | Main UI5 build configuration. |
| [ui5-local.yaml](ui5-local.yaml) | Local run configuration. |
| [ui5-mock.yaml](ui5-mock.yaml) | Mock-server run configuration for local testing. |
| [ui5-deploy.yaml](ui5-deploy.yaml) | Deployment configuration. |
| [webapp/manifest.json](webapp/manifest.json) | App descriptor: OData data source, UI5 libraries, models, root view, routing, and Fiori inbound. |
| [webapp/xs-app.json](webapp/xs-app.json) | App router/proxy rules for deployed runtime. |
| [webapp/index.html](webapp/index.html) | UI5 bootstrap entry point for standalone launch. |

### Component, Styling, and Metadata

| File | Treatment |
| --- | --- |
| [webapp/Component.js](webapp/Component.js) | Initializes shared models, theme state, router, and upload/history defaults. |
| [webapp/css/style.css](webapp/css/style.css) | Global styling for upload panels, history tables, purchase order filters, preview HTML tables, and light/dark body classes. |
| [webapp/i18n/i18n.properties](webapp/i18n/i18n.properties) | Text bundle referenced by `manifest.json`. |
| [webapp/annotations/annotation.xml](webapp/annotations/annotation.xml) | OData annotations registered with the main service. |
| [webapp/localService/mainService/metadata.xml](webapp/localService/mainService/metadata.xml) | Local OData metadata used by tooling and as the source for generated editable field catalog content. |
| [webapp/types/customFields.d.ts](webapp/types/customFields.d.ts) | TypeScript declaration for custom-field shapes used by tooling/editor support. |

### Views

| File | Treatment |
| --- | --- |
| [webapp/view/App.view.xml](webapp/view/App.view.xml) | Root `sap.m.App` shell for router targets. |
| [webapp/view/UploadPage.view.xml](webapp/view/UploadPage.view.xml) | Upload UI: drop zone, file actions, custom fields, preview tabs, validation issues, backend results, and failed-row export actions. |
| [webapp/view/HistoryPage.view.xml](webapp/view/HistoryPage.view.xml) | History list UI with search, counters, status message, and session table. |
| [webapp/view/HistoryDetailPage.view.xml](webapp/view/HistoryDetailPage.view.xml) | Detail UI for one upload/bulk-edit session and captured change entries. |
| [webapp/view/PurchaseOrdersPage.view.xml](webapp/view/PurchaseOrdersPage.view.xml) | Purchase order list UI, always-visible filters, sort selector, table, and complete bulk-edit panel. |
| [webapp/view/PurchaseOrderDetailPage.view.xml](webapp/view/PurchaseOrderDetailPage.view.xml) | Purchase order detail UI with header summary, section tabs, item search, and expanded child data. |

### Controllers

| File | Treatment |
| --- | --- |
| [webapp/controller/UploadPage.controller.js](webapp/controller/UploadPage.controller.js) | Handles file selection, drag/drop, preview generation, custom-field rows, import gating, upload execution, result normalization into the model, failed-row export, and page navigation. |
| [webapp/controller/HistoryPage.controller.js](webapp/controller/HistoryPage.controller.js) | Fetches normalized history, stores raw/display sessions, filters the history table, opens detail route, and handles navigation actions. |
| [webapp/controller/HistoryDetailPage.controller.js](webapp/controller/HistoryDetailPage.controller.js) | Rebuilds a selected history session from raw rows, displays session details, opens the affected PO, and handles back navigation. |
| [webapp/controller/PurchaseOrdersPage.controller.js](webapp/controller/PurchaseOrdersPage.controller.js) | Owns PO list state, adaptive filters, date filter treatment, sorting, selection persistence, select-filtered-rows behavior, bulk-edit metadata loading, target record selection, draft queue, save orchestration, result decoration, and bulk-edit history append. |
| [webapp/controller/PurchaseOrderDetailPage.controller.js](webapp/controller/PurchaseOrderDetailPage.controller.js) | Loads one expanded PO, prepares summary metrics, flattens child collections, builds supplier address text, applies item search, maps additional custom fields, and handles section/navigation actions. |

### Utility Modules

| File | Treatment |
| --- | --- |
| [webapp/util/UploadService.js](webapp/util/UploadService.js) | Central upload service: reads files, loads XLSX library, parses CSV/workbooks, validates template relationships, maps template rows to payload fields, normalizes backend results, posts uploads, fetches history, persists local bulk history, fetches custom fields, builds failed-row exports, and generates template downloads. |
| [webapp/util/PreviewModelBuilder.js](webapp/util/PreviewModelBuilder.js) | Builds upload preview models: chooses visible columns from all rows, creates filter options, filters preview rows, escapes uploaded cell values, and produces HTML table content for preview tabs. |
| [webapp/util/HistoryFormatter.js](webapp/util/HistoryFormatter.js) | Normalizes raw backend/local history records, derives session keys, formats timestamps/status text, merges session rows, compares old/new values, and creates field-level change summaries. |
| [webapp/util/LanguageHeaders.js](webapp/util/LanguageHeaders.js) | Detects the active UI5/browser language and adds `Accept-Language` plus `X-User-Language` headers to custom backend requests for ABAP Cloud and SAP OData message localization. |
| [webapp/util/PurchaseOrderBulkEditFieldCatalog.js](webapp/util/PurchaseOrderBulkEditFieldCatalog.js) | Generated editable field catalog by entity type. Stores property name, label, UI input type, EDM type, max length, and nullable flag. |
| [webapp/util/PurchaseOrderBulkEditHelper.js](webapp/util/PurchaseOrderBulkEditHelper.js) | Defines editable bulk sections, filters metadata fields, injects editable note key fields, builds editor rows/records, formats field values, resolves selected section fields, decorates update results, and validates/augments dependent changes. |
| [webapp/util/PurchaseOrderUpdateService.js](webapp/util/PurchaseOrderUpdateService.js) | Handles OData-specific operations: CSRF token fetch, key formatting, expanded PO loads, distinct value-help reads, entity path construction, grouped sequential PATCH updates, and friendly update result shaping. |

### Localization Files

| File | Treatment |
| --- | --- |
| [webapp/i18n/i18n.properties](webapp/i18n/i18n.properties) | Base English text bundle and default fallback. |
| [webapp/i18n/i18n_en.properties](webapp/i18n/i18n_en.properties) | Explicit English bundle for tooling/runtime locale resolution. |
| [webapp/i18n/i18n_fr.properties](webapp/i18n/i18n_fr.properties) | French text bundle used when the browser/OS language resolves to French. |

### Tests and Generated Output

| File | Treatment |
| --- | --- |
| [webapp/test/testsuite.qunit.html](webapp/test/testsuite.qunit.html) | QUnit test suite entry. |
| [webapp/test/testsuite.qunit.js](webapp/test/testsuite.qunit.js) | Test suite registration. |
| [webapp/test/integration/opaTests.qunit.html](webapp/test/integration/opaTests.qunit.html) | OPA integration test entry. |
| [webapp/test/integration/opaTests.qunit.js](webapp/test/integration/opaTests.qunit.js) | OPA bootstrap. |
| [webapp/test/integration/FirstJourney.js](webapp/test/integration/FirstJourney.js) | First OPA journey placeholder/test flow. |
| `dist/` | Generated UI5 build output. Do not edit by hand. |
| `node_modules/` | Installed dependencies. Do not edit by hand. |

## Important Code Paths

### Parse and Preview

`UploadPage.controller.js` calls `UploadService.parseFile(file)`.

`UploadService`:

1. Validates extension.
2. Reads file as text or array buffer.
3. Loads XLSX library only when needed.
4. Parses generic rows or template sheets.
5. Normalizes row headers and values.
6. Validates grouping and child relationship rules.
7. Builds backend payload.
8. Builds preview through `PreviewModelBuilder`.

### Import

`UploadPage.controller.js` blocks import when validation has errors, merges custom fields into the parsed payload, then calls `UploadService.uploadPurchaseOrders(payload, fileName)`.

`UploadService.uploadPurchaseOrders()`:

1. Verifies payload has rows.
2. Attaches OData-style note arrays where possible.
3. Posts JSON to the upload endpoint.
4. Normalizes backend row results.
5. Returns totals and display-ready rows.

### Failed-Row Export

Upload results keep both the original parsed rows and backend result metadata. Export logic matches backend failures back to payload/template source rows, then exports either:

- a template-shaped workbook when the source was the official template, or
- a CSV when the source was generic.

### Purchase Order List Filtering

`PurchaseOrdersPage.controller.js` builds filters in `_buildFilters()`.

Treatment:

1. Read quick search string.
2. Build OR filter for common header fields.
3. Read adaptive filter chips.
4. Normalize each value.
5. Convert booleans/numbers safely.
6. Convert `Edm.DateTimeOffset` into a day-range filter.
7. Use `Contains` for strings and `EQ` for exact fields.
8. Apply filters and sorters to the table binding.
9. Recompute visible count and refresh target record options for bulk edit.

### Bulk Edit Save

`PurchaseOrdersPage.controller.js` orchestrates save:

1. Validate selected purchase orders.
2. Validate queued draft changes.
3. Validate target record selection when required.
4. Load each selected PO for bulk edit.
5. Build record-level update plans per selected section.
6. Add dependent values and detect missing dependencies.
7. Split PATCH updates from upload-backed updates.
8. Save updates through `PurchaseOrderUpdateService` and/or `UploadService`.
9. Decorate result rows.
10. Append bulk-edit history when successful change entries exist.
11. Clear or restore drafts depending on success/failure.

### Purchase Order Detail Load

`PurchaseOrderDetailPage.controller.js` loads:

- `_PurchaseOrderItem`
- `_PurchaseOrderScheduleLineTP`
- `_PurOrdAccountAssignment`
- `_PurchaseOrderItemNote`
- `_PurchaseOrderNote`
- `_PurchaseOrderPartner`
- `_SupplierAddress`

The controller then prepares view-only arrays and counters instead of mutating the OData response during user search/filter actions.

## Local Commands

| Command | Treatment |
| --- | --- |
| `npm run start` | Start in FLP mode. |
| `npm run start-local` | Start with local UI5 configuration. |
| `npm run start-mock` | Start with mock-server configuration. |
| `npm run start-noflp` | Start directly from `/index.html`. |
| `npm run build` | Build into `dist`. |
| `npm run int-test` | Start the OPA integration test entry point. |
| `npm run deploy` | Build and deploy with `ui5-deploy.yaml`. |
| `npm run deploy-test` | Build and deploy in test mode. |
| `npm run undeploy` | Build and undeploy with `ui5-deploy.yaml`. |

## Development Notes

- `dist/` is generated build output.
- The app uses UI5 XML views plus controller-owned JSON state.
- Keep comments focused on business rules, integration boundaries, data-shape conversions, and non-obvious SAP/UI5 behavior.
- Do not add comments that only restate a variable assignment or control property.
- Keep OData-specific URL/key logic in `PurchaseOrderUpdateService`.
- Keep upload parsing/export/backend normalization in `UploadService`.
- Keep bulk-edit record shaping and dependency logic in `PurchaseOrderBulkEditHelper`.
- Keep preview-only table shaping in `PreviewModelBuilder`.
- Prefer adding fields to the generated field catalog rather than hard-coding UI fields in controllers.
- Run `npm run build` before handing off changes.

## Localization and Theme Notes

- Supported UI languages are `en` and `fr`.
- `Component.js` reads `navigator.languages` first, then falls back to individual browser language fields.
- Unsupported languages fall back to English.
- The selected language is applied through `sap/base/i18n/Localization.setLanguage()` before the component models are initialized.
- The selected language is also mirrored to the `<html lang="...">` attribute and the `ui>/language` model property.
- Custom backend calls merge `LanguageHeaders.getCurrentLanguageHeaders()` into existing headers so ABAP Cloud receives `Accept-Language` and `X-User-Language`.
- Theme follows the OS/browser `prefers-color-scheme` setting and updates when that media query changes.
