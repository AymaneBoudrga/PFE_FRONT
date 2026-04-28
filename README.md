# Purchase Order Management App

SAP UI5 application for uploading, reviewing, and maintaining purchase orders. The app has three connected work areas: Excel/CSV upload, purchase order list/detail maintenance, and upload history inspection.

## Runtime Services

- The upload flow calls the ABAP HTTP service `zhttps_po_upload` through the same-origin `/sap/bc/http/sap/zhttps_po_upload?sap-client=100` proxy route. The proxy targets `https://8bfa82b9-0ee4-455e-9b3b-1986c18999ef.abap.eu10.hana.ondemand.com` to avoid browser CORS failures.
- Upload requests pass `sap-client=100` in the service URL and the selected filename in the `X-Filename` request header.
- Purchase order list, detail, value help, and bulk edit saves use the OData main service configured in `webapp/manifest.json`.
- `webapp/Component.js` creates the shared named models `upload`, `history`, and `ui` so upload progress, history results, and shell UI state are not recreated between route changes.

## Upload Flow

- Supported local file types are `.csv`, `.xlsx`, and `.xls`.
- Template workbooks are read from these exact sheet names:
  - `1 - PurchaseOrder`
  - `2 - PurchaseOrderItem`
  - `3 - ScheduleLine`
  - `4 - AccountAssignment`
  - `5 - PONote`
  - `6 - ItemNote`
- Template parsing expects API field names on row 4, business labels on row 5, and data rows from row 8 onward.
- Create mode groups rows by `ID` when `Purchase Order` is empty. Update mode groups rows by `Purchase Order`; temporary `ID` values are ignored after grouping.
- Child sheet rows must match a header row. Item-related sheets also require a matching purchase order item.
- `webapp/util/PreviewModelBuilder.js` turns parsed rows into the preview table model, including visible columns, row state, search text, and escaped HTML for safe template previews.
- Failed-row export keeps the workbook template shape when the original upload used the template format. Generic CSV uploads are exported back as CSV.

## Purchase Order List Filters

- The filter bar is always shown directly above the purchase order table, even when bulk edit is closed.
- Users first choose filter fields, then the selected filters are added to the interface with value inputs.
- Available filter fields come from `webapp/util/PurchaseOrderBulkEditFieldCatalog.js` for `PurchaseOrder_Type`, with `PurchaseOrder` added manually for the technical PO number.
- Text fields with `Edm.String` use `Contains`. Dates, numbers, booleans, and select/value-help fields use exact `EQ` filtering.
- The visible-row counter is recalculated after filtering and after table binding updates.

## Bulk Edit

- Bulk edit controls are visible only after bulk edit is enabled. The table switches to multi-select mode while bulk edit is active.
- Supported modification sections are Header, Items, Schedule Lines, Account Assignments, Header Texts, and Item Texts.
- Editable fields are generated from `metadata.xml` into `webapp/util/PurchaseOrderBulkEditFieldCatalog.js`, so the UI can show labels, input type, EDM type, maximum length, and nullability without parsing XML in the browser.
- Select fields load distinct value options lazily from the selected purchase orders, which keeps the initial bulk edit panel light.
- Non-header sections require target records. The target list is rebuilt from the currently loaded purchase orders and their expanded child collections.
- Draft changes are queued before saving. The queued table supports editing an existing draft change and removing it.
- Successful saves reset only the draft input state, then reload the selected purchase orders so the available sections and target records stay usable without closing bulk edit.
- PATCH requests are grouped and sent sequentially per purchase order. This avoids backend conflicts when more than one field is changed for the same PO.
- Dependent-field handling is kept in the bulk helper: schedule quantity changes include `PurchaseOrderQuantityUnit`, and `NetPriceQuantity` changes check `OrderPriceUnit` so the backend receives the related unit context.

## History Flow

- Upload history is fetched through `UploadService.fetchHistory()`.
- `webapp/util/HistoryFormatter.js` normalizes raw backend entries into upload sessions, user-facing status text, changed-field summaries, and per-record details.
- History detail routes rebuild one selected session from `history>/rawSessions`, then merge entries with the same `sessionId` and `resultNo` so one backend result is shown as one detail record.
- The history list search filters on upload name, status, user, object type, and message text.

## Key Files

- `webapp/controller/UploadPage.controller.js` owns file selection, drag/drop events, preview creation, import gating, result rendering, and failed-row export.
- `webapp/util/UploadService.js` owns workbook/CSV parsing, template validation, upload HTTP calls, history fetches, and failed-row export data.
- `webapp/controller/PurchaseOrdersPage.controller.js` owns the PO table, always-visible filter bar, selection persistence, bulk edit draft queue, edit/remove draft actions, and save orchestration.
- `webapp/util/PurchaseOrderUpdateService.js` owns OData key formatting, expanded PO loading, value-help reads, and sequential grouped PATCH updates.
- `webapp/util/PurchaseOrderBulkEditHelper.js` maps selected sections/records/fields into concrete OData update operations and validates dependent values.
- `webapp/controller/PurchaseOrderDetailPage.controller.js` loads one expanded purchase order and prepares supplier address text, item metrics, and item search.
- `webapp/controller/HistoryPage.controller.js` loads and filters previous upload sessions.
- `webapp/controller/HistoryDetailPage.controller.js` rebuilds one session detail view from normalized history data.
- `webapp/view/PurchaseOrdersPage.view.xml` contains the always-visible filters, purchase order table, and bulk edit panel.
- `webapp/view/UploadPage.view.xml` contains the upload workspace, preview table, status panels, and results table.
- `webapp/localService/mainService/metadata.xml` is the source metadata used to derive editable PO fields and child entity relationships.

## Local Commands

- `npm run start`: start the app in FLP mode.
- `npm run start-local`: start the app with local configuration.
- `npm run start-mock`: start the app with the mock server.
- `npm run start-noflp`: start the app without FLP.
- `npm run build`: build the application into `dist`.
- `npm run int-test`: start the integration test entry point.

## Current Build Note

The project currently has `webapp/i18n/i18n.properties` but no `webapp/i18n/i18n_en.properties`. UI5 build can warn about the missing English fallback bundle; the app still builds with the base bundle.
