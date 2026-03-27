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

    var TEMPLATE_FILENAME = "PO_Upload_Template Final.xlsx";
    var TEMPLATE_PATH = "assets/Template/PO_Upload_Template Final.xlsx";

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
    return new Promise(function (resolve, reject) {
        var oReader = new FileReader();

        oReader.onload = function (e) {
            try {
                var oData     = new Uint8Array(e.target.result);
                var oWorkbook = XLSX.read(oData, { type: "array", cellDates: true });

                _log("Sheets: " + oWorkbook.SheetNames.join(", "));

                var SHEET_MAP = {
                    "1 - PurchaseOrder":     "PurchaseOrder",
                    "2 - PurchaseOrderItem": "PurchaseOrderItem",
                    "3 - ScheduleLine":      "ScheduleLine",
                    "4 - AccountAssignment": "AccountAssignment",
                    "5 - PONote":            "PONote",
                    "6 - ItemNote":          "ItemNote",
                    "7 - SupplierAddress":   "SupplierAddress"
                };

                var bIsTemplate = oWorkbook.SheetNames.some(function (n) {
                    return SHEET_MAP.hasOwnProperty(n);
                });

                if (!bIsTemplate) {
                    _log("Generic file — row 1 = headers, row 2+ = data");
                    var oSheet   = oWorkbook.Sheets[oWorkbook.SheetNames[0]];
                    var aGeneric = XLSX.utils.sheet_to_json(oSheet, {
                        header: 1, defval: "", raw: false
                    });
                    if (!aGeneric || aGeneric.length < 2) {
                        reject(new Error("File is empty or has no data rows."));
                        return;
                    }
                    resolve({ _generic: true, rows: aGeneric });
                    return;
                }

                // Row 4 (index 3) = SAP technical names = headers
                // Row 8+ (index 7+) = user data
                var HEADER_ROW_IDX = 3;
                var DATA_START_IDX = 7;

                var oResult    = {};
                var iTotalRows = 0;

                oWorkbook.SheetNames.forEach(function (sName) {
                    var sKey = SHEET_MAP[sName];
                    if (!sKey) { return; } // skip Instructions + unknown sheets

                    var oSheet = oWorkbook.Sheets[sName];
                    if (!oSheet) { return; }

                    var aRaw = XLSX.utils.sheet_to_json(oSheet, {
                        header: 1, defval: "", raw: false
                    });

                    var aHeaders = (aRaw[HEADER_ROW_IDX] || []).map(function (h) {
                        return h ? String(h).trim() : "";
                    });

                    _log(sName + ": " + aHeaders.filter(Boolean).length + " cols");

                    var aRows = [];
                    for (var i = DATA_START_IDX; i < aRaw.length; i++) {
                        var aRow   = aRaw[i] || [];
                        var oRow   = {};
                        var bEmpty = true;
                        for (var j = 0; j < aHeaders.length; j++) {
                            if (!aHeaders[j]) { continue; }
                            var sVal = String(aRow[j] || "").trim();
                            oRow[aHeaders[j]] = sVal;
                            if (sVal) { bEmpty = false; }
                        }
                        if (!bEmpty) { aRows.push(oRow); }
                    }

                    _log(sName + ": " + aRows.length + " data rows");
                    oResult[sKey] = aRows;
                    iTotalRows   += aRows.length;
                });

                if (iTotalRows === 0) {
                    reject(new Error(
                        "No data found in the template.\n\n" +
                        "Fill in your data starting from row 8 on each sheet, then upload again."
                    ));
                    return;
                }

                resolve(oResult);

            } catch (oErr) {
                _err("Excel parse error", oErr);
                reject(oErr);
            }
        };

        oReader.onerror = function () {
            reject(new Error("Could not read the file."));
        };

        oReader.readAsArrayBuffer(oFile);
    });
}
    // ═══════════════════════════════════════════════════════════════
    // DOWNLOAD HELPERS
    // ═══════════════════════════════════════════════════════════════

    function _buildTemplateUrl() {
    // BAS serves the app under /test/ — files in webapp/ are at /test/
    var sUrl = window.location.origin + "/assets/Template/PO_Upload_Template Final.xlsx";
    _log("Template URL: " + sUrl);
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
    // ================================================================
// REPLACE the entire _onTemplateParsed function
// with this one. Everything else stays the same.
// ================================================================

function _onTemplateParsed(oResult, sFileName, oView, oController) {

    var aEntityConfig = [
        { key: "PurchaseOrder",     label: "PO Header",       icon: "sap-icon://document" },
        { key: "PurchaseOrderItem", label: "Line Items",       icon: "sap-icon://list" },
        { key: "ScheduleLine",      label: "Schedule Lines",   icon: "sap-icon://calendar" },
        { key: "AccountAssignment", label: "Acct Assignment",  icon: "sap-icon://account" },
        { key: "PONote",            label: "PO Notes",         icon: "sap-icon://notes" },
        { key: "ItemNote",          label: "Item Notes",       icon: "sap-icon://notes" },
        { key: "SupplierAddress",   label: "Supplier Address", icon: "sap-icon://map" }
    ];

    // Only include entities that actually have data
    var aActiveEntities = aEntityConfig.filter(function (e) {
        return (oResult[e.key] || []).length > 0;
    });

    var iTotalRows = aActiveEntities.reduce(function (n, e) {
        return n + oResult[e.key].length;
    }, 0);

    if (!iTotalRows) {
        MessageBox.warning(
            "No data rows found in '" + sFileName + "'.\n\n" +
            "Fill in data starting from row 8 on each sheet, then upload again."
        );
        return;
    }

    // ── Helper: escape HTML ────────────────────────────────────────
    function esc(s) {
        if (s === null || s === undefined) { return ""; }
        return String(s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    // ── Helper: build an HTML table for one entity's rows ──────────
    function buildTable(aRows) {
        if (!aRows || !aRows.length) {
            return '<p style="padding:16px;color:#888;">No data rows on this sheet.</p>';
        }

        // Get only columns that have at least one non-empty value
        var allCols = Object.keys(aRows[0]);
        var activeCols = allCols.filter(function (col) {
            return aRows.some(function (r) { return r[col] && r[col] !== ""; });
        });

        if (!activeCols.length) {
            return '<p style="padding:16px;color:#888;">All columns are empty.</p>';
        }

        var sb = [];
        sb.push('<div style="overflow:auto;max-height:380px;">');
        sb.push('<table style="border-collapse:collapse;white-space:nowrap;font-size:12px;font-family:Arial,sans-serif;width:100%;">');

        // Header
        sb.push('<thead>');
        sb.push('<tr style="position:sticky;top:0;z-index:2;">');
        sb.push('<th style="background:#1A56E8;color:#fff;padding:7px 10px;border:1px solid #1248c2;text-align:center;min-width:36px;">#</th>');
        activeCols.forEach(function (col) {
            sb.push(
                '<th style="background:#1A56E8;color:#fff;padding:7px 10px;border:1px solid #1248c2;' +
                'text-align:left;min-width:100px;max-width:200px;white-space:nowrap;" title="' + esc(col) + '">' +
                esc(col) + '</th>'
            );
        });
        sb.push('</tr>');
        sb.push('</thead>');

        // Rows
        sb.push('<tbody>');
        aRows.forEach(function (oRow, idx) {
            var bg = idx % 2 === 0 ? "#ffffff" : "#f5f7fa";
            sb.push('<tr style="background:' + bg + '">');
            sb.push('<td style="padding:5px 8px;border:1px solid #e2e8f0;color:#94a3b8;text-align:center;font-size:11px;">' + (idx + 1) + '</td>');
            activeCols.forEach(function (col) {
                var val     = oRow[col] || "";
                var display = val.length > 35 ? val.slice(0, 35) + "…" : val;
                sb.push(
                    '<td style="padding:5px 10px;border:1px solid #e2e8f0;max-width:200px;' +
                    'overflow:hidden;text-overflow:ellipsis;" title="' + esc(val) + '">' +
                    esc(display) + '</td>'
                );
            });
            sb.push('</tr>');
        });
        sb.push('</tbody>');
        sb.push('</table>');
        sb.push('</div>');
        return sb.join("");
    }

    // ── IconTabBar — one tab per entity with data ──────────────────
    var oIconTabBar = new sap.m.IconTabBar({
        expandable:   false,
        stretchContentHeight: true,
        items: aActiveEntities.map(function (oEnt) {
            var aRows = oResult[oEnt.key];
            return new sap.m.IconTabFilter({
                text:  oEnt.label,
                count: String(aRows.length),
                icon:  oEnt.icon,
                content: [
                    new sap.ui.core.HTML({
                        content:         buildTable(aRows),
                        preferDOM:       true,
                        sanitizeContent: false
                    })
                ]
            });
        })
    });

    // ── Summary strip at top ───────────────────────────────────────
    var aPORows  = oResult.PurchaseOrder || [];
    var iCreates = aPORows.filter(function (r) { return !r.PurchaseOrder; }).length;
    var iUpdates = aPORows.filter(function (r) { return  r.PurchaseOrder; }).length;

    var oSummary = new HBox({
        justifyContent: "SpaceBetween",
        wrap:           "Wrap",
        width:          "100%",
        items: [
            new VBox({ items: [
                new Label({ text: "File" }),
                new Text({ text: sFileName })
            ]}),
            new VBox({ items: [
                new Label({ text: "Sheets with data" }),
                new ObjectStatus({ text: String(aActiveEntities.length), state: "Information" })
            ]}),
            new VBox({ items: [
                new Label({ text: "Total rows" }),
                new ObjectStatus({ text: String(iTotalRows), state: "Success" })
            ]}),
            new VBox({ items: [
                new Label({ text: "CREATE" }),
                new ObjectStatus({ text: String(iCreates), state: "Information" })
            ]}),
            new VBox({ items: [
                new Label({ text: "UPDATE" }),
                new ObjectStatus({
                    text:  String(iUpdates),
                    state: iUpdates > 0 ? "Warning" : "None"
                })
            ]})
        ]
    });

    var oInfoStrip = new sap.m.MessageStrip({
        text:     "Review your data below. Click a tab to check each sheet. When ready, click Upload to SAP.",
        type:     "Information",
        showIcon: true
    });

    // ── Dialog ─────────────────────────────────────────────────────
    var oDialog = new Dialog({
        title:               "Data Preview — " + sFileName,
        contentWidth:        "90%",
        contentHeight:       "580px",
        resizable:           true,
        draggable:           true,
        verticalScrolling:   false,
        horizontalScrolling: false,
        content: [
            new VBox({
                width: "100%",
                items: [
                    oSummary,
                    new VBox({ height: "10px" }),
                    oInfoStrip,
                    new VBox({ height: "8px" }),
                    oIconTabBar
                ]
            })
        ],
        beginButton: new Button({
            type:    "Emphasized",
            text:    "Upload to SAP (" + iTotalRows + " rows)",
            press:   function () {
                oDialog.close();
                _sendMultiEntityBatch(oResult, oView, oController);
            }
        }),
        endButton: new Button({
            text:  "Cancel",
            press: function () { oDialog.close(); }
        }),
        afterClose: function () { oDialog.destroy(); }
    });

    if (oView && oView.addDependent) { oView.addDependent(oDialog); }
    oDialog.open();
}

function _sendMultiEntityBatch(oResult, oView, oController) {
    var oModel = oView ? oView.getModel() : null;
    if (!oModel) { MessageBox.error("Could not access the OData model."); return; }

    var aEntityConfig = [
        { key: "PurchaseOrder",     set: "PurchaseOrder",                  keyField: "PurchaseOrder" },
        { key: "PurchaseOrderItem", set: "PurchaseOrderItem",              keyField: "PurchaseOrder" },
        { key: "ScheduleLine",      set: "PurchaseOrderScheduleLine",      keyField: "PurchaseOrder" },
        { key: "AccountAssignment", set: "PurchaseOrderAccountAssignment", keyField: "PurchaseOrder" },
        { key: "PONote",            set: "PurchaseOrderNote",              keyField: "PurchaseOrder" },
        { key: "ItemNote",          set: "PurchaseOrderItemNote",          keyField: "PurchaseOrder" },
        { key: "SupplierAddress",   set: "PurchaseOrderSupplierAddress",   keyField: "PurchaseOrder" }
    ];

    var iTotalRows = aEntityConfig.reduce(function (n, c) {
        return n + (oResult[c.key] || []).length;
    }, 0);

    if (!iTotalRows) { MessageBox.warning("No data rows to upload."); return; }

    _openProgressDlg(oView, iTotalRows);

    var iDone   = 0;
    var aFailed = [];
    var BATCH   = "poMultiBatch";

    aEntityConfig.reduce(function (pChain, cfg) {
        return pChain.then(function () {
            var aRows    = oResult[cfg.key] || [];
            if (!aRows.length) { return Promise.resolve(); }

            var aCreates = aRows.filter(function (r) { return !r[cfg.keyField]; });
            var aUpdates = aRows.filter(function (r) { return  r[cfg.keyField]; });
            var aPromises = [];

            if (aCreates.length) {
                var oLB = oModel.bindList("/" + cfg.set, null, [], [], { $$updateGroupId: BATCH });
                aCreates.forEach(function (r) {
                    var oClean = {};
                    Object.keys(r).forEach(function (k) { if (r[k] !== "") { oClean[k] = r[k]; } });
                    oLB.create(oClean, true, { groupId: BATCH });
                });
                aPromises.push(
                    oModel.submitBatch(BATCH)
                        .then(function () {
                            iDone += aCreates.length;
                            _updateProgress(iDone, iTotalRows, cfg.key + ": " + aCreates.length + " created");
                        })
                        .catch(function (e) {
                            aCreates.forEach(function () {
                                aFailed.push({ poNumber: cfg.key + " (new)", row: "—", error: e.message || String(e) });
                            });
                            iDone += aCreates.length;
                            _updateProgress(iDone, iTotalRows, cfg.key + " CREATE failed");
                        })
                );
            }

            if (aUpdates.length) {
                aPromises.push(Promise.all(aUpdates.map(function (r) {
                    var sPO = r[cfg.keyField];
                    var oCB = oModel.bindContext("/" + cfg.set + "('" + sPO + "')", null, { $$groupId: BATCH });
                    return oCB.requestObject()
                        .then(function () {
                            var oB = oCB.getBoundContext();
                            Object.keys(r).forEach(function (k) {
                                if (k !== cfg.keyField && r[k] !== "") {
                                    oB.setProperty(k, r[k], BATCH);
                                }
                            });
                            return oModel.submitBatch(BATCH);
                        })
                        .then(function () {
                            iDone++;
                            _updateProgress(iDone, iTotalRows, cfg.key + ": updated " + sPO);
                        })
                        .catch(function (e) {
                            aFailed.push({ poNumber: cfg.key + " — " + sPO, row: "—", error: e.message || String(e) });
                            iDone++;
                            _updateProgress(iDone, iTotalRows, cfg.key + " UPDATE failed: " + sPO);
                        });
                })));
            }

            return Promise.all(aPromises);
        });
    }, Promise.resolve())
    .then(function () {
        _closeProgressDlg();
        oModel.refresh();
        if (!aFailed.length) {
            MessageToast.show(iTotalRows + " row(s) uploaded successfully.");
        } else {
            _openResultDialog(iTotalRows - aFailed.length, aFailed, oView);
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
                   }).then(function (oResult) {
    bProcessingComplete = true;
    clearTimeout(iSafetyTimeout);
    _hideBusy();
    if (oResult._generic) {
        _showVisualizationDialog(oResult.rows, oFile.name, oView, true, that);
    } else {
        _onTemplateParsed(oResult, oFile.name, oView, that);
    }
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