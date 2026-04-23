# Purchase Order Upload App

SAPUI5 application for uploading purchase orders from `XLSX`, `XLS`, and `CSV` files into SAP.

## What It Does

- Download the provided upload template
- Browse or drag and drop a file
- Parse the file automatically and show an inline preview
- Search and filter the preview before import
- Import the parsed purchase orders through the backend upload endpoint
- Show inline success and failure results
- Open upload history in a dedicated in-app page
- Open a detail page for each history session
- Switch between light and dark mode

## Backend Endpoints

- Upload: `https://8bfa82b9-0ee4-455e-9b3b-1986c18999ef.abap-web.eu10.hana.ondemand.com:443/sap/bc/http/sap/ZHTTPS_PO_UPLOAD?sap-client=100`
- History: `https://8bfa82b9-0ee4-455e-9b3b-1986c18999ef.abap-web.eu10.hana.ondemand.com:443/sap/bc/http/sap/ZHTTPS_PO_UPLOAD?sap-client=100&action=history`

## Frontend Structure

- `webapp/view/`:
  XML views for upload, history, and history detail pages
- `webapp/controller/`:
  Controllers for page behavior, routing actions, and UI state changes
- `webapp/util/UploadService.js`:
  Upload, parsing, backend calls, and result mapping
- `webapp/util/PreviewModelBuilder.js`:
  Inline preview model generation and filtering support
- `webapp/css/style.css`:
  App styling, responsive layout, and light/dark mode styles

## Main User Flow

1. Open the upload page
2. Select or drag a supported file
3. Review the inline preview
4. Search or filter preview rows if needed
5. Click `Import`
6. Review inline processing results
7. Open `Upload History` to review previous sessions

## Notes

- The app keeps preview, results, and history inline without dialog-based flows.
- Friendly backend fields such as `userMessage`, `fixHint`, `sourceSheet`, and `sourceLine` are preferred when available.
- Theme preference is stored locally in the browser.
