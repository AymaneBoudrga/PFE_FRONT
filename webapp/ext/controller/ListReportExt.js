/**
 * @fileoverview  PO Mass Upload — List Report Extension  v6.3 (COMPLETE FIX)
 * @path          webapp/ext/controller/ListReportExt.controller.js
 * 
 * Upload  : accepts .xlsx and .csv files, parsed with SheetJS library
 * Download: serves PO_Template.xlsx from webapp/assets/Template/
 */
sap.ui.define([
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/m/Dialog",
    "sap/m/Button",
    "sap/m/VBox",
    "sap/m/HBox",
    "sap/m/Text",
    "sap/m/Label",
    "sap/m/ObjectStatus",
    "sap/m/BusyDialog",
    "sap/m/Panel",
    "sap/m/List",
    "sap/m/StandardListItem",
    "sap/m/ProgressIndicator",
    "sap/m/ScrollContainer",
    "sap/m/Table",
    "sap/m/Column",
    "sap/m/ColumnListItem",
    "sap/ui/model/json/JSONModel",
        "sap/m/SearchField",        // ADD THIS
    "sap/m/Toolbar",            // ADD THIS
    "sap/m/ToolbarSpacer",      // ADD THIS
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",      // ADD THIS
    "sap/ui/model/FilterOperator"
], function (
    MessageBox, MessageToast,
    Dialog, Button, VBox, HBox, Text, Label, ObjectStatus, BusyDialog,
    Panel, List, StandardListItem, ProgressIndicator,
    ScrollContainer, MTable, Column, ColumnListItem, JSONModel
) {
    "use strict";

    // ═══════════════════════════════════════════════════════════════
    // CONFIGURATION
    // ═══════════════════════════════════════════════════════════════

    var TEMPLATE_FILENAME = "PO_Template.xlsx";
    var TEMPLATE_PATH = "assets/Template/PO_Template.xlsx";

    var COLUMN_MAP = {
        "Purchase Order": "PurchaseOrder",
        "Company Code": "CompanyCode",
        "Purchasing Org": "PurchasingOrganization",
        "Purchasing Group": "PurchasingGroup",
        "Vendor": "Supplier",
        "Document Date": "PurchaseOrderDate",
        "Currency": "DocumentCurrency",
        "PO Type": "PurchaseOrderType",
        "Payment Terms": "PaymentTerms",
        "Incoterms": "IncotermsClassification",
        "Item Number": "PurchaseOrderItem",
        "Material": "Material",
        "Short Text": "PurchaseOrderItemText",
        "Plant": "Plant",
        "Storage Location": "StorageLocation",
        "Quantity": "OrderQuantity",
        "UoM": "PurchaseOrderItemUnit",
        "Net Price": "NetPriceAmount",
        "Price Unit": "NetPriceQuantity",
        "Delivery Date": "ScheduleLineDeliveryDate",
        "Account Assignment": "AccountAssignmentCategory",
        "Cost Center": "CostCenter",
        "GL Account": "GLAccount"
    };

    var MANDATORY_COLUMNS = ["Company Code", "Vendor"];
    var NUMERIC_FIELDS = ["OrderQuantity", "NetPriceAmount", "NetPriceQuantity", "PurchaseOrderItem"];
    var DATE_FIELDS = ["PurchaseOrderDate", "ScheduleLineDeliveryDate"];
    var BATCH_GROUP_ID = "poMassUploadBatch";
    var PREVIEW_MAX_ROWS = 50;

    // ═══════════════════════════════════════════════════════════════
    // MODULE STATE
    // ═══════════════════════════════════════════════════════════════
    var _oBusyDlg = null;
    var _oProgressDlg = null;
    var _oDragRegistered = false;

    // ═══════════════════════════════════════════════════════════════
    // LOGGING
    // ═══════════════════════════════════════════════════════════════
    var _P = "[UniversAP PO Upload] ";
    function _log(m, d) { d !== undefined ? console.log(_P + m, d) : console.log(_P + m); }
    function _warn(m, d) { d !== undefined ? console.warn(_P + m, d) : console.warn(_P + m); }
    function _err(m, d) { d !== undefined ? console.error(_P + m, d) : console.error(_P + m); }

    // ═══════════════════════════════════════════════════════════════
    // HELPER FUNCTIONS (CLOSURES)
    // ═══════════════════════════════════════════════════════════════
    var _oBusyDlg = null;

    function _showBusy(oView, sText) {
        // If no view, fallback to a global busy dialog (or ignore)
        if (!oView) {
            console.warn("No view provided for busy dialog");
            return;
        }

        // Create a BusyDialog only once and reuse it
        if (!_oBusyDlg) {
            _oBusyDlg = new sap.m.BusyDialog({
                title: "Please wait",
                text: sText || "Loading..."
            });
        } else {
            _oBusyDlg.setText(sText || "Loading...");
        }

        // Attach to the view's lifecycle to avoid memory leaks
        if (oView && oView.addDependent) {
            oView.addDependent(_oBusyDlg);
        }

        _oBusyDlg.open();
    }

    function _hideBusy() {
        if (_oBusyDlg && typeof _oBusyDlg.isOpen === "function" && _oBusyDlg.isOpen()) {
            _oBusyDlg.close();
        }
    }
    function _stripMeta(oRec) {
        var o = Object.assign({}, oRec);
        ["_operationType", "_excelRow"].forEach(function (k) { delete o[k]; });
        Object.keys(o).forEach(function (k) { if (o[k] === "") { delete o[k]; } });
        return o;
    }

    function _parseDate(v) {
        if (!v) { return null; }
        var p = new Date(v);
        return isNaN(p.getTime()) ? null : p;
    }

    function _formatDate(v) {
        var d = _parseDate(v);
        if (!d) { return ""; }
        return d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0");
    }

    function _openProgressDlg(oView, iTotal) {
        if (_oProgressDlg) {
            try { _oProgressDlg.destroy(); } catch (e) { }
            _oProgressDlg = null;
        }
        var oBar = new ProgressIndicator({
            id: "__uPoProgress", percentValue: 0,
            displayValue: "0 / " + iTotal, showValue: true,
            state: "Information", width: "100%"
        });
        var oTxt = new Text({ id: "__uPoProgressTxt", text: "Starting…" });
        _oProgressDlg = new Dialog({
            title: "Uploading Records", contentWidth: "380px",
            content: [new VBox({ items: [oTxt, new VBox({ height: "10px" }), oBar] })],
            endButton: new Button({ text: "Hide", press: function () { _oProgressDlg.close(); } })
        });
        if (oView) { oView.addDependent(_oProgressDlg); }
        _oProgressDlg.open();
    }

    function _updateProgress(iDone, iTotal, sMsg) {
        var oBar = sap.ui.getCore().byId("__uPoProgress");
        var oTxt = sap.ui.getCore().byId("__uPoProgressTxt");
        if (oBar) {
            var pct = Math.round((iDone / iTotal) * 100);
            oBar.setPercentValue(pct);
            oBar.setDisplayValue(iDone + " / " + iTotal);
            oBar.setState(pct === 100 ? "Success" : "Information");
        }
        if (oTxt && sMsg) { oTxt.setText(sMsg); }
    }

    function _closeProgressDlg() {
        if (!_oProgressDlg) { return; }
        if (_oProgressDlg.isOpen()) { _oProgressDlg.close(); }
        setTimeout(function () {
            if (_oProgressDlg) { _oProgressDlg.destroy(); _oProgressDlg = null; }
        }, 350);
    }

    // ═══════════════════════════════════════════════════════════════
    // CSV PARSER
    // ═══════════════════════════════════════════════════════════════

    function _parseCsvLine(sLine) {
        var aFields = [], sCur = "", bInQ = false;
        for (var i = 0; i < sLine.length; i++) {
            var ch = sLine[i];
            if (ch === '"') {
                if (bInQ && sLine[i + 1] === '"') { sCur += '"'; i++; }
                else { bInQ = !bInQ; }
            } else if (ch === "," && !bInQ) {
                aFields.push(sCur); sCur = "";
            } else {
                sCur += ch;
            }
        }
        aFields.push(sCur);
        return aFields;
    }

    function _parseCsv(sText) {
        var aLines = sText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
        while (aLines.length && !aLines[aLines.length - 1].trim()) { aLines.pop(); }

        if (aLines.length < 2) {
            throw new Error("File has fewer than 2 rows (need at least 1 header + 1 data row).");
        }

        var aHeaders = _parseCsvLine(aLines[0]).map(function (h) { return h.trim(); });
        _log("CSV headers: " + aHeaders.join(", "));

        var aRows = [];
        for (var i = 1; i < aLines.length; i++) {
            if (!aLines[i].trim()) { continue; }
            var aVals = _parseCsvLine(aLines[i]);
            var oRow = {};
            var bEmpty = true;
            aHeaders.forEach(function (sHdr, idx) {
                var v = (aVals[idx] !== undefined ? aVals[idx] : "").trim();
                oRow[sHdr] = v;
                if (v) { bEmpty = false; }
            });
            if (!bEmpty) { aRows.push(oRow); }
        }
        _log("CSV rows parsed: " + aRows.length);
        return aRows;
    }

    // ═══════════════════════════════════════════════════════════════
    // EXCEL LIBRARY LOADER
    // ═══════════════════════════════════════════════════════════════

    /**
  * Dynamically loads SheetJS library from CDN with timeout
  */
    function _loadXlsxLibrary() {
        return new Promise(function (resolve, reject) {
            if (window.XLSX) {
                _log("SheetJS already loaded");
                resolve(window.XLSX);
                return;
            }

            _log("Loading SheetJS library...");

            // Set a global timeout
            var bTimedOut = false;
            var iTimeoutId = setTimeout(function () {
                bTimedOut = true;
                reject(new Error("Timeout loading SheetJS library (8s). Check internet connection or CSP settings."));
            }, 8000);

            var aCdns = [
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
            ];

            var iCurrent = 0;

            function tryNextCdn() {
                if (bTimedOut) return;

                if (iCurrent >= aCdns.length) {
                    clearTimeout(iTimeoutId);
                    reject(new Error("Failed to load SheetJS from all CDNs"));
                    return;
                }

                var sUrl = aCdns[iCurrent++];
                _log("Trying CDN: " + sUrl);

                var oScript = document.createElement("script");
                oScript.src = sUrl;
                oScript.async = true;

                oScript.onload = function () {
                    if (bTimedOut) return;

                    if (window.XLSX) {
                        clearTimeout(iTimeoutId);
                        _log("SheetJS loaded from " + sUrl);
                        resolve(window.XLSX);
                    } else {
                        if (oScript.parentNode) document.head.removeChild(oScript);
                        tryNextCdn();
                    }
                };

                oScript.onerror = function () {
                    if (bTimedOut) return;
                    if (oScript.parentNode) document.head.removeChild(oScript);
                    tryNextCdn();
                };

                document.head.appendChild(oScript);
            }

            tryNextCdn();
        });
    }
 function _parseExcel(oFile) {
    return new Promise(function(resolve, reject) {
        var oReader = new FileReader();
        oReader.onload = function(e) {
            try {
                var data = new Uint8Array(e.target.result);
                var workbook = XLSX.read(data, { type: 'array' });

                // Find the correct sheet
                var sheetName = "PO Data";
                var sheet = workbook.Sheets[sheetName];
                if (!sheet) {
                    var foundSheet = workbook.SheetNames.find(function(name) {
                        return name.toLowerCase().includes("po") && name.toLowerCase().includes("data");
                    });
                    sheetName = foundSheet || workbook.SheetNames[0];
                    sheet = workbook.Sheets[sheetName];
                    _log("Using sheet: " + sheetName);
                }

                // Get raw data as array of arrays
                var rawData = XLSX.utils.sheet_to_json(sheet, {
                    header: 1,
                    defval: "",
                    raw: false
                });

                _log("Total rows in sheet: " + rawData.length);

                if (!rawData || rawData.length < 2) {
                    reject(new Error("Excel file appears to be empty or has too few rows."));
                    return;
                }

                // ── SMART HEADER DETECTION ──────────────────────────────
                // Scan rows 0-9 to find which row has the most non-empty cells.
                // That is almost certainly the true header row.
                var headerRowIndex = 0;
                var maxNonEmpty = 0;
                var scanLimit = Math.min(10, rawData.length);

                for (var r = 0; r < scanLimit; r++) {
                    var row = rawData[r];
                    if (!row) continue;
                    var nonEmpty = row.filter(function(c) {
                        return c !== null && c !== undefined && String(c).trim() !== "";
                    }).length;
                    if (nonEmpty > maxNonEmpty) {
                        maxNonEmpty = nonEmpty;
                        headerRowIndex = r;
                    }
                }

                _log("Detected header row index: " + headerRowIndex + " (" + maxNonEmpty + " columns)");

                // Extract headers from detected row
                var headerRow = rawData[headerRowIndex];
                var aHeaders = [];
                var aHeaderColIndices = []; // track which column indices have real headers

                for (var i = 0; i < headerRow.length; i++) {
                    var cell = headerRow[i];
                    if (cell && typeof cell === 'object') {
                        cell = cell.v || cell.w || "";
                    }
                    var sHeader = cell ? String(cell).trim() : "";
                    if (sHeader) {
                        aHeaders.push(sHeader);
                        aHeaderColIndices.push(i);
                    }
                }

                if (aHeaders.length === 0) {
                    reject(new Error("Could not detect any column headers in the first 10 rows."));
                    return;
                }

                _log("Headers detected: " + aHeaders.length);
                _log("First 10: " + aHeaders.slice(0, 10).join(", "));

                // ── SMART DATA ROW DETECTION ────────────────────────────
                // Skip any rows immediately after the header that look like
                // metadata (e.g. "HI", "HEADER (55 fields)", section markers).
                // A "metadata row" is one where EVERY non-empty cell is either:
                //   - Very short (≤ 10 chars), OR
                //   - Matches a known marker pattern
                var MARKER_RE = /^(HI|H|I|header|item|\*.*fields.*)/i;

                function isMetaRow(row) {
                    var nonEmptyCells = aHeaderColIndices.map(function(ci) {
                        return row[ci] !== undefined ? String(row[ci]).trim() : "";
                    }).filter(function(v) { return v !== ""; });

                    if (nonEmptyCells.length === 0) return true; // blank row → skip

                    // If every non-empty cell matches the marker pattern → metadata
                    return nonEmptyCells.every(function(v) {
                        return MARKER_RE.test(v) || v.length <= 4;
                    });
                }

                var dataStartIndex = headerRowIndex + 1;
                while (dataStartIndex < rawData.length && isMetaRow(rawData[dataStartIndex])) {
                    _log("Skipping metadata row " + dataStartIndex + ": " +
                        aHeaderColIndices.slice(0, 5).map(function(ci) {
                            return rawData[dataStartIndex][ci];
                        }).join(", "));
                    dataStartIndex++;
                }

                _log("Data starts at row index: " + dataStartIndex);

                // ── EXTRACT DATA ROWS ───────────────────────────────────
                var aDataRows = [];

                for (var i = dataStartIndex; i < rawData.length; i++) {
                    var row = rawData[i];
                    if (!row || row.length === 0) continue;

                    var cleanRow = [];
                    var bEmpty = true;

                    for (var j = 0; j < aHeaderColIndices.length; j++) {
                        var ci = aHeaderColIndices[j];
                        var cellValue = row[ci];

                        if (cellValue && typeof cellValue === 'object') {
                            cellValue = cellValue.v || cellValue.w || "";
                        }

                        var sVal = (cellValue !== undefined && cellValue !== null)
                            ? String(cellValue).trim()
                            : "";

                        cleanRow.push(sVal);
                        if (sVal !== "") bEmpty = false;
                    }

                    if (!bEmpty) {
                        aDataRows.push(cleanRow);
                    }
                }

                _log("Data rows extracted: " + aDataRows.length);

                if (aDataRows.length === 0) {
                    reject(new Error(
                        "No data rows found after row " + (dataStartIndex + 1) + ".\n" +
                        "Headers were detected in row " + (headerRowIndex + 1) + ".\n" +
                        "Please ensure your data rows are filled in below the header."
                    ));
                    return;
                }

                // Return [headers, ...dataRows]
                var result = [aHeaders].concat(aDataRows);
                _log("Total result rows (incl. header): " + result.length);
                resolve(result);

            } catch (err) {
                _err("Excel parse error", err);
                reject(err);
            }
        };

        oReader.onerror = function() {
            reject(new Error("Failed to read the Excel file."));
        };

        oReader.readAsArrayBuffer(oFile);
    });
}
    // ═══════════════════════════════════════════════════════════════
    // DOWNLOAD HELPERS
    // ═══════════════════════════════════════════════════════════════

    function _buildTemplateUrl() {
        var sNamespacePath = "com/universap/po/purchaseorderpfe/" + TEMPLATE_PATH;
        var sUrl = sap.ui.require.toUrl(sNamespacePath);

        _log("Template URL: " + sUrl);

        if (!sUrl || sUrl === sNamespacePath) {
            var sBaseUrl = window.location.href.split('/').slice(0, -1).join('/');
            sUrl = sBaseUrl + "/" + TEMPLATE_PATH;
            _log("Template URL (fallback): " + sUrl);
        }

        return sUrl;
    }

    function _downloadFile(sUrl, sFilename) {
        _log("Downloading from: " + sUrl);
        MessageToast.show("Starting download...", { duration: 2000 });

        fetch(sUrl, { method: 'GET', credentials: 'same-origin' })
            .then(function (response) {
                if (!response.ok) {
                    throw new Error("HTTP " + response.status);
                }
                return response.blob();
            })
            .then(function (blob) {
                var blobUrl = window.URL.createObjectURL(blob);
                var oLink = document.createElement("a");
                oLink.href = blobUrl;
                oLink.download = sFilename;
                oLink.style.display = "none";
                document.body.appendChild(oLink);
                oLink.click();

                setTimeout(function () {
                    document.body.removeChild(oLink);
                    window.URL.revokeObjectURL(blobUrl);
                }, 100);

                MessageToast.show("Template downloaded successfully");
            })
            .catch(function (error) {
                _err("Download failed", error);
                _downloadFallback(sUrl, sFilename, error.message);
            });
    }

    function _downloadFallback(sUrl, sFilename, sErrorMsg) {
        _warn("Using fallback download");
        var oLink = document.createElement("a");
        oLink.href = sUrl;
        oLink.download = sFilename;
        oLink.target = "_blank";
        oLink.style.display = "none";
        document.body.appendChild(oLink);

        try {
            oLink.click();
            MessageToast.show("Download initiated (check new tab)");
        } catch (e) {
            MessageBox.error("Download failed: " + (sErrorMsg || e.message) + "\n\nURL: " + sUrl);
        } finally {
            document.body.removeChild(oLink);
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // DRAG AND DROP
    // ═══════════════════════════════════════════════════════════════

    function _registerDragDrop(oView, oController) {
        if (_oDragRegistered) { return; }
        _oDragRegistered = true;

        document.body.addEventListener("dragover", function (e) {
            e.preventDefault();
            document.body.classList.add("universap-drop-active");
        });

        document.body.addEventListener("dragleave", function (e) {
            if (!document.body.contains(e.relatedTarget)) {
                document.body.classList.remove("universap-drop-active");
            }
        });

        document.body.addEventListener("drop", function (e) {
            e.preventDefault();
            document.body.classList.remove("universap-drop-active");

            var oFile = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (!oFile) { return; }

            var sExt = oFile.name.split(".").pop().toLowerCase();
            if (["csv", "xlsx", "xls"].indexOf(sExt) === -1) {
                MessageToast.show("Only .csv, .xlsx, or .xls files are accepted.");
                return;
            }

            _showBusy(oView, "Reading '" + oFile.name + "'…");

            if (sExt === "csv") {
                var oReader = new FileReader();
                oReader.onload = function (e) {
                    _hideBusy();
                    try {
                        var aRaw = _parseCsv(e.target.result);
                        _showVisualizationDialog(aRaw, oFile.name, oView, false, oController);
                    } catch (oErr) {
                        MessageBox.error("CSV parse failed:\n\n" + oErr.message);
                    }
                };
                oReader.readAsText(oFile, "UTF-8");
            } else {
                _loadXlsxLibrary().then(function () {
                    return _parseExcel(oFile);
                }).then(function (aRaw) {
                    _hideBusy();
                    _showVisualizationDialog(aRaw, oFile.name, oView, true, oController);
                }).catch(function (err) {
                    _hideBusy();
                    MessageBox.error("Excel parse failed:\n\n" + err.message);
                });
            }
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // VISUALIZATION DIALOG
    // ═══════════════════════════════════════════════════════════════

 function _showVisualizationDialog(aRaw, sFileName, oView, bIsExcel, oController) {
    if (!aRaw || aRaw.length < 2) {
        MessageBox.warning("No data rows found in the file.");
        return;
    }

    var aHeaders = aRaw[0];
    var aDataRows = aRaw.slice(1);

    if (!aHeaders || aHeaders.length === 0) {
        MessageBox.error("No column headers found.");
        return;
    }

    // Build array of objects for downstream processing
    var aData = [];
    for (var i = 0; i < aDataRows.length; i++) {
        var oRow = {};
        for (var j = 0; j < aHeaders.length; j++) {
            oRow[aHeaders[j]] = aDataRows[i][j] !== undefined ? aDataRows[i][j] : "";
        }
        aData.push(oRow);
    }

    _log("Visualization: " + aData.length + " rows, " + aHeaders.length + " columns");

    // ── BUILD HTML TABLE STRING ──────────────────────────────────────
    function _escHtml(s) {
        if (s === null || s === undefined) return "";
        return String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function _buildTableHtml(aFilteredData) {
        var sb = [];
        sb.push('<table id="universap-preview-tbl" style="border-collapse:collapse;white-space:nowrap;font-size:13px;font-family:\'72\',Arial,sans-serif;">');

        // Header row
        sb.push('<thead><tr style="background:#0070f2;color:#fff;position:sticky;top:0;z-index:2;">');
        for (var h = 0; h < aHeaders.length; h++) {
            sb.push('<th style="padding:6px 10px;border:1px solid #005cbf;text-align:left;min-width:100px;max-width:200px;overflow:hidden;text-overflow:ellipsis;" title="' + _escHtml(aHeaders[h]) + '">' + _escHtml(aHeaders[h]) + '</th>');
        }
        sb.push('</tr></thead>');

        // Data rows
        sb.push('<tbody>');
        for (var r = 0; r < aFilteredData.length; r++) {
            var row = aFilteredData[r];
            var bg = r % 2 === 0 ? "#fff" : "#f5f6f7";
            sb.push('<tr style="background:' + bg + ';" onmouseover="this.style.background=\'#e8f4ff\'" onmouseout="this.style.background=\'' + bg + '\'">');
            for (var c = 0; c < aHeaders.length; c++) {
                var val = row[aHeaders[c]] !== undefined ? row[aHeaders[c]] : "";
                var display = String(val).length > 40 ? String(val).slice(0, 40) + "…" : String(val);
                sb.push('<td style="padding:5px 10px;border:1px solid #e0e0e0;max-width:200px;overflow:hidden;text-overflow:ellipsis;" title="' + _escHtml(val) + '">' + _escHtml(display) + '</td>');
            }
            sb.push('</tr>');
        }

        if (aFilteredData.length === 0) {
            sb.push('<tr><td colspan="' + aHeaders.length + '" style="padding:20px;text-align:center;color:#888;">No matching records found.</td></tr>');
        }

        sb.push('</tbody></table>');
        return sb.join("");
    }

    // Unique ID for the HTML control content div
    var sHtmlId = "universap-preview-html-" + Date.now();
    var sWrapperId = "universap-preview-wrapper-" + Date.now();
    var sCounterId = "universap-preview-counter-" + Date.now();

    var oHtmlControl = new sap.ui.core.HTML({
        id: sHtmlId + "-ctrl",
        content: '<div id="' + sWrapperId + '" style="width:100%;height:100%;overflow:auto;"><div id="' + sCounterId + '" style="padding:6px 0;font-size:12px;color:#555;font-weight:bold;">Total: ' + aData.length + ' rows</div>' + _buildTableHtml(aData) + '</div>',
        preferDOM: true,
        sanitizeContent: false
    });

    // ── SEARCH BAR ───────────────────────────────────────────────────
    var oSearchField = new sap.m.SearchField({
        placeholder: "Search across all columns...",
        width: "320px",
        liveChange: function(oEvent) {
            var sValue = oEvent.getParameter("newValue").toLowerCase().trim();
            var aFiltered = sValue
                ? aData.filter(function(oRow) {
                    return aHeaders.some(function(h) {
                        var v = oRow[h];
                        return v !== undefined && String(v).toLowerCase().indexOf(sValue) !== -1;
                    });
                })
                : aData;

            // Re-render the table content
            var oWrapper = document.getElementById(sWrapperId);
            if (oWrapper) {
                var oCounter = document.getElementById(sCounterId);
                if (oCounter) {
                    oCounter.textContent = "Showing: " + aFiltered.length + " / " + aData.length + " rows" + (sValue ? ' (filtered by "' + sValue + '")' : "");
                }
                // Replace table only (keep counter)
                var oOldTable = document.getElementById("universap-preview-tbl");
                if (oOldTable) {
                    var div = document.createElement("div");
                    div.innerHTML = _buildTableHtml(aFiltered);
                    oOldTable.parentNode.replaceChild(div.firstChild, oOldTable);
                }
            }
        }
    });

    // ── EXPORT CSV ───────────────────────────────────────────────────
    function _exportToCSV(aExportData, aExportHeaders, sName) {
        var aLines = [];
        aLines.push(aExportHeaders.map(function(h) {
            return '"' + String(h).replace(/"/g, '""') + '"';
        }).join(","));
        aExportData.forEach(function(oRow) {
            aLines.push(aExportHeaders.map(function(h) {
                var v = oRow[h] !== undefined ? oRow[h] : "";
                return '"' + String(v).replace(/"/g, '""') + '"';
            }).join(","));
        });
        var sCSV = aLines.join("\n");
        var blob = new Blob(["\uFEFF" + sCSV], { type: "text/csv;charset=utf-8;" });
        var url = URL.createObjectURL(blob);
        var a = document.createElement("a");
        a.href = url;
        a.download = sName.replace(/\.(xlsx|xls)$/i, "") + "_export.csv";
        document.body.appendChild(a);
        a.click();
        setTimeout(function() { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
        MessageToast.show("CSV exported successfully");
    }

    // ── SUMMARY BAR ──────────────────────────────────────────────────
    var oSummary = new sap.m.HBox({
        justifyContent: "SpaceBetween",
        alignItems: "Center",
        width: "100%",
        items: [
            new sap.m.VBox({ items: [
                new sap.m.Label({ text: "File", design: "Bold" }),
                new sap.m.Text({ text: sFileName })
            ]}),
            new sap.m.VBox({ items: [
                new sap.m.Label({ text: "Records", design: "Bold" }),
                new sap.m.ObjectStatus({ text: String(aData.length), state: "Success", icon: "sap-icon://accept" })
            ]}),
            new sap.m.VBox({ items: [
                new sap.m.Label({ text: "Type", design: "Bold" }),
                new sap.m.ObjectStatus({ text: bIsExcel ? "Excel" : "CSV", state: "Information" })
            ]}),
            new sap.m.VBox({ items: [
                new sap.m.Label({ text: "Columns", design: "Bold" }),
                new sap.m.Text({ text: String(aHeaders.length) })
            ]})
        ]
    });

    // ── TOOLBAR ──────────────────────────────────────────────────────
    var oToolbar = new sap.m.Toolbar({
        content: [
            new sap.m.Title({ text: "Data Preview" }),
            new sap.m.ToolbarSpacer(),
            oSearchField,
            new sap.m.ToolbarSpacer(),
            new sap.m.Button({
                icon: "sap-icon://download",
                text: "Export CSV",
                type: "Emphasized",
                press: function() { _exportToCSV(aData, aHeaders, sFileName); }
            })
        ]
    });

    // ── DIALOG ───────────────────────────────────────────────────────
    var oDialog = new sap.m.Dialog({
        title: "Data Preview: " + sFileName + " (" + aData.length + " rows, " + aHeaders.length + " cols)",
        contentWidth: "95%",
        contentHeight: "600px",
        resizable: true,
        draggable: true,
        verticalScrolling: false,
        horizontalScrolling: false,
        content: [
            new sap.m.VBox({
                width: "100%",
                height: "100%",
                items: [
                    oSummary,
                    new sap.m.VBox({ height: "8px" }),
                    oToolbar,
                    // Scrollable container for the HTML table
                    new sap.ui.core.HTML({
                        content: '<div style="width:100%;height:460px;overflow:auto;border:1px solid #e0e0e0;margin-top:4px;" id="' + sWrapperId + '"><div id="' + sCounterId + '" style="padding:6px 8px;font-size:12px;color:#555;font-weight:bold;background:#fafafa;border-bottom:1px solid #e0e0e0;position:sticky;top:0;z-index:1;">Total: ' + aData.length + ' rows | ' + aHeaders.length + ' columns</div>' + _buildTableHtml(aData) + '</div>',
                        preferDOM: true,
                        sanitizeContent: false
                    })
                ]
            })
        ],
        buttons: [
            new sap.m.Button({
                type: "Emphasized",
                text: "Proceed to Mapping",
                press: function() {
                    oDialog.close();
                    _onRowsParsed(aData, sFileName, oView, oController);
                }
            }),
            new sap.m.Button({
                text: "Cancel",
                press: function() { oDialog.close(); }
            })
        ],
        afterClose: function() { oDialog.destroy(); }
    });

    if (oView && oView.addDependent) {
        oView.addDependent(oDialog);
    }

    oDialog.open();
}
    // ═══════════════════════════════════════════════════════════════
    // ROW MAPPING AND PROCESSING
    // ═══════════════════════════════════════════════════════════════

    function _onRowsParsed(aRaw, sFileName, oView, oController) {
        if (!aRaw || !aRaw.length) {
            MessageBox.warning("No data to process.");
            return;
        }

        var aHeaders = Object.keys(aRaw[0]);
        var aMissing = MANDATORY_COLUMNS.filter(function (c) {
            return aHeaders.indexOf(c) === -1;
        });

        if (aMissing.length) {
            MessageBox.error(
                "Missing mandatory column(s):\n\n  • " + aMissing.join("\n  • ") +
                "\n\nFound columns:\n  " + aHeaders.join(", ")
            );
            return;
        }

        var aKnown = Object.keys(COLUMN_MAP);
        var aUnknown = aHeaders.filter(function (h) { return aKnown.indexOf(h) === -1; });

        var fnProceed = function () {
            var oResult = _mapRows(aRaw);
            _openPreviewDialog(oResult, sFileName, oView, oController);
        };

        if (aUnknown.length) {
            MessageBox.warning(
                "Unknown column(s) will be ignored:\n\n  • " + aUnknown.join("\n  • ") + "\n\nContinue?",
                {
                    actions: [MessageBox.Action.OK, MessageBox.Action.CANCEL],
                    onClose: function (s) { if (s === MessageBox.Action.OK) { fnProceed(); } }
                }
            );
        } else {
            fnProceed();
        }
    }

    function _mapRows(aRaw) {
        var aRecords = [], aWarnings = [], iSkipped = 0, aSeenPOs = {};

        aRaw.forEach(function (oRow, i) {
            var iRow = i + 2;
            var bOK = MANDATORY_COLUMNS.every(function (c) {
                return oRow[c] && String(oRow[c]).trim();
            });

            if (!bOK) {
                iSkipped++;
                aWarnings.push("Row " + iRow + ": skipped — missing mandatory fields");
                return;
            }

            var oRec = {};
            Object.keys(COLUMN_MAP).forEach(function (sCol) {
                var v = oRow[sCol];
                oRec[COLUMN_MAP[sCol]] = (v !== undefined && v !== null) ? String(v).trim() : "";
            });

            DATE_FIELDS.forEach(function (f) {
                if (oRec[f]) {
                    var s = _formatDate(oRec[f]);
                    if (!s) {
                        aWarnings.push("Row " + iRow + ": '" + f + "' invalid date");
                        oRec[f] = "";
                    } else { oRec[f] = s; }
                }
            });

            NUMERIC_FIELDS.forEach(function (f) {
                if (oRec[f] !== "") {
                    var n = parseFloat(oRec[f].replace(/,/g, ""));
                    if (isNaN(n)) {
                        aWarnings.push("Row " + iRow + ": '" + f + "' not numeric");
                        oRec[f] = "";
                    } else { oRec[f] = String(n); }
                }
            });

            var sPO = oRec.PurchaseOrder;
            if (sPO) {
                if (aSeenPOs[sPO]) {
                    aWarnings.push("Row " + iRow + ": PO '" + sPO + "' duplicate");
                }
                aSeenPOs[sPO] = true;
            }

            oRec._operationType = sPO ? "UPDATE" : "CREATE";
            oRec._excelRow = iRow;
            aRecords.push(oRec);
        });

        _log("Mapped: " + aRecords.length + " records, " + iSkipped + " skipped");
        return { records: aRecords, skipped: iSkipped, warnings: aWarnings };
    }

    function _openPreviewDialog(oResult, sFileName, oView, oController) {
        var aRec = oResult.records;
        var iCreates = aRec.filter(function (r) { return r._operationType === "CREATE"; }).length;
        var iUpdates = aRec.length - iCreates;

        var oSummary = new HBox({
            wrap: "Wrap",
            justifyContent: "SpaceBetween",
            width: "100%",
            items: [
                new VBox({ items: [new Label({ text: "File" }), new Text({ text: sFileName })] }),
                new VBox({ items: [new Label({ text: "Valid" }), new ObjectStatus({ text: String(aRec.length), state: "Success" })] }),
                new VBox({ items: [new Label({ text: "Skipped" }), new ObjectStatus({ text: String(oResult.skipped), state: "Warning" })] }),
                new VBox({ items: [new Label({ text: "CREATE" }), new ObjectStatus({ text: String(iCreates), state: "Information" })] }),
                new VBox({ items: [new Label({ text: "UPDATE" }), new ObjectStatus({ text: String(iUpdates), state: iUpdates ? "Warning" : "None" })] })
            ]
        });

        var aCols = ["Row", "Operation", "PO Number", "Company Code", "Vendor", "Doc Date", "Currency", "PO Type"];
        var oTable = new MTable({
            alternateRowColors: true,
            columns: aCols.map(function (s) {
                return new Column({
                    header: new Label({ text: s, design: "Bold" }),
                    demandPopin: true,
                    minScreenWidth: "Tablet"
                });
            })
        });

        aRec.slice(0, PREVIEW_MAX_ROWS).forEach(function (r) {
            oTable.addItem(new ColumnListItem({
                cells: [
                    new Text({ text: String(r._excelRow) }),
                    new ObjectStatus({ text: r._operationType, state: r._operationType === "CREATE" ? "Success" : "Warning" }),
                    new Text({ text: r.PurchaseOrder || "—" }),
                    new Text({ text: r.CompanyCode || "—" }),
                    new Text({ text: r.Supplier || "—" }),
                    new Text({ text: r.PurchaseOrderDate || "—" }),
                    new Text({ text: r.DocumentCurrency || "—" }),
                    new Text({ text: r.PurchaseOrderType || "—" })
                ]
            }));
        });

        var aContent = [
            oSummary,
            new ScrollContainer({ height: "260px", vertical: true, content: [oTable] })
        ];

        if (aRec.length > PREVIEW_MAX_ROWS) {
            aContent.push(new Text({
                text: "Showing first " + PREVIEW_MAX_ROWS + " of " + aRec.length + " rows.",
                wrapping: true
            }));
        }

        if (oResult.warnings && oResult.warnings.length) {
            var oWL = new List({ showNoData: false });
            oResult.warnings.forEach(function (w) {
                oWL.addItem(new StandardListItem({ title: w, icon: "sap-icon://warning" }));
            });
            aContent.push(new Panel({
                expandable: true,
                expanded: false,
                headerText: "⚠ " + oResult.warnings.length + " Warning(s)",
                content: [oWL]
            }));
        }

        var oDialog = new Dialog({
            title: "Preview & Confirm Upload",
            contentWidth: "700px",
            stretch: sap.ui.Device.system.phone,
            content: [new VBox({ items: aContent, width: "100%" })],
            beginButton: new Button({
                type: "Emphasized",
                text: "Upload " + aRec.length + " Record(s)",
                enabled: aRec.length > 0,
                press: function () {
                    oDialog.close();
                    _sendBatch(aRec, oView, oController);
                }
            }),
            endButton: new Button({
                text: "Cancel",
                press: function () { oDialog.close(); }
            }),
            afterClose: function () { oDialog.destroy(); }
        });

        if (oView) { oView.addDependent(oDialog); }
        oDialog.open();
    }

    function _sendBatch(aRecords, oView, oController) {
        // Get model from view or controller
        var oModel = null;
        if (oView) {
            oModel = oView.getModel();
        } else if (oController && oController.getModel) {
            oModel = oController.getModel();
        }

        if (!oModel) {
            MessageBox.error("Could not access OData model");
            return;
        }

        var aCreates = aRecords.filter(function (r) { return r._operationType === "CREATE"; });
        var aUpdates = aRecords.filter(function (r) { return r._operationType === "UPDATE"; });
        var iTotal = aRecords.length;
        var iDone = 0;
        var aFailed = [];

        _openProgressDlg(oView, iTotal);
        var aPromises = [];

        if (aCreates.length) {
            var oLB = oModel.bindList("/PurchaseOrder", null, [], [], { $$updateGroupId: BATCH_GROUP_ID });
            aCreates.forEach(function (r) {
                oLB.create(_stripMeta(r), true, { groupId: BATCH_GROUP_ID });
            });

            aPromises.push(
                oModel.submitBatch(BATCH_GROUP_ID)
                    .then(function () {
                        iDone += aCreates.length;
                        _updateProgress(iDone, iTotal, aCreates.length + " CREATE(s) submitted.");
                    })
                    .catch(function (e) {
                        _err("CREATE batch failed", e);
                        aCreates.forEach(function (r) {
                            aFailed.push({
                                poNumber: r.PurchaseOrder || "(new)",
                                row: r._excelRow,
                                error: e.message || String(e)
                            });
                        });
                        iDone += aCreates.length;
                        _updateProgress(iDone, iTotal, "CREATE batch failed.");
                    })
            );
        }

        if (aUpdates.length) {
            aPromises.push(
                Promise.all(aUpdates.map(function (r) {
                    var sPO = r.PurchaseOrder;
                    var oCB = oModel.bindContext("/PurchaseOrder('" + sPO + "')", null, { $$groupId: BATCH_GROUP_ID });

                    return oCB.requestObject()
                        .then(function () {
                            var oC = _stripMeta(r);
                            var oB = oCB.getBoundContext();
                            Object.keys(oC).forEach(function (k) {
                                if (k !== "PurchaseOrder") {
                                    oB.setProperty(k, oC[k], BATCH_GROUP_ID);
                                }
                            });
                            return oModel.submitBatch(BATCH_GROUP_ID);
                        })
                        .then(function () {
                            iDone++;
                            _updateProgress(iDone, iTotal, "Updated PO " + sPO);
                        })
                        .catch(function (e) {
                            _err("Update failed PO " + sPO, e);
                            aFailed.push({
                                poNumber: sPO,
                                row: r._excelRow,
                                error: e.message || String(e)
                            });
                            iDone++;
                            _updateProgress(iDone, iTotal, "Failed: PO " + sPO);
                        });
                }))
            );
        }

        Promise.all(aPromises)
            .then(function () {
                _closeProgressDlg();
                oModel.refresh();
                if (!aFailed.length) {
                    MessageToast.show(iTotal + " record(s) uploaded");
                } else {
                    _openResultDialog(iTotal - aFailed.length, aFailed, oView);
                }
            })
            .catch(function (e) {
                _closeProgressDlg();
                MessageBox.error("Unexpected error:\n\n" + (e.message || String(e)));
            });
    }

    function _openResultDialog(iSuccess, aFailed, oView) {
        var oList = new List({ showNoData: false });
        aFailed.forEach(function (f) {
            oList.addItem(new StandardListItem({
                title: "Row " + f.row + " — PO: " + (f.poNumber || "(new)"),
                description: f.error,
                icon: "sap-icon://error"
            }));
        });

        var oDialog = new Dialog({
            title: "Upload Complete — " + aFailed.length + " Failed",
            contentWidth: "500px",
            type: "Message",
            state: "Warning",
            content: [new VBox({
                items: [
                    new HBox({
                        justifyContent: "SpaceBetween",
                        width: "100%",
                        items: [
                            new ObjectStatus({ text: iSuccess + " succeeded", state: "Success", icon: "sap-icon://accept" }),
                            new ObjectStatus({ text: aFailed.length + " failed", state: "Error", icon: "sap-icon://error" })
                        ]
                    }),
                    new Text({ text: "Failed records:", wrapping: true }),
                    new ScrollContainer({ height: "180px", vertical: true, content: [oList] })
                ]
            })],
            beginButton: new Button({
                type: "Emphasized",
                text: "View Retry Guidance",
                press: function () {
                    oDialog.close();
                    MessageBox.information(
                        "Correct these rows and re-upload:\n\n" +
                        aFailed.map(function (f) { return "• Row " + f.row; }).join("\n")
                    );
                }
            }),
            endButton: new Button({
                text: "Close",
                press: function () { oDialog.close(); }
            }),
            afterClose: function () { oDialog.destroy(); }
        });

        if (oView) { oView.addDependent(oDialog); }
        oDialog.open();
    }

    // ═══════════════════════════════════════════════════════════════
    // CONTROLLER EXTENSION RETURN OBJECT
    // ═══════════════════════════════════════════════════════════════
    return {

        // ─────────────────────────────────────────────────────────
        // BUTTON 1 — DOWNLOAD TEMPLATE
        // ─────────────────────────────────────────────────────────
        onDownloadTemplate: function (oEvent) {
            _log("onDownloadTemplate called");

            try {
                var sUrl = _buildTemplateUrl();
                if (!sUrl || sUrl === "null" || sUrl === "undefined") {
                    throw new Error("Could not resolve template URL");
                }
                _downloadFile(sUrl, TEMPLATE_FILENAME);
            } catch (e) {
                _err("Template download failed", e);
                MessageBox.error("Download failed: " + e.message);
            }
        },

        // ─────────────────────────────────────────────────────────
        // BUTTON 2 — UPLOAD EXCEL/CSV
        // ─────────────────────────────────────────────────────────
        onUploadExcel: function (oEvent) {
            var that = this;
            _log("onUploadExcel called");

            // Get view using multiple strategies
            var oView = null;

            try {
                var oExtensionAPI = this.getExtensionAPI ? this.getExtensionAPI() : null;
                if (oExtensionAPI) {
                    if (oExtensionAPI.getEditFlow) {
                        var oEditFlow = oExtensionAPI.getEditFlow();
                        if (oEditFlow && oEditFlow.getView) {
                            oView = oEditFlow.getView();
                        }
                    }
                    if (!oView && oExtensionAPI.getView) {
                        oView = oExtensionAPI.getView();
                    }
                }
            } catch (e) { _warn("Strategy 1 failed", e); }

            if (!oView) {
                try {
                    if (this.base && this.base.getExtensionAPI) {
                        var oBaseAPI = this.base.getExtensionAPI();
                        if (oBaseAPI) {
                            if (oBaseAPI.getEditFlow) {
                                oView = oBaseAPI.getEditFlow().getView();
                            } else if (oBaseAPI.getView) {
                                oView = oBaseAPI.getView();
                            }
                        }
                    }
                } catch (e) { _warn("Strategy 2 failed", e); }
            }

            if (!oView) {
                try {
                    if (this.getView) {
                        oView = this.getView();
                    }
                } catch (e) { _warn("Strategy 3 failed", e); }
            }

            if (!oView) {
                try {
                    if (this.base && this.base.getView) {
                        oView = this.base.getView();
                    }
                } catch (e) { _warn("Strategy 4 failed", e); }
            }

            if (oView) {
                _log("View obtained successfully");
            } else {
                _warn("Could not obtain view reference - proceeding without view");
            }

            // Register drag & drop
            _registerDragDrop(oView, this);

            // Create file input
            var oInput = document.createElement("input");
            oInput.type = "file";
            oInput.accept = ".csv, .xlsx, .xls";
            oInput.style.display = "none";
            document.body.appendChild(oInput);

            oInput.addEventListener("change", function (e) {
                var oFile = e.target.files && e.target.files[0];
                document.body.removeChild(oInput);

                if (!oFile) {
                    _log("No file selected");
                    return;
                }

                var sExt = oFile.name.split(".").pop().toLowerCase();
                _log("File selected: " + oFile.name + " (type: " + sExt + ")");

                if (["csv", "xlsx", "xls"].indexOf(sExt) === -1) {
                    MessageBox.error("Only .csv, .xlsx, or .xls files are accepted.");
                    return;
                }

                _showBusy(oView, "Reading '" + oFile.name + "'…");

                if (sExt === "csv") {
                    var oReader = new FileReader();
                    oReader.onload = function (e) {
                        _hideBusy();
                        try {
                            var aRaw = _parseCsv(e.target.result);
                            _log("CSV parsed: " + aRaw.length + " rows");
                            _showVisualizationDialog(aRaw, oFile.name, oView, false, that);
                        } catch (oErr) {
                            _err("CSV parse failed", oErr);
                            MessageBox.error("CSV parse failed:\n\n" + oErr.message);
                        }
                    };
                    oReader.onerror = function () {
                        _hideBusy();
                        MessageBox.error("Could not read the file. Please try again.");
                    };
                    oReader.readAsText(oFile, "UTF-8");
                } else {
                    // Use SheetJS for Excel files
                    var bProcessingComplete = false;

                    // Safety timeout to ensure busy dialog closes
                    var iSafetyTimeout = setTimeout(function () {
                        if (!bProcessingComplete) {
                            _hideBusy();
                            MessageBox.error(
                                "Excel loading is taking too long.\n\n" +
                                "This may be due to:\n" +
                                "1. Network connectivity issues\n" +
                                "2. Content Security Policy (CSP) restrictions\n" +
                                "3. Large file size\n\n" +
                                "Please try:\n" +
                                "• Converting Excel to CSV format and uploading that instead\n" +
                                "• Checking with your IT administrator about external script loading"
                            );
                        }
                    }, 15000); // 15 second safety timeout

                    _loadXlsxLibrary().then(function (XLSX) {
                        _log("SheetJS loaded, parsing Excel...");
                        return _parseExcel(oFile);
                    }).then(function (aRaw) {
                        bProcessingComplete = true;
                        clearTimeout(iSafetyTimeout);
                        _hideBusy();
                        _log("Excel parsed: " + aRaw.length + " rows");
                        _showVisualizationDialog(aRaw, oFile.name, oView, true, that);
                    }).catch(function (err) {
                        bProcessingComplete = true;
                        clearTimeout(iSafetyTimeout);
                        _hideBusy();
                        _err("Excel parse failed", err);

                        var sErrorMsg = err.message || String(err);
                        var bIsNetworkError = sErrorMsg.indexOf("Failed to load") !== -1 ||
                            sErrorMsg.indexOf("timeout") !== -1 ||
                            sErrorMsg.indexOf("Content Security Policy") !== -1 ||
                            sErrorMsg.indexOf("CDN") !== -1;

                        if (bIsNetworkError) {
                            MessageBox.error(
                                "Cannot load Excel processing library.\n\n" +
                                "Error: " + sErrorMsg + "\n\n" +
                                "RECOMMENDED SOLUTION:\n" +
                                "Save your Excel file as CSV and upload that instead.\n\n" +
                                "To convert:\n" +
                                "1. Open Excel file\n" +
                                "2. File → Save As\n" +
                                "3. Choose 'CSV UTF-8 (Comma delimited)'\n" +
                                "4. Upload the .csv file",
                                {
                                    actions: [MessageBox.Action.OK, "Learn More"],
                                    onClose: function (sAction) {
                                        if (sAction === "Learn More") {
                                            MessageBox.information(
                                                "Why this happens:\n\n" +
                                                "Your SAP system may block loading external libraries from the internet " +
                                                "(Content Security Policy). The Excel processing library (SheetJS) needs " +
                                                "to be loaded from a CDN or installed locally by your administrator.\n\n" +
                                                "CSV files work immediately without any external libraries."
                                            );
                                        }
                                    }
                                }
                            );
                        } else {
                            MessageBox.error("Excel parse failed:\n\n" + sErrorMsg);
                        }
                    });
                }
            });

            setTimeout(function () { oInput.click(); }, 50);
        },
        // ─────────────────────────────────────────────────────────
        // BUTTON 3 — PROCESS POs
        // ─────────────────────────────────────────────────────────
        onProcessPOs: function (oEvent) {
            var that = this;
            var aContexts = [];

            // Get view
            var oView = null;
            try {
                if (this.getExtensionAPI) {
                    var oExtAPI = this.getExtensionAPI();
                    if (oExtAPI && oExtAPI.getEditFlow) {
                        oView = oExtAPI.getEditFlow().getView();
                    }
                }
            } catch (e) { /**/ }

            if (!oView) {
                try {
                    if (this.base && this.base.getView) {
                        oView = this.base.getView();
                    }
                } catch (e) { /**/ }
            }

            _log("onProcessPOs called");

            // Strategy 1: FE V4 Extension API
            try {
                var oExtAPI = this.getExtensionAPI();
                if (oExtAPI && typeof oExtAPI.getSelectedContexts === "function") {
                    var aIds = [
                        "fe::table::PurchaseOrder::LineItem",
                        "fe::table::PurchaseOrder::LineItem-innerTable"
                    ];
                    for (var i = 0; i < aIds.length && !aContexts.length; i++) {
                        try {
                            var aTry = oExtAPI.getSelectedContexts(aIds[i]);
                            if (aTry && aTry.length) {
                                aContexts = aTry;
                                _log("ExtAPI: " + aContexts.length + " contexts from " + aIds[i]);
                            }
                        } catch (e2) { _warn("ExtAPI id failed: " + aIds[i], e2); }
                    }
                }
            } catch (e) { _warn("getExtensionAPI() threw", e); }

            // Strategy 2: view.byId fallback
            if (!aContexts.length && oView) {
                var aTblIds = [
                    "fe::table::PurchaseOrder::LineItem",
                    "fe::table::PurchaseOrder::LineItem-innerTable",
                    "PurchaseOrderList--fe::table::PurchaseOrder::LineItem"
                ];
                for (var j = 0; j < aTblIds.length && !aContexts.length; j++) {
                    try {
                        var oTbl = oView.byId(aTblIds[j]);
                        if (!oTbl) { continue; }
                        if (typeof oTbl.getSelectedContexts === "function") {
                            aContexts = oTbl.getSelectedContexts();
                        } else if (typeof oTbl.getSelectedItems === "function") {
                            aContexts = oTbl.getSelectedItems()
                                .map(function (it) { return it.getBindingContext(); })
                                .filter(Boolean);
                        }
                        if (aContexts.length) { _log("byId: " + aContexts.length + " contexts"); }
                    } catch (e3) { _warn("byId failed: " + aTblIds[j], e3); }
                }
            }

            if (!aContexts.length) {
                MessageBox.warning("No rows selected. Use the checkboxes to select Purchase Orders.");
                return;
            }

            var aEligible = aContexts.filter(function (oCtx) {
                var s = oCtx.getProperty("ProcessingStatus");
                return !s || s === "PENDING" || s === "ERROR";
            });

            if (!aEligible.length) {
                MessageBox.information("All selected records are already SUCCESS.");
                return;
            }

            MessageBox.confirm(
                aEligible.length + " record(s) will be processed in S/4HANA.\n\n" +
                "• Blank PO Number  →  CREATE\n" +
                "• Filled PO Number →  UPDATE\n\nProceed?",
                {
                    title: "Confirm: Process Purchase Orders",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.YES,
                    onClose: function (s) {
                        if (s === MessageBox.Action.YES) {
                            that._executeProcessPOs(aEligible, oView);
                        }
                    }
                }
            );
        },

        // ─────────────────────────────────────────────────────────
        // EXECUTE PROCESS POs
        // ─────────────────────────────────────────────────────────
        _executeProcessPOs: function (aContexts, oView) {
            var oModel = oView ? oView.getModel() : null;
            if (!oModel) {
                MessageBox.error("Could not access OData model");
                return;
            }

            var iTotal = aContexts.length, iDone = 0;
            _openProgressDlg(oView, iTotal);

            Promise.all(aContexts.map(function (oCtx) {
                var sPO = oCtx.getProperty("PurchaseOrder");
                var oOp = oModel.bindContext("ProcessPOs(...)", oCtx, { $$inheritExpandSelect: true });

                return oOp.execute()
                    .then(function () {
                        iDone++;
                        _updateProgress(iDone, iTotal, "Processed PO " + sPO);
                        return { success: true, poNumber: sPO };
                    })
                    .catch(function (e) {
                        iDone++;
                        _updateProgress(iDone, iTotal, "Failed: " + sPO);
                        return { success: false, poNumber: sPO, error: e.message || String(e) };
                    });
            })).then(function (aRes) {
                _closeProgressDlg();
                var iOK = aRes.filter(function (r) { return r.success; }).length;
                var iFail = aRes.length - iOK;

                if (iFail) {
                    MessageBox.warning(
                        iOK + " succeeded, " + iFail + " failed:\n\n" +
                        aRes.filter(function (r) { return !r.success; })
                            .map(function (r) { return "• PO " + (r.poNumber || "?") + ": " + r.error; })
                            .join("\n")
                    );
                } else {
                    MessageToast.show(iOK + " PO(s) processed successfully.");
                }
                oModel.refresh();
            });
        }
    };
});