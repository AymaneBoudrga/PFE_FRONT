/**
 * @fileoverview  PO Mass Upload — List Report Extension
 * @path          webapp/ext/controller/ListReportExt.js
 *
 * Upload  : parses .xlsx with SheetJS, sends JSON to ZCL_PO_UPLOAD_HANDLER
 * History : fetches GET /zhttp_po_upload/history, shows results in dialog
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
    "sap/m/SearchField",
    "sap/m/Toolbar",
    "sap/m/ToolbarSpacer",
    "sap/ui/model/Filter",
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

    var UPLOAD_URL = "/sap/bc/http/sap/ZHTTP_PO_UPLOAD?sap-client=100";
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
    "UoM": "PurchaseOrderQuantityUnit",
    "Net Price": "NetPriceAmount",
    "Price Unit": "NetPriceQuantity",
    "Order Price Unit": "OrderPriceUnit",
    "Delivery Date": "ScheduleLineDeliveryDate",
    "Account Assignment": "AccountAssignmentCategory",
    "Cost Center": "CostCenter",
    "GL Account": "GLAccount"
};

    var MANDATORY_COLUMNS = ["Company Code", "Vendor"];
    var NUMERIC_FIELDS    = ["OrderQuantity", "NetPriceAmount", "NetPriceQuantity", "PurchaseOrderItem"];
    var DATE_FIELDS       = ["PurchaseOrderDate", "ScheduleLineDeliveryDate"];
    var PREVIEW_MAX_ROWS  = 50;

    // ═══════════════════════════════════════════════════════════════
    // MODULE STATE
    // ═══════════════════════════════════════════════════════════════
    var _oBusyDlg       = null;
    var _oProgressDlg   = null;
    var _oDragRegistered = false;

    // ═══════════════════════════════════════════════════════════════
    // LOGGING
    // ═══════════════════════════════════════════════════════════════
    var _P = "[UniversAP PO Upload] ";
    function _log(m, d)  { d !== undefined ? console.log(_P + m, d)   : console.log(_P + m); }
    function _warn(m, d) { d !== undefined ? console.warn(_P + m, d)  : console.warn(_P + m); }
    function _err(m, d)  { d !== undefined ? console.error(_P + m, d) : console.error(_P + m); }

    // ═══════════════════════════════════════════════════════════════
    // BUSY DIALOG
    // ═══════════════════════════════════════════════════════════════
    function _showBusy(oView, sText) {
        if (!oView) { return; }
        if (!_oBusyDlg) {
            _oBusyDlg = new BusyDialog({ title: "Please wait", text: sText || "Loading..." });
        } else {
            _oBusyDlg.setText(sText || "Loading...");
        }
        if (oView && oView.addDependent) { oView.addDependent(_oBusyDlg); }
        _oBusyDlg.open();
    }

    function _hideBusy() {
        if (_oBusyDlg && typeof _oBusyDlg.isOpen === "function" && _oBusyDlg.isOpen()) {
            _oBusyDlg.close();
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // PROGRESS DIALOG
    // ═══════════════════════════════════════════════════════════════
    function _openProgressDlg(oView, iTotal) {
        if (_oProgressDlg) { try { _oProgressDlg.destroy(); } catch (e) {} _oProgressDlg = null; }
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
    // HELPERS
    // ═══════════════════════════════════════════════════════════════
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
    function _friendlyFieldName(sField) {
    var m = {
        PurchaseOrder: "Purchase Order",
        PurchaseOrderItem: "Item Number",
        PurchaseOrderType: "PO Type",
        CompanyCode: "Company Code",
        PurchasingOrganization: "Purchasing Org",
        PurchasingGroup: "Purchasing Group",
        Supplier: "Vendor",
        DocumentCurrency: "Currency",
        PurchaseOrderDate: "Document Date",
        PaymentTerms: "Payment Terms",
        IncotermsClassification: "Incoterms",
        IncotermsLocation1: "Incoterms Location 1",
        Material: "Material",
        PurchaseOrderItemText: "Short Text",
        Plant: "Plant",
        StorageLocation: "Storage Location",
        OrderQuantity: "Quantity",
        PurchaseOrderQuantityUnit: "UoM",
        NetPriceAmount: "Net Price",
        NetPriceQuantity: "Price Unit",
        OrderPriceUnit: "Order Price Unit",
        ScheduleLineDeliveryDate: "Delivery Date",
        AccountAssignmentCategory: "Account Assignment",
        CostCenter: "Cost Center",
        GLAccount: "GL Account"
    };
    return m[sField] || sField || "—";
}

function _buildFixHint(sMsg, sField) {
    sMsg = String(sMsg || "");

    var mPair = sMsg.match(/Together with property '([^']+)' also property '([^']+)' needs to be provided/i);
    if (mPair) {
        return "Fill both '" + _friendlyFieldName(mPair[1]) + "' and '" + _friendlyFieldName(mPair[2]) + "' in the file.";
    }

    if (/Document contains no items/i.test(sMsg)) {
        return "Add at least one item line for this PO in sheet '2 - PurchaseOrderItem'.";
    }

    if (/faulty items/i.test(sMsg)) {
        return "Check Material, Plant, Quantity, UoM, Net Price, Price Unit, Order Price Unit, and Currency.";
    }

    if (/Item\s+\d{5}\s+not found in same bundle/i.test(sMsg)) {
        return "Use the same Item Number in child sheets as the one used in the item sheet.";
    }

    if (/CSRF/i.test(sMsg) || /401/i.test(sMsg) || /403/i.test(sMsg)) {
        return "This is not a file-content issue. Check communication user, password, and authorization.";
    }

    if (sField && sField !== "—") {
        return "Check and correct column '" + sField + "' in the file.";
    }

    return "Check the values on this line and correct the field(s) mentioned by the error.";
}

function _normalizeBackendResult(r) {
    var sMsg = r.userMessage || r.user_message || r.message || "Unknown error";
    var sFieldRaw = r.sourceField || r.source_field || "";
    var sField = sFieldRaw ? _friendlyFieldName(sFieldRaw) : "—";

    if (sField === "—") {
        var mPair = sMsg.match(/Together with property '([^']+)' also property '([^']+)' needs to be provided/i);
        if (mPair) {
            sField = _friendlyFieldName(mPair[1]) + " + " + _friendlyFieldName(mPair[2]);
        } else {
            var mSingle = sMsg.match(/Property '([^']+)'/i);
            if (mSingle) {
                sField = _friendlyFieldName(mSingle[1]);
            } else if (/Document contains no items/i.test(sMsg)) {
                sField = "Items";
            } else if (/faulty items/i.test(sMsg)) {
                sField = "Item data";
            }
        }
    }

    return {
        success: !!r.success,
        action: r.action || "PROCESS",
        poInput: r.purchaseOrderInput || "(new)",
        poCreated: r.purchaseOrderCreated || "",
        sheet: r.sourceSheet || r.source_sheet || "—",
        line: r.sourceLine || r.source_line || "—",
        entity: r.sourceEntity || r.source_entity || "—",
        item: r.sourceItem || r.source_item || "—",
        field: sField,
        error: sMsg,
        fix: r.fixHint || r.fix_hint || _buildFixHint(sMsg, sField)
    };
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
            } else { sCur += ch; }
        }
        aFields.push(sCur);
        return aFields;
    }

    function _parseCsv(sText) {
    var aLines = sText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    while (aLines.length && !aLines[aLines.length - 1].trim()) { aLines.pop(); }
    if (aLines.length < 2) { throw new Error("File has fewer than 2 rows."); }

    var aHeaders = _parseCsvLine(aLines[0]).map(function (h) { return h.trim(); });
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

        if (!bEmpty) {
            oRow.__source = {
                sheet: "CSV",
                line: i + 1,
                entity: "Generic",
                item: oRow["Item Number"] || ""
            };
            aRows.push(oRow);
        }
    }

    return aRows;
}
    // ═══════════════════════════════════════════════════════════════
    // SHEETJS LOADER
    // ═══════════════════════════════════════════════════════════════
    function _loadXlsxLibrary() {
        return new Promise(function (resolve, reject) {
            if (window.XLSX) { resolve(window.XLSX); return; }
            var bTimedOut = false;
            var iTimeoutId = setTimeout(function () {
                bTimedOut = true;
                reject(new Error("Timeout loading SheetJS (8s)."));
            }, 8000);
            var aCdns = [
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
            ];
            var iCurrent = 0;
            function tryNextCdn() {
                if (bTimedOut) { return; }
                if (iCurrent >= aCdns.length) { clearTimeout(iTimeoutId); reject(new Error("Failed to load SheetJS from all CDNs")); return; }
                var sUrl = aCdns[iCurrent++];
                var oScript = document.createElement("script");
                oScript.src = sUrl; oScript.async = true;
                oScript.onload = function () {
                    if (bTimedOut) { return; }
                    if (window.XLSX) { clearTimeout(iTimeoutId); resolve(window.XLSX); }
                    else { if (oScript.parentNode) { document.head.removeChild(oScript); } tryNextCdn(); }
                };
                oScript.onerror = function () {
                    if (bTimedOut) { return; }
                    if (oScript.parentNode) { document.head.removeChild(oScript); }
                    tryNextCdn();
                };
                document.head.appendChild(oScript);
            }
            tryNextCdn();
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // EXCEL PARSER  (reads the multi-sheet template)
    // ═══════════════════════════════════════════════════════════════
    function _parseExcel(oFile) {
    return new Promise(function (resolve, reject) {
        var oReader = new FileReader();

        oReader.onload = function (e) {
            try {
                var oData = new Uint8Array(e.target.result);
                var oWorkbook = XLSX.read(oData, { type: "array", cellDates: true });

                var SHEET_MAP = {
                    "1 - PurchaseOrder": "PurchaseOrder",
                    "2 - PurchaseOrderItem": "PurchaseOrderItem",
                    "3 - ScheduleLine": "ScheduleLine",
                    "4 - AccountAssignment": "AccountAssignment",
                    "5 - PONote": "PONote",
                    "6 - ItemNote": "ItemNote",
                    "7 - SupplierAddress": "SupplierAddress"
                };

                var bIsTemplate = oWorkbook.SheetNames.some(function (n) {
                    return SHEET_MAP.hasOwnProperty(n);
                });

                if (!bIsTemplate) {
                    var oSheet = oWorkbook.Sheets[oWorkbook.SheetNames[0]];
                    var aGeneric = XLSX.utils.sheet_to_json(oSheet, { header: 1, defval: "", raw: false });
                    if (!aGeneric || aGeneric.length < 2) {
                        reject(new Error("File is empty or has no data rows."));
                        return;
                    }
                    resolve({ _generic: true, rows: aGeneric });
                    return;
                }

                var HEADER_ROW_IDX = 3;
                var DATA_START_IDX = 7;
                var oResult = {};
                var iTotalRows = 0;

                oWorkbook.SheetNames.forEach(function (sName) {
                    var sKey = SHEET_MAP[sName];
                    if (!sKey) { return; }

                    var oSheet = oWorkbook.Sheets[sName];
                    if (!oSheet) { return; }

                    var aRaw = XLSX.utils.sheet_to_json(oSheet, { header: 1, defval: "", raw: false });
                    var aHeaders = (aRaw[HEADER_ROW_IDX] || []).map(function (h) {
                        return h ? String(h).trim() : "";
                    });

                    var aRows = [];

                    for (var i = DATA_START_IDX; i < aRaw.length; i++) {
                        var aRow = aRaw[i] || [];
                        var oRow = {};
                        var bEmpty = true;

                        for (var j = 0; j < aHeaders.length; j++) {
                            if (!aHeaders[j]) { continue; }

                            var sVal = String(aRow[j] || "").trim();
                            oRow[aHeaders[j]] = sVal;
                            if (sVal) { bEmpty = false; }
                        }

                        if (!bEmpty) {
                            oRow.__source = {
                                sheet: sName,
                                line: i + 1,
                                entity: sKey,
                                item: oRow.PurchaseOrderItem || ""
                            };
                            aRows.push(oRow);
                        }
                    }

                    oResult[sKey] = aRows;
                    iTotalRows += aRows.length;
                });

                if (iTotalRows === 0) {
                    reject(new Error("No data found. Fill in data from row 8 on each sheet."));
                    return;
                }

                resolve(oResult);
            } catch (oErr) {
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
        return window.location.origin + "/assets/Template/PO_Upload_Template Final.xlsx";
    }

    function _downloadFile(sUrl, sFilename) {
        MessageToast.show("Starting download...", { duration: 2000 });
        fetch(sUrl, { method: "GET", credentials: "same-origin" })
            .then(function (r) { if (!r.ok) { throw new Error("HTTP " + r.status); } return r.blob(); })
            .then(function (blob) {
                var url = window.URL.createObjectURL(blob);
                var a = document.createElement("a");
                a.href = url; a.download = sFilename; a.style.display = "none";
                document.body.appendChild(a); a.click();
                setTimeout(function () { document.body.removeChild(a); window.URL.revokeObjectURL(url); }, 100);
                MessageToast.show("Template downloaded successfully");
            })
            .catch(function (e) {
                var a = document.createElement("a");
                a.href = sUrl; a.download = sFilename; a.target = "_blank"; a.style.display = "none";
                document.body.appendChild(a);
                try { a.click(); } catch (e2) { MessageBox.error("Download failed: " + e.message); }
                finally { document.body.removeChild(a); }
            });
    }

    // ═══════════════════════════════════════════════════════════════
    // DRAG AND DROP
    // ═══════════════════════════════════════════════════════════════
    function _registerDragDrop(oView, oController) {
        if (_oDragRegistered) { return; }
        _oDragRegistered = true;
        document.body.addEventListener("dragover", function (e) { e.preventDefault(); document.body.classList.add("universap-drop-active"); });
        document.body.addEventListener("dragleave", function (e) {
            if (!document.body.contains(e.relatedTarget)) { document.body.classList.remove("universap-drop-active"); }
        });
        document.body.addEventListener("drop", function (e) {
            e.preventDefault(); document.body.classList.remove("universap-drop-active");
            var oFile = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if (!oFile) { return; }
            var sExt = oFile.name.split(".").pop().toLowerCase();
            if (["csv", "xlsx", "xls"].indexOf(sExt) === -1) { MessageToast.show("Only .csv, .xlsx, or .xls files are accepted."); return; }
            _showBusy(oView, "Reading '" + oFile.name + "'…");
            if (sExt === "csv") {
                var oReader = new FileReader();
                oReader.onload = function (e) {
                    _hideBusy();
                    try { _showVisualizationDialog(_parseCsv(e.target.result), oFile.name, oView, false, oController); }
                    catch (oErr) { MessageBox.error("CSV parse failed:\n\n" + oErr.message); }
                };
                oReader.readAsText(oFile, "UTF-8");
            } else {
                _loadXlsxLibrary().then(function () { return _parseExcel(oFile); })
                    .then(function (aRaw) { _hideBusy(); _showVisualizationDialog(aRaw, oFile.name, oView, true, oController); })
                    .catch(function (err) { _hideBusy(); MessageBox.error("Excel parse failed:\n\n" + err.message); });
            }
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // VISUALIZATION DIALOG  (generic / CSV preview)
    // ═══════════════════════════════════════════════════════════════
    function _showVisualizationDialog(aRaw, sFileName, oView, bIsExcel, oController) {
        if (!aRaw || aRaw.length < 2) { MessageBox.warning("No data rows found."); return; }
        var aHeaders  = aRaw[0];
        var aDataRows = aRaw.slice(1);
        var aData = aDataRows.map(function (row) {
            var o = {};
            aHeaders.forEach(function (h, j) { o[h] = row[j] !== undefined ? row[j] : ""; });
            return o;
        });

        function esc(s) {
            if (s === null || s === undefined) { return ""; }
            return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        }

        var sWrapperId = "univ-prev-wrap-" + Date.now();
        var sCounterId = "univ-prev-cnt-"  + Date.now();

        function buildTable(aRows) {
            var sb = ['<table style="border-collapse:collapse;white-space:nowrap;font-size:13px;">'];
            sb.push('<thead><tr style="background:#0070f2;color:#fff;">');
            aHeaders.forEach(function (h) { sb.push('<th style="padding:6px 10px;border:1px solid #005cbf;">' + esc(h) + '</th>'); });
            sb.push('</tr></thead><tbody>');
            aRows.forEach(function (row, r) {
                var bg = r % 2 === 0 ? "#fff" : "#f5f6f7";
                sb.push('<tr style="background:' + bg + '">');
                aHeaders.forEach(function (h) {
                    var v = row[h] || "";
                    sb.push('<td style="padding:5px 10px;border:1px solid #e0e0e0;" title="' + esc(v) + '">' + esc(String(v).slice(0, 40)) + '</td>');
                });
                sb.push('</tr>');
            });
            if (!aRows.length) { sb.push('<tr><td colspan="' + aHeaders.length + '" style="padding:20px;text-align:center;color:#888;">No records.</td></tr>'); }
            sb.push('</tbody></table>');
            return sb.join("");
        }

        var oSearchField = new sap.m.SearchField({
            placeholder: "Search...", width: "280px",
            liveChange: function (oEvent) {
                var s = oEvent.getParameter("newValue").toLowerCase();
                var aFiltered = s ? aData.filter(function (r) {
                    return aHeaders.some(function (h) { return String(r[h] || "").toLowerCase().indexOf(s) !== -1; });
                }) : aData;
                var oWrapper = document.getElementById(sWrapperId);
                if (oWrapper) {
                    var oOld = oWrapper.querySelector("table");
                    if (oOld) {
                        var div = document.createElement("div");
                        div.innerHTML = buildTable(aFiltered);
                        oOld.parentNode.replaceChild(div.firstChild, oOld);
                    }
                    var cnt = document.getElementById(sCounterId);
                    if (cnt) { cnt.textContent = "Showing " + aFiltered.length + " / " + aData.length + " rows"; }
                }
            }
        });

        var oDialog = new Dialog({
            title: "Preview: " + sFileName,
            contentWidth: "92%", contentHeight: "560px",
            resizable: true, draggable: true,
            verticalScrolling: false, horizontalScrolling: false,
            content: [
                new VBox({ width: "100%", items: [
                    new sap.m.Toolbar({ content: [
                        new sap.m.Title({ text: aData.length + " rows / " + aHeaders.length + " cols" }),
                        new sap.m.ToolbarSpacer(),
                        oSearchField
                    ]}),
                    new sap.ui.core.HTML({
                        content: '<div id="' + sWrapperId + '" style="width:100%;height:450px;overflow:auto;border:1px solid #e0e0e0;">' +
                                 '<div id="' + sCounterId + '" style="padding:4px 8px;font-size:12px;background:#fafafa;border-bottom:1px solid #eee;">Total: ' + aData.length + ' rows</div>' +
                                 buildTable(aData) + '</div>',
                        preferDOM: true, sanitizeContent: false
                    })
                ]})
            ],
            buttons: [
                new Button({ type: "Emphasized", text: "Proceed to Upload",
                    press: function () { oDialog.close(); _onRowsParsed(aData, sFileName, oView, oController); }
                }),
                new Button({ text: "Cancel", press: function () { oDialog.close(); } })
            ],
            afterClose: function () { oDialog.destroy(); }
        });
        if (oView && oView.addDependent) { oView.addDependent(oDialog); }
        oDialog.open();
    }

    // ═══════════════════════════════════════════════════════════════
    // TEMPLATE PREVIEW DIALOG  (multi-sheet template)
    // ═══════════════════════════════════════════════════════════════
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
        var aActive    = aEntityConfig.filter(function (e) { return (oResult[e.key] || []).length > 0; });
        var iTotalRows = aActive.reduce(function (n, e) { return n + oResult[e.key].length; }, 0);
        if (!iTotalRows) { MessageBox.warning("No data found. Fill in data from row 8 on each sheet."); return; }

        function esc(s) {
            if (s === null || s === undefined) { return ""; }
            return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        }

        function buildTable(aRows) {
            if (!aRows || !aRows.length) { return '<p style="padding:16px;color:#888;">No data.</p>'; }
            var aCols = Object.keys(aRows[0]).filter(function (c) { return aRows.some(function (r) { return r[c] && r[c] !== ""; }); });
            var sb = ['<div style="overflow:auto;max-height:380px;"><table style="border-collapse:collapse;white-space:nowrap;font-size:12px;width:100%;">'];
            sb.push('<thead><tr><th style="background:#1A56E8;color:#fff;padding:7px 10px;border:1px solid #1248c2;">#</th>');
            aCols.forEach(function (c) { sb.push('<th style="background:#1A56E8;color:#fff;padding:7px 10px;border:1px solid #1248c2;">' + esc(c) + '</th>'); });
            sb.push('</tr></thead><tbody>');
            aRows.forEach(function (r, idx) {
                var bg = idx % 2 === 0 ? "#fff" : "#f5f7fa";
                sb.push('<tr style="background:' + bg + '"><td style="padding:5px 8px;border:1px solid #e2e8f0;color:#94a3b8;text-align:center;">' + (idx + 1) + '</td>');
                aCols.forEach(function (c) {
                    var v = r[c] || "";
                    sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;" title="' + esc(v) + '">' + esc(v.slice ? v.slice(0, 35) : v) + '</td>');
                });
                sb.push('</tr>');
            });
            sb.push('</tbody></table></div>');
            return sb.join("");
        }

        var aPORows  = oResult.PurchaseOrder || [];
        var iCreates = aPORows.filter(function (r) { return !r.PurchaseOrder; }).length;
        var iUpdates = aPORows.filter(function (r) { return  r.PurchaseOrder; }).length;

        var oDialog = new Dialog({
            title: "Preview — " + sFileName,
            contentWidth: "90%", contentHeight: "580px",
            resizable: true, draggable: true,
            verticalScrolling: false, horizontalScrolling: false,
            content: [new VBox({ width: "100%", items: [
                new HBox({ justifyContent: "SpaceBetween", wrap: "Wrap", width: "100%", items: [
                    new VBox({ items: [new Label({ text: "File" }), new Text({ text: sFileName })] }),
                    new VBox({ items: [new Label({ text: "Sheets" }),  new ObjectStatus({ text: String(aActive.length),  state: "Information" })] }),
                    new VBox({ items: [new Label({ text: "Total" }),   new ObjectStatus({ text: String(iTotalRows),      state: "Success" })] }),
                    new VBox({ items: [new Label({ text: "CREATE" }),  new ObjectStatus({ text: String(iCreates),        state: "Information" })] }),
                    new VBox({ items: [new Label({ text: "UPDATE" }),  new ObjectStatus({ text: String(iUpdates),        state: iUpdates > 0 ? "Warning" : "None" })] })
                ]}),
                new sap.m.MessageStrip({ text: "Review data below. Click Upload to SAP when ready.", type: "Information", showIcon: true }),
                new sap.m.IconTabBar({
                    expandable: false,
                    items: aActive.map(function (oEnt) {
                        return new sap.m.IconTabFilter({
                            text: oEnt.label, count: String(oResult[oEnt.key].length), icon: oEnt.icon,
                            content: [new sap.ui.core.HTML({ content: buildTable(oResult[oEnt.key]), preferDOM: true, sanitizeContent: false })]
                        });
                    })
                })
            ]})],
            beginButton: new Button({
                type: "Emphasized", text: "Upload to SAP (" + iTotalRows + " rows)",
                press: function () { oDialog.close(); _sendToBackend(oResult, sFileName, oView); }
            }),
            endButton: new Button({ text: "Cancel", press: function () { oDialog.close(); } }),
            afterClose: function () { oDialog.destroy(); }
        });
        if (oView && oView.addDependent) { oView.addDependent(oDialog); }
        oDialog.open();
    }

function _v(v) {
    return v === undefined || v === null ? "" : String(v).trim();
}

function _toInt(v) {
    var s = _v(v);
    if (!s) { return null; }
    var n = parseInt(s, 10);
    return isNaN(n) ? null : n;
}

function _seqItem(r) {
    return _toInt(r.PurchaseOrderItem);
}

function _seqSchedule(r) {
    var i = _toInt(r.PurchaseOrderItem);
    var s = _toInt(r.ScheduleLine);
    if (i === null && s === null) { return null; }
    return (i || 0) * 10000 + (s || 0);
}

function _seqAccount(r) {
    var i = _toInt(r.PurchaseOrderItem);
    var a = _toInt(r.AccountAssignmentNumber);
    if (i === null && a === null) { return null; }
    return (i || 0) * 100 + (a || 0);
}

function _seqItemNote(r) {
    return _toInt(r.PurchaseOrderItem);
}

function _splitRowsByReset(aRows, fnSeq) {
    var aGroups = [];
    var aCurrent = [];
    var iLast = null;

    aRows.forEach(function (r) {
        var iCur = fnSeq(r);

        if (aCurrent.length && iCur !== null && iLast !== null && iCur <= iLast) {
            aGroups.push(aCurrent);
            aCurrent = [];
        }

        aCurrent.push(r);

        if (iCur !== null) {
            iLast = iCur;
        }
    });

    if (aCurrent.length) {
        aGroups.push(aCurrent);
    }

    return aGroups;
}

function _assignGroupsToCreateBundles(aBundles, aGroups, sTarget, fnMap) {
    if (!aBundles.length || !aGroups.length) { return; }

    if (aBundles.length === 1) {
        aGroups.forEach(function (g) {
            g.forEach(function (r) {
                aBundles[0][sTarget].push(fnMap(r));
            });
        });
        return;
    }

    aGroups.forEach(function (g, idx) {
        var iTarget = Math.min(idx, aBundles.length - 1);
        g.forEach(function (r) {
            aBundles[iTarget][sTarget].push(fnMap(r));
        });
    });
}

function _assignSequentialRowsToCreateBundles(aBundles, aRows, sTarget, fnMap) {
    if (!aBundles.length || !aRows.length) { return; }

    if (aBundles.length === 1) {
        aRows.forEach(function (r) {
            aBundles[0][sTarget].push(fnMap(r));
        });
        return;
    }

    aRows.forEach(function (r, idx) {
        var iTarget = Math.min(idx, aBundles.length - 1);
        aBundles[iTarget][sTarget].push(fnMap(r));
    });
}

function _mapHeader(h) {
    return {
        purchaseOrder: _v(h.PurchaseOrder),
        purchaseOrderType: _v(h.PurchaseOrderType) || "NB",
        companyCode: _v(h.CompanyCode),
        purchasingOrganization: _v(h.PurchasingOrganization),
        purchasingGroup: _v(h.PurchasingGroup),
        supplier: _v(h.Supplier),
        documentCurrency: _v(h.DocumentCurrency),
        purchaseOrderDate: _v(h.PurchaseOrderDate),
        paymentTerms: _v(h.PaymentTerms),
        incotermsClassification: _v(h.IncotermsClassification),
        incotermsLocation1: _v(h.IncotermsLocation1),
        source_sheet: h.__source ? h.__source.sheet : "",
        source_line: h.__source ? h.__source.line : 0,
        source_item: h.__source ? h.__source.item : ""
    };
}

function _mapItem(i) {
    var sQtyUnit = _v(i.PurchaseOrderQuantityUnit);
    var sNetPriceQty = _v(i.NetPriceQuantity);
    var sOrderPriceUnit = _v(i.OrderPriceUnit);

    if (sNetPriceQty && !sOrderPriceUnit) {
        sOrderPriceUnit = sQtyUnit;
    }

    return {
        purchaseOrderItem: _v(i.PurchaseOrderItem) || "00010",
        plant: _v(i.Plant),
        material: _v(i.Material),
        purchaseOrderItemText: _v(i.PurchaseOrderItemText),
        orderQuantity: _v(i.OrderQuantity),
        purchaseOrderQuantityUnit: sQtyUnit,
        documentCurrency: _v(i.DocumentCurrency),
        netPriceAmount: _v(i.NetPriceAmount),
        netPriceQuantity: sNetPriceQty,
        orderPriceUnit: sOrderPriceUnit,
        accountAssignmentCategory: _v(i.AccountAssignmentCategory),
        storageLocation: _v(i.StorageLocation),
        source_sheet: i.__source ? i.__source.sheet : "",
        source_line: i.__source ? i.__source.line : 0,
        source_item: i.__source ? i.__source.item : _v(i.PurchaseOrderItem)
    };
}

function _mapScheduleLine(s) {
    return {
        purchaseOrderItem: _v(s.PurchaseOrderItem),
        scheduleLine: _v(s.ScheduleLine) || "0001",
        scheduleLineDeliveryDate: _v(s.ScheduleLineDeliveryDate),
        scheduleLineOrderQuantity: _v(s.ScheduleLineOrderQuantity),
        purchaseOrderQuantityUnit: _v(s.PurchaseOrderQuantityUnit),
        batch: _v(s.Batch),
        source_sheet: s.__source ? s.__source.sheet : "",
        source_line: s.__source ? s.__source.line : 0,
        source_item: s.__source ? s.__source.item : _v(s.PurchaseOrderItem)
    };
}

function _mapAccountAssign(a) {
    return {
        purchaseOrderItem: _v(a.PurchaseOrderItem),
        accountAssignmentNumber: _v(a.AccountAssignmentNumber) || "01",
        costCenter: _v(a.CostCenter),
        glAccount: _v(a.GLAccount),
        documentCurrency: _v(a.DocumentCurrency),
        purgDocNetAmount: _v(a.PurgDocNetAmount),
        source_sheet: a.__source ? a.__source.sheet : "",
        source_line: a.__source ? a.__source.line : 0,
        source_item: a.__source ? a.__source.item : _v(a.PurchaseOrderItem)
    };
}

function _mapPONote(n) {
    return {
        textObjectType: _v(n.TextObjectType) || "F01",
        language: _v(n.Language) || "EN",
        plainLongText: _v(n.PlainLongText),
        source_sheet: n.__source ? n.__source.sheet : "",
        source_line: n.__source ? n.__source.line : 0,
        source_item: n.__source ? n.__source.item : ""
    };
}

function _mapItemNote(n) {
    return {
        purchaseOrderItem: _v(n.PurchaseOrderItem),
        textObjectType: _v(n.TextObjectType) || "F02",
        language: _v(n.Language) || "EN",
        plainLongText: _v(n.PlainLongText),
        source_sheet: n.__source ? n.__source.sheet : "",
        source_line: n.__source ? n.__source.line : 0,
        source_item: n.__source ? n.__source.item : _v(n.PurchaseOrderItem)
    };
}
function _bundleHasItem(oBundle, sItemNo) {
    sItemNo = _v(sItemNo);
    return (oBundle.items || []).some(function (it) {
        return _v(it.purchaseOrderItem) === sItemNo;
    });
}

function _assignCreateChildRowsByItem(aBundles, aRows, sTarget, fnMap, fnSeq) {
    if (!aBundles.length || !aRows.length) {
        return;
    }

    var iCursor = 0;
    var iPrevSeq = null;

    aRows.forEach(function (r) {
        var iCurSeq = fnSeq(r);

        if (
            iPrevSeq !== null &&
            iCurSeq !== null &&
            iCurSeq <= iPrevSeq &&
            iCursor < aBundles.length - 1
        ) {
            iCursor++;
        }

        var sItemNo = _v(r.PurchaseOrderItem);
        var iFound = -1;
        var i;

        for (i = iCursor; i < aBundles.length; i++) {
            if (_bundleHasItem(aBundles[i], sItemNo)) {
                iFound = i;
                break;
            }
        }

        if (iFound === -1) {
            for (i = 0; i < iCursor; i++) {
                if (_bundleHasItem(aBundles[i], sItemNo)) {
                    iFound = i;
                    break;
                }
            }
        }

        if (iFound === -1) {
            iFound = Math.min(iCursor, aBundles.length - 1);
        }

        aBundles[iFound][sTarget].push(fnMap(r));

        if (iCurSeq !== null) {
            iPrevSeq = iCurSeq;
        }
    });
}

function _bundleHasItem(oBundle, sItemNo) {
    sItemNo = _v(sItemNo);
    return (oBundle.items || []).some(function (it) {
        return _v(it.purchaseOrderItem) === sItemNo;
    });
}

function _assignCreateChildRowsByItem(aBundles, aRows, sTarget, fnMap, fnSeq) {
    if (!aBundles.length || !aRows.length) {
        return;
    }

    var iCursor = 0;
    var iPrevSeq = null;

    aRows.forEach(function (r) {
        var iCurSeq = fnSeq(r);

        if (
            iPrevSeq !== null &&
            iCurSeq !== null &&
            iCurSeq <= iPrevSeq &&
            iCursor < aBundles.length - 1
        ) {
            iCursor++;
        }

        var sItemNo = _v(r.PurchaseOrderItem);
        var iFound = -1;
        var i;

        for (i = iCursor; i < aBundles.length; i++) {
            if (_bundleHasItem(aBundles[i], sItemNo)) {
                iFound = i;
                break;
            }
        }

        if (iFound === -1) {
            for (i = 0; i < iCursor; i++) {
                if (_bundleHasItem(aBundles[i], sItemNo)) {
                    iFound = i;
                    break;
                }
            }
        }

        if (iFound === -1) {
            iFound = Math.min(iCursor, aBundles.length - 1);
        }

        aBundles[iFound][sTarget].push(fnMap(r));

        if (iCurSeq !== null) {
            iPrevSeq = iCurSeq;
        }
    });
}
    // ═══════════════════════════════════════════════════════════════
    // ROW MAPPING  (for CSV / generic files)
    // ═══════════════════════════════════════════════════════════════
function _onRowsParsed(aRaw, sFileName, oView, oController) {
    if (!aRaw || !aRaw.length) {
        MessageBox.warning("No data to process.");
        return;
    }

    var aHeaders = Object.keys(aRaw[0]).filter(function (k) {
        return k !== "__source";
    });

    var aMissing = MANDATORY_COLUMNS.filter(function (c) {
        return aHeaders.indexOf(c) === -1;
    });

    if (aMissing.length) {
        MessageBox.error("Missing mandatory column(s):\n\n  • " + aMissing.join("\n  • "));
        return;
    }

    var aRec = [];

    aRaw.forEach(function (oRow) {
        var bOK = MANDATORY_COLUMNS.every(function (c) {
            return oRow[c] && String(oRow[c]).trim();
        });

        if (!bOK) {
            return;
        }

        var oRec = {};
        Object.keys(COLUMN_MAP).forEach(function (sCol) {
            var v = oRow[sCol];
            oRec[COLUMN_MAP[sCol]] = (v !== undefined && v !== null) ? String(v).trim() : "";
        });

        if (oRow.__source) {
            oRec.__source = {
                sheet: oRow.__source.sheet || "CSV",
                line: oRow.__source.line || 0,
                entity: oRow.__source.entity || "Generic",
                item: oRow.__source.item || oRec.PurchaseOrderItem || ""
            };
        }

        DATE_FIELDS.forEach(function (f) {
            if (oRec[f]) {
                oRec[f] = _formatDate(oRec[f]) || "";
            }
        });

        NUMERIC_FIELDS.forEach(function (f) {
            if (oRec[f] !== "") {
                var n = parseFloat(String(oRec[f]).replace(/,/g, ""));
                oRec[f] = isNaN(n) ? "" : String(n);
            }
        });

        aRec.push(oRec);
    });

    var oResult = {
        PurchaseOrder: [],
        PurchaseOrderItem: [],
        ScheduleLine: [],
        AccountAssignment: [],
        PONote: [],
        ItemNote: []
    };

    aRec.forEach(function (r) {
        var sQtyUnit = r.PurchaseOrderQuantityUnit || "";
        var sNetPriceQty = r.NetPriceQuantity || "";
        var sOrderPriceUnit = r.OrderPriceUnit || "";

        if (sNetPriceQty && !sOrderPriceUnit) {
            sOrderPriceUnit = sQtyUnit;
        }

        oResult.PurchaseOrder.push({
            PurchaseOrder: r.PurchaseOrder || "",
            PurchaseOrderType: r.PurchaseOrderType || "NB",
            CompanyCode: r.CompanyCode || "",
            PurchasingOrganization: r.PurchasingOrganization || "",
            PurchasingGroup: r.PurchasingGroup || "",
            Supplier: r.Supplier || "",
            DocumentCurrency: r.DocumentCurrency || "",
            PurchaseOrderDate: r.PurchaseOrderDate || "",
            PaymentTerms: r.PaymentTerms || "",
            IncotermsClassification: r.IncotermsClassification || "",
            IncotermsLocation1: r.IncotermsLocation1 || "",
            __source: r.__source || null
        });

        oResult.PurchaseOrderItem.push({
            PurchaseOrder: r.PurchaseOrder || "",
            PurchaseOrderItem: r.PurchaseOrderItem || "00010",
            Plant: r.Plant || "",
            Material: r.Material || "",
            PurchaseOrderItemText: r.PurchaseOrderItemText || "",
            OrderQuantity: r.OrderQuantity || "0",
            PurchaseOrderQuantityUnit: sQtyUnit,
            DocumentCurrency: r.DocumentCurrency || "",
            NetPriceAmount: r.NetPriceAmount || "",
            NetPriceQuantity: sNetPriceQty,
            OrderPriceUnit: sOrderPriceUnit,
            AccountAssignmentCategory: r.AccountAssignmentCategory || "",
            StorageLocation: r.StorageLocation || "",
            __source: r.__source || null
        });

        if (r.ScheduleLineDeliveryDate) {
            oResult.ScheduleLine.push({
                PurchaseOrder: r.PurchaseOrder || "",
                PurchaseOrderItem: r.PurchaseOrderItem || "00010",
                ScheduleLine: "0001",
                ScheduleLineDeliveryDate: r.ScheduleLineDeliveryDate,
                ScheduleLineOrderQuantity: r.OrderQuantity || "",
                __source: r.__source || null
            });
        }

        if (r.CostCenter || r.GLAccount || r.AccountAssignmentCategory) {
            oResult.AccountAssignment.push({
                PurchaseOrder: r.PurchaseOrder || "",
                PurchaseOrderItem: r.PurchaseOrderItem || "00010",
                AccountAssignmentNumber: "01",
                CostCenter: r.CostCenter || "",
                GLAccount: r.GLAccount || "",
                __source: r.__source || null
            });
        }
    });

    _sendToBackend(oResult, sFileName, oView);
}
function _buildNestedPayload(oResult) {
    var aHeaders = oResult.PurchaseOrder || [];
    var aItems = oResult.PurchaseOrderItem || [];
    var aSched = oResult.ScheduleLine || [];
    var aAcct = oResult.AccountAssignment || [];
    var aPONotes = oResult.PONote || [];
    var aItemNotes = oResult.ItemNote || [];

    var mUpdateBundles = Object.create(null);
    var aCreateBundles = [];
    var aAllBundles = [];

    if (!aHeaders.length) {
        throw new Error("No PO header rows found.");
    }

    aHeaders.forEach(function (h) {
        var sPO = _v(h.PurchaseOrder);
        var oBundle = {
            header: _mapHeader(h),
            items: [],
            scheduleLines: [],
            accountAssign: [],
            poNotes: [],
            itemNotes: []
        };

        if (sPO) {
            if (mUpdateBundles[sPO]) {
                throw new Error("Duplicate header for PurchaseOrder " + sPO);
            }
            mUpdateBundles[sPO] = oBundle;
        } else {
            aCreateBundles.push(oBundle);
        }

        aAllBundles.push(oBundle);
    });

    // exact matching for updates
    aItems.forEach(function (r) {
        var sPO = _v(r.PurchaseOrder);
        if (sPO && mUpdateBundles[sPO]) {
            mUpdateBundles[sPO].items.push(_mapItem(r));
        }
    });

    aSched.forEach(function (r) {
        var sPO = _v(r.PurchaseOrder);
        if (sPO && mUpdateBundles[sPO]) {
            mUpdateBundles[sPO].scheduleLines.push(_mapScheduleLine(r));
        }
    });

    aAcct.forEach(function (r) {
        var sPO = _v(r.PurchaseOrder);
        if (sPO && mUpdateBundles[sPO]) {
            mUpdateBundles[sPO].accountAssign.push(_mapAccountAssign(r));
        }
    });

    aPONotes.forEach(function (r) {
        var sPO = _v(r.PurchaseOrder);
        if (sPO && mUpdateBundles[sPO]) {
            mUpdateBundles[sPO].poNotes.push(_mapPONote(r));
        }
    });

    aItemNotes.forEach(function (r) {
        var sPO = _v(r.PurchaseOrder);
        if (sPO && mUpdateBundles[sPO]) {
            mUpdateBundles[sPO].itemNotes.push(_mapItemNote(r));
        }
    });

    // create grouping inference
    var aBlankItems = aItems.filter(function (r) { return !_v(r.PurchaseOrder); });
    var aBlankSched = aSched.filter(function (r) { return !_v(r.PurchaseOrder); });
    var aBlankAcct = aAcct.filter(function (r) { return !_v(r.PurchaseOrder); });
    var aBlankPONotes = aPONotes.filter(function (r) { return !_v(r.PurchaseOrder); });
    var aBlankItemNotes = aItemNotes.filter(function (r) { return !_v(r.PurchaseOrder); });

    _assignGroupsToCreateBundles(
        aCreateBundles,
        _splitRowsByReset(aBlankItems, _seqItem),
        "items",
        _mapItem
    );

    _assignCreateChildRowsByItem(
        aCreateBundles,
        aBlankSched,
        "scheduleLines",
        _mapScheduleLine,
        _seqSchedule
    );

    _assignCreateChildRowsByItem(
        aCreateBundles,
        aBlankAcct,
        "accountAssign",
        _mapAccountAssign,
        _seqAccount
    );

    _assignSequentialRowsToCreateBundles(
        aCreateBundles,
        aBlankPONotes,
        "poNotes",
        _mapPONote
    );

    _assignCreateChildRowsByItem(
        aCreateBundles,
        aBlankItemNotes,
        "itemNotes",
        _mapItemNote,
        _seqItemNote
    );

    return {
        purchaseOrders: aAllBundles
    };
}

    // ═══════════════════════════════════════════════════════════════
    // SEND TO BACKEND  — POST to ZCL_PO_UPLOAD_HANDLER
    // ═══════════════════════════════════════════════════════════════
function _sendToBackend(oResult, sFileName, oView) {
    var oPayload;

    try {
        oPayload = _buildNestedPayload(oResult);
    } catch (e) {
        MessageBox.error("Grouping error:\n\n" + (e.message || String(e)));
        return;
    }

    var iTotal = (oPayload.purchaseOrders || []).length;
    if (!iTotal) {
        MessageBox.warning("No purchase orders found to upload.");
        return;
    }

    _openProgressDlg(oView, iTotal);
    _updateProgress(0, iTotal, "Sending to backend…");

    fetch(UPLOAD_URL, {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            "X-Filename": sFileName || ""
        },
        body: JSON.stringify(oPayload)
    })
    .then(function (r) {
        return r.text().then(function (sRaw) {
            if (!r.ok) {
                var oErr = {};
                try { oErr = JSON.parse(sRaw); } catch (e) {}
                throw new Error(
                    oErr.error ||
                    ("HTTP " + r.status + ": " + sRaw.slice(0, 500))
                );
            }
            return JSON.parse(sRaw);
        });
    })
    .then(function (oData) {
        _closeProgressDlg();

        var aResults = (oData.results || []).map(_normalizeBackendResult);
        var aSuccess = aResults.filter(function (r) { return r.success; });
        var aFailed = aResults.filter(function (r) { return !r.success; });

        _openResultDialog(aSuccess, aFailed, oView);

        var oModel = oView ? oView.getModel() : null;
        if (oModel) {
            oModel.refresh();
        }
    })
    .catch(function (e) {
        _closeProgressDlg();
        MessageBox.error("Upload failed:\n\n" + (e.message || String(e)));
    });
}
    // ═══════════════════════════════════════════════════════════════
    // RESULT DIALOG  (partial success / failures)
    // ═══════════════════════════════════════════════════════════════
   function _openResultDialog(aSuccess, aFailed, oView) {
    var oModel = new JSONModel({
        successRows: aSuccess || [],
        failedRows: aFailed || [],
        successCount: (aSuccess || []).length,
        failedCount: (aFailed || []).length
    });

    function makeSuccessTable() {
        var oTable = new MTable({
            growing: true,
            growingScrollToLoad: true,
            fixedLayout: false,
            width: "100%",
            columns: [
                new Column({ header: new Label({ text: "Status" }), width: "8rem" }),
                new Column({ header: new Label({ text: "Action" }), width: "8rem" }),
                new Column({ header: new Label({ text: "Input PO" }), width: "10rem" }),
                new Column({ header: new Label({ text: "Created / Updated PO" }), width: "12rem" }),
                new Column({ header: new Label({ text: "Sheet" }), width: "12rem" }),
                new Column({ header: new Label({ text: "Line" }), width: "7rem" })
            ]
        });

        oTable.setModel(oModel);

        oTable.bindItems({
            path: "/successRows",
            template: new ColumnListItem({
                cells: [
                    new ObjectStatus({ text: "SUCCESS", state: "Success", icon: "sap-icon://accept" }),
                    new Text({ text: "{action}" }),
                    new Text({ text: "{poInput}" }),
                    new Text({ text: "{poCreated}" }),
                    new Text({ text: "{sheet}" }),
                    new Text({ text: "{line}" })
                ]
            })
        });

        return oTable;
    }

    function makeFailedTable() {
        var oTable = new MTable({
            growing: true,
            growingScrollToLoad: true,
            fixedLayout: false,
            width: "100%",
            columns: [
                new Column({ header: new Label({ text: "Status" }), width: "8rem" }),
                new Column({ header: new Label({ text: "Input PO" }), width: "10rem" }),
                new Column({ header: new Label({ text: "Sheet" }), width: "12rem" }),
                new Column({ header: new Label({ text: "Line" }), width: "7rem" }),
                new Column({ header: new Label({ text: "Entity" }), width: "10rem" }),
                new Column({ header: new Label({ text: "Item" }), width: "8rem" }),
                new Column({ header: new Label({ text: "Field" }), width: "12rem" }),
                new Column({ header: new Label({ text: "Error" }), width: "24rem" }),
                new Column({ header: new Label({ text: "What user must do" }), width: "24rem" })
            ]
        });

        oTable.setModel(oModel);

        oTable.bindItems({
            path: "/failedRows",
            template: new ColumnListItem({
                cells: [
                    new ObjectStatus({ text: "FAILED", state: "Error", icon: "sap-icon://error" }),
                    new Text({ text: "{poInput}" }),
                    new Text({ text: "{sheet}" }),
                    new Text({ text: "{line}" }),
                    new Text({ text: "{entity}" }),
                    new Text({ text: "{item}" }),
                    new Text({ text: "{field}" }),
                    new Text({ text: "{error}", wrapping: true }),
                    new Text({ text: "{fix}", wrapping: true })
                ]
            })
        });

        return oTable;
    }

    var oDialog = new Dialog({
        title: "PO Upload Report",
        stretch: true,
        resizable: true,
        draggable: true,
        contentWidth: "100%",
        contentHeight: "100%",
        content: [
            new VBox({
                width: "100%",
                items: [
                    new HBox({
                        justifyContent: "SpaceBetween",
                        width: "100%",
                        items: [
                            new ObjectStatus({
                                text: "{/successCount} succeeded",
                                state: "Success",
                                icon: "sap-icon://accept"
                            }),
                            new ObjectStatus({
                                text: "{/failedCount} failed",
                                state: "{= ${/failedCount} > 0 ? 'Error' : 'None' }",
                                icon: "sap-icon://error"
                            })
                        ]
                    }),
                    new sap.m.MessageStrip({
                        text: "Review the results below. Green lines were processed successfully. Red lines contain the exact issue and what the user must correct in the file.",
                        type: "Information",
                        showIcon: true
                    }),
                    new sap.m.IconTabBar({
                        expandable: false,
                        items: [
                            new sap.m.IconTabFilter({
                                text: "Successful",
                                count: "{/successCount}",
                                icon: "sap-icon://accept",
                                content: [
                                    new ScrollContainer({
                                        height: "78vh",
                                        vertical: true,
                                        horizontal: true,
                                        content: [makeSuccessTable()]
                                    })
                                ]
                            }),
                            new sap.m.IconTabFilter({
                                text: "Failed",
                                count: "{/failedCount}",
                                icon: "sap-icon://error",
                                content: [
                                    new ScrollContainer({
                                        height: "78vh",
                                        vertical: true,
                                        horizontal: true,
                                        content: [makeFailedTable()]
                                    })
                                ]
                            })
                        ]
                    })
                ]
            })
        ],
        beginButton: new Button({
            type: "Emphasized",
            text: "Close",
            press: function () {
                oDialog.close();
            }
        }),
        afterClose: function () {
            oDialog.destroy();
        }
    });

    oDialog.setModel(oModel);

    if (oView) {
        oView.addDependent(oDialog);
    }
    oDialog.open();
}

    // ═══════════════════════════════════════════════════════════════
    // HISTORY PAGE — fetches GET /zhttp_po_upload?action=history
    // The ABAP handler needs a GET branch (see note below)
    // ═══════════════════════════════════════════════════════════════
    function _showHistoryDialog(oView) {
        // Show loading state immediately
        var oLoadingDialog = new Dialog({
            title: "Upload History",
            contentWidth: "900px",
            contentHeight: "520px",
            resizable: true,
            draggable: true,
            content: [new VBox({ alignItems: "Center", justifyContent: "Center", height: "200px",
                items: [new sap.m.BusyIndicator({ size: "2rem" }), new Text({ text: "Loading history…" })] })],
            endButton: new Button({ text: "Close", press: function () { oLoadingDialog.close(); } }),
            afterClose: function () { oLoadingDialog.destroy(); }
        });
        if (oView && oView.addDependent) { oView.addDependent(oLoadingDialog); }
        oLoadingDialog.open();

        // Fetch history from backend
        fetch(UPLOAD_URL + "?action=history", {
            method: "GET",
            headers: { "Content-Type": "application/json" }
        })
        .then(function (r) {
            if (!r.ok) { throw new Error("HTTP " + r.status); }
            return r.json();
        })
        .then(function (oData) {
            oLoadingDialog.close();
            _renderHistoryDialog(oData.sessions || [], oView);
        })
        .catch(function (e) {
            oLoadingDialog.close();
            MessageBox.error("Could not load history:\n\n" + (e.message || String(e)));
        });
    }

    function _renderHistoryDialog(aSessions, oView) {
        if (!aSessions.length) {
            MessageBox.information("No upload sessions found yet.\nUpload a file first to see history here.");
            return;
        }

        function esc(s) {
            if (s === null || s === undefined) { return ""; }
            return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        }

        // Build HTML table of sessions
        function buildSessionsHtml(aRows) {
            var sb = ['<table style="border-collapse:collapse;width:100%;font-size:13px;font-family:Arial,sans-serif;">'];
            sb.push('<thead><tr style="background:#1A56E8;color:#fff;position:sticky;top:0;z-index:2;">');
            ["Timestamp", "Uploaded by", "File", "Processed", "Success", "Errors", "PO Input", "PO Result", "Action", "Status", "Message"].forEach(function (h) {
                sb.push('<th style="padding:7px 10px;border:1px solid #1248c2;white-space:nowrap;text-align:left;">' + h + '</th>');
            });
            sb.push('</tr></thead><tbody>');
            aRows.forEach(function (r, idx) {
                var bg      = idx % 2 === 0 ? "#fff" : "#f5f7fa";
                var bOk     = r.success === "X" || r.success === true || r.success === "true";
                var sColor  = bOk ? "#1b7b34" : "#bb0000";
                var sStatus = bOk ? "Success" : "Error";
                sb.push('<tr style="background:' + bg + '">');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;white-space:nowrap;">' + esc(r.sessionTimestamp || r.session_timestamp || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;">' + esc(r.uploadedBy || r.uploaded_by || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;max-width:150px;overflow:hidden;text-overflow:ellipsis;" title="' + esc(r.fileName || r.file_name || "") + '">' + esc(r.fileName || r.file_name || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;text-align:center;">' + esc(r.totalProcessed || r.total_processed || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;text-align:center;color:#1b7b34;font-weight:bold;">' + esc(r.totalSuccess || r.total_success || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;text-align:center;color:#bb0000;font-weight:bold;">' + esc(r.totalErrors || r.total_errors || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;">' + esc(r.purchaseOrderInput  || r.purchase_order_input  || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;font-weight:bold;">' + esc(r.purchaseOrderResult || r.purchase_order_result || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;">' + esc(r.action || "") + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;color:' + sColor + ';font-weight:bold;">' + sStatus + '</td>');
                sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;max-width:220px;overflow:hidden;text-overflow:ellipsis;" title="' + esc(r.message || "") + '">' + esc(r.message || "") + '</td>');
                sb.push('</tr>');
            });
            sb.push('</tbody></table>');
            return sb.join("");
        }

        var sWrapperId  = "univ-hist-wrap-" + Date.now();
        var sCounterId  = "univ-hist-cnt-"  + Date.now();
        var aFiltered   = aSessions.slice(); // copy for search

        var oSearchField = new sap.m.SearchField({
            placeholder: "Search by user, PO, file...", width: "300px",
            liveChange: function (oEvent) {
                var s = oEvent.getParameter("newValue").toLowerCase().trim();
                aFiltered = s ? aSessions.filter(function (r) {
                    return [r.uploadedBy, r.uploaded_by, r.purchaseOrderInput, r.purchase_order_input,
                            r.purchaseOrderResult, r.purchase_order_result, r.fileName, r.file_name, r.action, r.message]
                        .some(function (v) { return v && String(v).toLowerCase().indexOf(s) !== -1; });
                }) : aSessions.slice();
                var oWrapper = document.getElementById(sWrapperId);
                if (oWrapper) {
                    var oOld = oWrapper.querySelector("table");
                    if (oOld) {
                        var div = document.createElement("div");
                        div.innerHTML = buildSessionsHtml(aFiltered);
                        oOld.parentNode.replaceChild(div.firstChild, oOld);
                    }
                    var cnt = document.getElementById(sCounterId);
                    if (cnt) { cnt.textContent = "Showing " + aFiltered.length + " / " + aSessions.length + " records"; }
                }
            }
        });

        // Summary counts
        var iSuccess = aSessions.filter(function (r) { return r.success === "X" || r.success === true || r.success === "true"; }).length;
        var iErrors  = aSessions.length - iSuccess;

        var oDialog = new Dialog({
            title: "Upload History",
            contentWidth: "92%",
            contentHeight: "560px",
            resizable: true,
            draggable: true,
            verticalScrolling: false,
            horizontalScrolling: false,
            content: [new VBox({ width: "100%", items: [
                // Summary bar
                new HBox({ justifyContent: "SpaceBetween", wrap: "Wrap", width: "100%", style: "margin-bottom:8px", items: [
                    new ObjectStatus({ text: aSessions.length + " total records", state: "Information", icon: "sap-icon://history" }),
                    new ObjectStatus({ text: iSuccess + " succeeded",            state: "Success",     icon: "sap-icon://accept" }),
                    new ObjectStatus({ text: iErrors  + " failed",               state: iErrors > 0 ? "Error" : "None", icon: "sap-icon://error" })
                ]}),
                // Toolbar with search
                new sap.m.Toolbar({ content: [
                    new sap.m.ToolbarSpacer(),
                    oSearchField
                ]}),
                // Scrollable table
                new sap.ui.core.HTML({
                    content: '<div id="' + sWrapperId + '" style="width:100%;height:420px;overflow:auto;border:1px solid #e0e0e0;">' +
                             '<div id="' + sCounterId + '" style="padding:4px 8px;font-size:12px;background:#fafafa;border-bottom:1px solid #eee;position:sticky;top:0;z-index:1;">Total: ' + aSessions.length + ' records</div>' +
                             buildSessionsHtml(aSessions) + '</div>',
                    preferDOM: true,
                    sanitizeContent: false
                })
            ]})],
            endButton: new Button({ text: "Close", press: function () { oDialog.close(); } }),
            afterClose: function () { oDialog.destroy(); }
        });
        if (oView && oView.addDependent) { oView.addDependent(oDialog); }
        oDialog.open();
    }

    // ═══════════════════════════════════════════════════════════════
    // GET VIEW HELPER
    // ═══════════════════════════════════════════════════════════════
    function _getView(oContext) {
        var oView = null;
        var aStrategies = [
            function () { return oContext.getExtensionAPI && oContext.getExtensionAPI().getEditFlow && oContext.getExtensionAPI().getEditFlow().getView(); },
            function () { return oContext.getExtensionAPI && oContext.getExtensionAPI().getView && oContext.getExtensionAPI().getView(); },
            function () { return oContext.base && oContext.base.getExtensionAPI && oContext.base.getExtensionAPI().getView(); },
            function () { return oContext.getView && oContext.getView(); },
            function () { return oContext.base && oContext.base.getView && oContext.base.getView(); }
        ];
        aStrategies.forEach(function (fn) {
            if (!oView) { try { oView = fn(); } catch (e) { /* ignore */ } }
        });
        return oView;
    }

    // ═══════════════════════════════════════════════════════════════
    // CONTROLLER EXTENSION RETURN OBJECT
    // ═══════════════════════════════════════════════════════════════
    return {

        // ─────────────────────────────────────────────────────────
        // BUTTON 1 — DOWNLOAD TEMPLATE
        // ─────────────────────────────────────────────────────────
        onDownloadTemplate: function () {
            try {
                _downloadFile(_buildTemplateUrl(), TEMPLATE_FILENAME);
            } catch (e) {
                MessageBox.error("Download failed: " + e.message);
            }
        },

        // ─────────────────────────────────────────────────────────
        // BUTTON 2 — UPLOAD EXCEL / CSV
        // ─────────────────────────────────────────────────────────
        onUploadExcel: function () {
            var that  = this;
            var oView = _getView(this);
            _registerDragDrop(oView, this);

            var oInput = document.createElement("input");
            oInput.type = "file"; oInput.accept = ".csv,.xlsx,.xls"; oInput.style.display = "none";
            document.body.appendChild(oInput);

            oInput.addEventListener("change", function (e) {
                var oFile = e.target.files && e.target.files[0];
                document.body.removeChild(oInput);
                if (!oFile) { return; }
                var sExt = oFile.name.split(".").pop().toLowerCase();
                if (["csv", "xlsx", "xls"].indexOf(sExt) === -1) { MessageBox.error("Only .csv, .xlsx, or .xls accepted."); return; }

                _showBusy(oView, "Reading '" + oFile.name + "'…");

                if (sExt === "csv") {
                    var oReader = new FileReader();
                    oReader.onload = function (ev) {
                        _hideBusy();
                        try { _showVisualizationDialog(_parseCsv(ev.target.result), oFile.name, oView, false, that); }
                        catch (oErr) { MessageBox.error("CSV parse failed:\n\n" + oErr.message); }
                    };
                    oReader.onerror = function () { _hideBusy(); MessageBox.error("Could not read the file."); };
                    oReader.readAsText(oFile, "UTF-8");
                } else {
                    var bDone = false;
                    var iGuard = setTimeout(function () {
                        if (!bDone) { _hideBusy(); MessageBox.error("Excel loading timed out. Try converting to CSV."); }
                    }, 15000);

                    _loadXlsxLibrary()
                        .then(function () { return _parseExcel(oFile); })
                        .then(function (oResult) {
                            bDone = true; clearTimeout(iGuard); _hideBusy();
                            if (oResult._generic) { _showVisualizationDialog(oResult.rows, oFile.name, oView, true, that); }
                            else { _onTemplateParsed(oResult, oFile.name, oView, that); }
                        })
                        .catch(function (err) {
                            bDone = true; clearTimeout(iGuard); _hideBusy();
                            MessageBox.error("Excel parse failed:\n\n" + (err.message || String(err)));
                        });
                }
            });
            setTimeout(function () { oInput.click(); }, 50);
        },

        // ─────────────────────────────────────────────────────────
        // BUTTON 3 — UPLOAD HISTORY
        // ─────────────────────────────────────────────────────────
        onShowHistory: function () {
            var oView = _getView(this);
            _showHistoryDialog(oView);
        },

        // ─────────────────────────────────────────────────────────
        // BUTTON 4 — PROCESS POs  (existing S/4 action binding)
        // ─────────────────────────────────────────────────────────
        onProcessPOs: function () {
            var that     = this;
            var oView    = _getView(this);
            var aContexts = [];

            try {
                var oExtAPI = this.getExtensionAPI ? this.getExtensionAPI() : null;
                if (oExtAPI && typeof oExtAPI.getSelectedContexts === "function") {
                    var aIds = ["fe::table::PurchaseOrder::LineItem", "fe::table::PurchaseOrder::LineItem-innerTable"];
                    for (var i = 0; i < aIds.length && !aContexts.length; i++) {
                        try { var a = oExtAPI.getSelectedContexts(aIds[i]); if (a && a.length) { aContexts = a; } } catch (e) { /* ignore */ }
                    }
                }
            } catch (e) { /* ignore */ }

            if (!aContexts.length && oView) {
                ["fe::table::PurchaseOrder::LineItem", "fe::table::PurchaseOrder::LineItem-innerTable"].forEach(function (id) {
                    if (aContexts.length) { return; }
                    try {
                        var oTbl = oView.byId(id);
                        if (!oTbl) { return; }
                        aContexts = typeof oTbl.getSelectedContexts === "function"
                            ? oTbl.getSelectedContexts()
                            : (oTbl.getSelectedItems ? oTbl.getSelectedItems().map(function (it) { return it.getBindingContext(); }).filter(Boolean) : []);
                    } catch (e) { /* ignore */ }
                });
            }

            if (!aContexts.length) { MessageBox.warning("No rows selected. Use the checkboxes to select Purchase Orders."); return; }

            var aEligible = aContexts.filter(function (c) { var s = c.getProperty("ProcessingStatus"); return !s || s === "PENDING" || s === "ERROR"; });
            if (!aEligible.length) { MessageBox.information("All selected records are already SUCCESS."); return; }

            MessageBox.confirm(
                aEligible.length + " record(s) will be processed.\n\n• Blank PO Number → CREATE\n• Filled PO Number → UPDATE\n\nProceed?",
                {
                    title: "Confirm: Process Purchase Orders",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.YES,
                    onClose: function (s) {
                        if (s === MessageBox.Action.YES) { that._executeProcessPOs(aEligible, oView); }
                    }
                }
            );
        },

        _executeProcessPOs: function (aContexts, oView) {
            var oModel = oView ? oView.getModel() : null;
            if (!oModel) { MessageBox.error("Could not access OData model"); return; }
            var iTotal = aContexts.length, iDone = 0;
            _openProgressDlg(oView, iTotal);
            Promise.all(aContexts.map(function (oCtx) {
                var sPO = oCtx.getProperty("PurchaseOrder");
                var oOp = oModel.bindContext("ProcessPOs(...)", oCtx, { $$inheritExpandSelect: true });
                return oOp.execute()
                    .then(function () { iDone++; _updateProgress(iDone, iTotal, "Processed PO " + sPO); return { success: true, poNumber: sPO }; })
                    .catch(function (e) { iDone++; _updateProgress(iDone, iTotal, "Failed: " + sPO); return { success: false, poNumber: sPO, error: e.message || String(e) }; });
            })).then(function (aRes) {
                _closeProgressDlg();
                var iOK   = aRes.filter(function (r) { return r.success;  }).length;
                var iFail = aRes.filter(function (r) { return !r.success; }).length;
                if (iFail) {
                    MessageBox.warning(iOK + " succeeded, " + iFail + " failed:\n\n" +
                        aRes.filter(function (r) { return !r.success; }).map(function (r) { return "• PO " + (r.poNumber || "?") + ": " + r.error; }).join("\n"));
                } else {
                    MessageToast.show(iOK + " PO(s) processed successfully.");
                }
                oModel.refresh();
            });
        }
    };
});