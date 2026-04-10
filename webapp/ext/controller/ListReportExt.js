/**
 * @fileoverview  PO Mass Upload — List Report Extension  (FIXED)
 * @path          webapp/ext/controller/ListReportExt.controller.js
 *
 * BUGS FIXED:
 *   1. Progress dialog now always closes (forceClose in .then AND .catch)
 *   2. Progress dialog IDs are randomized — no more ID collision on re-open
 *   3. Success dialog shows created PO numbers
 *   4. OData model refreshed after batch so list reloads automatically
 *   5. Result dialog opens AFTER progress dialog is fully destroyed
 *   6. Error handling improved throughout
 *
 * Template sheets (row 4 = technical names, row 8+ = data):
 *   1 - PurchaseOrder       → header fields
 *   2 - PurchaseOrderItem   → item fields
 *   3 - ScheduleLine        → delivery schedule
 *   4 - AccountAssignment   → cost center / GL
 *   5 - PONote              → header notes
 *   6 - ItemNote            → item notes
 *   7 - SupplierAddress     → supplier address
 *
 * Backend: CAP service at /odata/v4/po/processBatch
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
    "sap/ui/model/json/JSONModel"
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
    var TEMPLATE_PATH     = "assets/Template/PO_Upload_Template Final.xlsx";
    var CAP_BATCH_URL     = "/odata/v4/po/processBatch";

    var SHEET_MAP = {
        "1 - PurchaseOrder":     "PurchaseOrder",
        "2 - PurchaseOrderItem": "PurchaseOrderItem",
        "3 - ScheduleLine":      "ScheduleLine",
        "4 - AccountAssignment": "AccountAssignment",
        "5 - PONote":            "PONote",
        "6 - ItemNote":          "ItemNote",
        "7 - SupplierAddress":   "SupplierAddress"
    };

    var HEADER_ROW_IDX = 3; // Row 4  = SAP technical field names
    var DATA_START_IDX = 7; // Row 8+ = user data

    // ═══════════════════════════════════════════════════════════════
    // LOGGING
    // ═══════════════════════════════════════════════════════════════
    var _P = "[UniversAP PO Upload] ";
    function _log(m, d)  { d !== undefined ? console.log(_P + m, d)   : console.log(_P + m);   }
    function _warn(m, d) { d !== undefined ? console.warn(_P + m, d)  : console.warn(_P + m);  }
    function _err(m, d)  { d !== undefined ? console.error(_P + m, d) : console.error(_P + m); }

    // ═══════════════════════════════════════════════════════════════
    // BUSY DIALOG
    // ═══════════════════════════════════════════════════════════════
    var _oBusyDlg = null;

    function _showBusy(oView, sText) {
        // Always destroy previous instance to avoid ghost dialogs
        if (_oBusyDlg) {
            try {
                if (_oBusyDlg.isOpen()) { _oBusyDlg.close(); }
                _oBusyDlg.destroy();
            } catch (e) { /**/ }
            _oBusyDlg = null;
        }
        _oBusyDlg = new sap.m.BusyDialog({
            title: "Please wait",
            text:  sText || "Loading..."
        });
        if (oView && oView.addDependent) { oView.addDependent(_oBusyDlg); }
        _oBusyDlg.open();
    }

    function _hideBusy() {
        if (!_oBusyDlg) { return; }
        try {
            if (typeof _oBusyDlg.isOpen === "function" && _oBusyDlg.isOpen()) {
                _oBusyDlg.close();
            }
            _oBusyDlg.destroy();
        } catch (e) { _warn("_hideBusy error", e); }
        _oBusyDlg = null;
    }

    // ═══════════════════════════════════════════════════════════════
    // PROGRESS DIALOG
    // FIX 1: Randomized IDs to avoid collision on re-open
    // FIX 2: forceClose destroys synchronously before opening results
    // ═══════════════════════════════════════════════════════════════
    var _oProgressDlg   = null;
    var _sProgressBarId = null;
    var _sProgressTxtId = null;

    function _openProgressDlg(oView, iTotal) {
        _forceCloseProgressDlg(); // always clean up first

        var sUniq       = Date.now();
        _sProgressBarId = "__uPoBar_" + sUniq;
        _sProgressTxtId = "__uPoTxt_" + sUniq;

        var oBar = new ProgressIndicator({
            id:           _sProgressBarId,
            percentValue: 0,
            displayValue: "0 / " + iTotal,
            showValue:    true,
            state:        "Information",
            width:        "100%"
        });
        var oTxt = new Text({ id: _sProgressTxtId, text: "Starting…" });

        _oProgressDlg = new Dialog({
            title:        "Processing Purchase Orders",
            contentWidth: "420px",
            content:      [ new VBox({ items: [ oTxt, new VBox({ height: "12px" }), oBar ] }) ],
            endButton:    new Button({
                text:  "Hide",
                press: function () {
                    if (_oProgressDlg && _oProgressDlg.isOpen()) { _oProgressDlg.close(); }
                }
            })
        });

        if (oView && oView.addDependent) { oView.addDependent(_oProgressDlg); }
        _oProgressDlg.open();
    }

    function _updateProgress(iDone, iTotal, sMsg) {
        try {
            var oBar = sap.ui.getCore().byId(_sProgressBarId);
            var oTxt = sap.ui.getCore().byId(_sProgressTxtId);
            if (oBar) {
                var pct = iTotal > 0 ? Math.round((iDone / iTotal) * 100) : 100;
                oBar.setPercentValue(pct);
                oBar.setDisplayValue(iDone + " / " + iTotal);
                oBar.setState(pct >= 100 ? "Success" : "Information");
            }
            if (oTxt && sMsg) { oTxt.setText(sMsg); }
        } catch (e) { _warn("_updateProgress error", e); }
    }

    // FIX 2: Synchronous destroy so result dialog can immediately open
    function _forceCloseProgressDlg() {
        if (!_oProgressDlg) { return; }
        try {
            if (typeof _oProgressDlg.isOpen === "function" && _oProgressDlg.isOpen()) {
                _oProgressDlg.close();
            }
            _oProgressDlg.destroy();
        } catch (e) { _warn("Progress dlg destroy error", e); }
        _oProgressDlg   = null;
        _sProgressBarId = null;
        _sProgressTxtId = null;
    }

    // ═══════════════════════════════════════════════════════════════
    // CALL CAP BACKEND
    // FIX 3: Always close progress in both .then AND .catch
    // ═══════════════════════════════════════════════════════════════
    function _callCapBatch(aBatchItems, oView) {
        var iTotal = aBatchItems.length;
        _openProgressDlg(oView, iTotal);
        _updateProgress(0, iTotal, "Sending " + iTotal + " PO(s) to SAP...");

        return fetch(CAP_BATCH_URL, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ items: aBatchItems })
        })
        .then(function (oResp) {
            if (!oResp.ok) {
                return oResp.json()
                    .catch(function () { throw new Error("HTTP " + oResp.status); })
                    .then(function (oErr) {
                        throw new Error((oErr.error && oErr.error.message) || "HTTP " + oResp.status);
                    });
            }
            return oResp.json();
        })
        .then(function (oData) {
            _updateProgress(iTotal, iTotal, "Complete!");
            _forceCloseProgressDlg(); // FIX 3a: close before showing results
            return oData.value || oData;
        })
        .catch(function (err) {
            _forceCloseProgressDlg(); // FIX 3b: close on error too
            throw err;
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // SHOW RESULTS
    // FIX 4: Show PO numbers in success message
    // FIX 5: Refresh OData model so list reloads
    // ═══════════════════════════════════════════════════════════════
    function _showResults(aResults, oView, oController) {
        var aFailed  = [];
        var aSuccess = [];

        aResults.forEach(function (oRes) {
            if (oRes.status === "P") {
                aSuccess.push(oRes);
            } else {
                aFailed.push({
                    poNumber: oRes.poNumber || "(new)",
                    row:      oRes.index + 1,
                    error:    oRes.message
                });
            }
        });

        // FIX 5: Refresh list — try ExtensionAPI first (best for FE V4), then model
        setTimeout(function () {
            try {
                var oCtrl = oController || (oView && oView.getController && oView.getController());
                if (oCtrl && oCtrl.getExtensionAPI) {
                    var oApi = oCtrl.getExtensionAPI();
                    if (oApi && typeof oApi.refresh === "function") {
                        oApi.refresh();
                        _log("ExtensionAPI.refresh() — list reloaded");
                        return;
                    }
                }
            } catch (e) { _warn("ExtAPI refresh failed", e); }
            try {
                var oMdl = oView && oView.getModel();
                if (oMdl && typeof oMdl.refresh === "function") {
                    oMdl.refresh();
                    _log("oModel.refresh() called");
                }
            } catch (e) { _warn("Model refresh failed", e); }
        }, 300);

        // Always open the full result dialog so PO numbers are visible
        _openResultDialog(aSuccess, aFailed, oView);
    }

    function _openResultDialog(aSuccess, aFailed, oView) {
        var iSuccess = aSuccess.length;
        var iFailed  = aFailed.length;

        // ── Success list ──────────────────────────────────────────
        var oSuccessList = new List({ showNoData: false });
        aSuccess.forEach(function (oRes) {
            oSuccessList.addItem(new StandardListItem({
                title:       "PO: " + (oRes.poNumber || "(no number returned)"),
                description: oRes.message || "Created successfully",
                icon:        "sap-icon://accept",
                iconInset:   false,
                infoState:   "Success",
                info:        "✓"
            }));
        });

        // ── Failed list ───────────────────────────────────────────
        var oFailedList = new List({ showNoData: false });
        aFailed.forEach(function (f) {
            oFailedList.addItem(new StandardListItem({
                title:       "Row " + f.row + " — PO: " + (f.poNumber || "(new)"),
                description: f.error,
                icon:        "sap-icon://error",
                iconInset:   false,
                infoState:   "Error",
                info:        "✗"
            }));
        });

        // ── Summary bar ───────────────────────────────────────────
        var oSummary = new HBox({
            justifyContent: "SpaceBetween",
            width:          "100%",
            items: [
                new VBox({ items: [
                    new ObjectStatus({
                        text:  iSuccess + " Succeeded",
                        state: iSuccess > 0 ? "Success" : "None",
                        icon:  "sap-icon://accept",
                        inverted: iSuccess > 0
                    })
                ]}),
                new VBox({ items: [
                    new ObjectStatus({
                        text:  iFailed + " Failed",
                        state: iFailed > 0 ? "Error" : "None",
                        icon:  iFailed > 0 ? "sap-icon://error" : "sap-icon://accept",
                        inverted: iFailed > 0
                    })
                ]})
            ]
        });

        // ── Build content items ───────────────────────────────────
        var aContentItems = [ oSummary, new VBox({ height: "12px" }) ];

        if (iSuccess > 0) {
            aContentItems.push(
                new sap.m.Title({ text: "✅ Created / Updated POs:", level: "H5" }),
                new VBox({ height: "4px" }),
                new ScrollContainer({
                    height:   iFailed > 0 ? "160px" : "260px",
                    vertical: true,
                    content:  [ oSuccessList ]
                }),
                new VBox({ height: "10px" })
            );
        }

        if (iFailed > 0) {
            aContentItems.push(
                new sap.m.Title({ text: "❌ Failed Records:", level: "H5" }),
                new VBox({ height: "4px" }),
                new ScrollContainer({
                    height:   iSuccess > 0 ? "160px" : "260px",
                    vertical: true,
                    content:  [ oFailedList ]
                })
            );
        }

        var oDialog = new Dialog({
            title:        iSuccess > 0 && iFailed === 0
                ? "✅ Upload Complete — All Succeeded!"
                : iFailed > 0 && iSuccess === 0
                    ? "❌ Upload Complete — All Failed"
                    : "⚠ Upload Complete — Partial Success",
            contentWidth:  "580px",
            contentHeight: "500px",
            resizable:     true,
            verticalScrolling: false,
            state: iSuccess > 0 && iFailed === 0 ? "Success"
                 : iFailed  > 0 && iSuccess === 0 ? "Error"
                 : "Warning",
            content: [ new VBox({ width: "100%", items: aContentItems }) ],
            beginButton: new Button({
                type:  "Emphasized",
                text:  "Close",
                press: function () { oDialog.close(); }
            }),
            afterClose: function () { oDialog.destroy(); }
        });

        if (oView && oView.addDependent) { oView.addDependent(oDialog); }
        oDialog.open();
    }

    // ═══════════════════════════════════════════════════════════════
    // SHEETJS LOADER
    // ═══════════════════════════════════════════════════════════════
    function _loadXlsxLibrary() {
        return new Promise(function (resolve, reject) {
            if (window.XLSX) { resolve(window.XLSX); return; }
            var bTimedOut = false;
            var iTimeout  = setTimeout(function () {
                bTimedOut = true;
                reject(new Error("Timeout loading SheetJS (8s). Check internet/CSP."));
            }, 8000);
            var aCdns = [
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
            ];
            var iIdx = 0;
            function tryNext() {
                if (bTimedOut || iIdx >= aCdns.length) {
                    if (!bTimedOut) { clearTimeout(iTimeout); reject(new Error("SheetJS load failed")); }
                    return;
                }
                var sUrl = aCdns[iIdx++];
                var oScr = document.createElement("script");
                oScr.src = sUrl; oScr.async = true;
                oScr.onload = function () {
                    if (bTimedOut) { return; }
                    if (window.XLSX) { clearTimeout(iTimeout); resolve(window.XLSX); }
                    else { if (oScr.parentNode) { document.head.removeChild(oScr); } tryNext(); }
                };
                oScr.onerror = function () {
                    if (bTimedOut) { return; }
                    if (oScr.parentNode) { document.head.removeChild(oScr); }
                    tryNext();
                };
                document.head.appendChild(oScr);
            }
            tryNext();
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // EXCEL PARSER
    // ═══════════════════════════════════════════════════════════════
    function _parseExcel(oFile) {
        return new Promise(function (resolve, reject) {
            var oReader = new FileReader();
            oReader.onload = function (e) {
                try {
                    var oData     = new Uint8Array(e.target.result);
                    var oWorkbook = XLSX.read(oData, { type: "array", cellDates: true });
                    _log("Sheets: " + oWorkbook.SheetNames.join(", "));

                    var bIsTemplate = oWorkbook.SheetNames.some(function (n) {
                        return SHEET_MAP.hasOwnProperty(n);
                    });

                    if (!bIsTemplate) {
                        var oSheet   = oWorkbook.Sheets[oWorkbook.SheetNames[0]];
                        var aGeneric = XLSX.utils.sheet_to_json(oSheet, { header: 1, defval: "", raw: false });
                        if (!aGeneric || aGeneric.length < 2) {
                            reject(new Error("File is empty or has no data rows."));
                            return;
                        }
                        resolve({ _generic: true, rows: aGeneric });
                        return;
                    }

                    var oResult = {}, iTotalRows = 0;
                    oWorkbook.SheetNames.forEach(function (sName) {
                        var sKey = SHEET_MAP[sName];
                        if (!sKey) { return; }
                        var oSheet = oWorkbook.Sheets[sName];
                        if (!oSheet) { return; }
                        var aRaw     = XLSX.utils.sheet_to_json(oSheet, { header: 1, defval: "", raw: false });
                        var aHeaders = (aRaw[HEADER_ROW_IDX] || []).map(function (h) { return h ? String(h).trim() : ""; });
                        var aRows    = [];
                        for (var i = DATA_START_IDX; i < aRaw.length; i++) {
                            var aRow = aRaw[i] || [], oRow = {}, bEmpty = true;
                            for (var j = 0; j < aHeaders.length; j++) {
                                if (!aHeaders[j]) { continue; }
                                var sVal = String(aRow[j] || "").trim();
                                oRow[aHeaders[j]] = sVal;
                                if (sVal) { bEmpty = false; }
                            }
                            if (!bEmpty) { aRows.push(oRow); }
                        }
                        _log(sName + ": " + aRows.length + " rows");
                        oResult[sKey] = aRows;
                        iTotalRows   += aRows.length;
                    });

                    if (!iTotalRows) {
                        reject(new Error("No data found.\n\nFill in data starting from row 8 on each sheet."));
                        return;
                    }
                    resolve(oResult);
                } catch (oErr) { _err("Excel parse error", oErr); reject(oErr); }
            };
            oReader.onerror = function () { reject(new Error("Could not read the file.")); };
            oReader.readAsArrayBuffer(oFile);
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // BUILD BATCH ITEMS — joins all sheets by PurchaseOrder key
    // ═══════════════════════════════════════════════════════════════
    function _buildBatchItems(oResult) {
        var aHeaders   = oResult.PurchaseOrder     || [];
        var aItems     = oResult.PurchaseOrderItem || [];
        var aSchedules = oResult.ScheduleLine      || [];
        var aAccounts  = oResult.AccountAssignment || [];
        var aPoNotes   = oResult.PONote            || [];
        var aItemNotes = oResult.ItemNote          || [];

        if (!aHeaders.length) { return []; }

        return aHeaders.map(function (oHdr) {
            var sPO       = oHdr.PurchaseOrder || "";
            var oItem     = aItems.find(function (r) { return r.PurchaseOrder === sPO; })     || {};
            var oSched    = aSchedules.find(function (r) { return r.PurchaseOrder === sPO; }) || {};
            var oAcct     = aAccounts.find(function (r) { return r.PurchaseOrder === sPO; })  || {};
            var oPoNote   = aPoNotes.find(function (r) { return r.PurchaseOrder === sPO; })   || {};
            var oItemNote = aItemNotes.find(function (r) { return r.PurchaseOrder === sPO; }) || {};

            return {
                // Sheet 1
                PurchaseOrder:             sPO,
                PODocumentType:            oHdr.PurchaseOrderType         || "",
                CompanyCode:               oHdr.CompanyCode               || "",
                PurchasingOrganization:    oHdr.PurchasingOrganization    || "",
                PurchasingGroup:           oHdr.PurchasingGroup           || "",
                Supplier:                  oHdr.Supplier                  || "",
                DocumentCurrency:          oHdr.DocumentCurrency          || "",
                PurchaseOrderDate:         oHdr.PurchaseOrderDate         || null,
                ValidityStartDate:         oHdr.ValidityStartDate         || null,
                ValidityEndDate:           oHdr.ValidityEndDate           || null,
                PaymentTerms:              oHdr.PaymentTerms              || "",
                IncotermsClassification:   oHdr.IncotermsClassification   || "",
                IncotermsTransferLocation: oHdr.IncotermsTransferLocation || "",
                HeaderNote:                oPoNote.PlainLongText          || "",
                // Sheet 2
                PurchaseOrderItem:         oItem.PurchaseOrderItem         || "00010",
                Material:                  oItem.Material                  || "",
                MaterialGroup:             oItem.MaterialGroup             || "",
                Plant:                     oItem.Plant                     || "",
                StorageLocation:           oItem.StorageLocation           || "",
                OrderQuantity:             parseFloat(oItem.OrderQuantity)  || 0,
                PurchaseOrderQuantityUnit: oItem.PurchaseOrderQuantityUnit  || "EA",
                NetPriceAmount:            parseFloat(oItem.NetPriceAmount) || 0,
                AccountAssignmentCategory: oItem.AccountAssignmentCategory  || "",
                ProfitCenter:              oItem.ProfitCenter              || "",
                ItemNote:                  oItemNote.PlainLongText         || "",
                // Sheet 3
                DeliveryDate:              oSched.ScheduleLineDeliveryDate           || null,
                ScheduleLineOrderQuantity: parseFloat(oSched.ScheduleLineOrderQuantity) || 0,
                // Sheet 4
                CostCenter:                oAcct.CostCenter            || "",
                GlAccount:                 oAcct.GLAccount             || "",
                WbsElement:                oAcct.WBSElementExternalID  || ""
            };
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // TEMPLATE PREVIEW DIALOG
    // ═══════════════════════════════════════════════════════════════
    function _showTemplatePreview(oResult, sFileName, oView, oController) {
        var aEntityConfig = [
            { key: "PurchaseOrder",     label: "PO Header",       icon: "sap-icon://document" },
            { key: "PurchaseOrderItem", label: "Line Items",       icon: "sap-icon://list"     },
            { key: "ScheduleLine",      label: "Schedule Lines",   icon: "sap-icon://calendar" },
            { key: "AccountAssignment", label: "Acct Assignment",  icon: "sap-icon://account"  },
            { key: "PONote",            label: "PO Notes",         icon: "sap-icon://notes"    },
            { key: "ItemNote",          label: "Item Notes",       icon: "sap-icon://notes"    },
            { key: "SupplierAddress",   label: "Supplier Address", icon: "sap-icon://map"      }
        ];
        var aActive    = aEntityConfig.filter(function (e) { return (oResult[e.key] || []).length > 0; });
        var iTotalRows = aActive.reduce(function (n, e) { return n + oResult[e.key].length; }, 0);

        if (!iTotalRows) {
            MessageBox.warning("No data rows found in '" + sFileName + "'.\n\nFill in data starting from row 8 on each sheet.");
            return;
        }

        function esc(s) {
            return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        }
        function buildTable(aRows) {
            if (!aRows || !aRows.length) { return '<p style="padding:16px;color:#888;">No data rows.</p>'; }
            var activeCols = Object.keys(aRows[0]).filter(function (col) {
                return aRows.some(function (r) { return r[col] && r[col] !== ""; });
            });
            if (!activeCols.length) { return '<p style="padding:16px;color:#888;">All columns empty.</p>'; }
            var sb = ['<div style="overflow:auto;max-height:380px;"><table style="border-collapse:collapse;white-space:nowrap;font-size:12px;font-family:Arial,sans-serif;width:100%;"><thead><tr>',
                '<th style="background:#0070f2;color:#fff;padding:7px 10px;border:1px solid #005cbf;text-align:center;min-width:36px;">#</th>'];
            activeCols.forEach(function (col) {
                sb.push('<th style="background:#0070f2;color:#fff;padding:7px 10px;border:1px solid #005cbf;text-align:left;min-width:100px;" title="' + esc(col) + '">' + esc(col) + '</th>');
            });
            sb.push('</tr></thead><tbody>');
            aRows.forEach(function (oRow, idx) {
                var bg = idx % 2 === 0 ? "#fff" : "#f5f7fa";
                sb.push('<tr style="background:' + bg + '"><td style="padding:5px 8px;border:1px solid #e2e8f0;color:#94a3b8;text-align:center;">' + (idx + 1) + '</td>');
                activeCols.forEach(function (col) {
                    var val = oRow[col] || "", display = val.length > 35 ? val.slice(0, 35) + "…" : val;
                    sb.push('<td style="padding:5px 10px;border:1px solid #e2e8f0;max-width:200px;overflow:hidden;text-overflow:ellipsis;" title="' + esc(val) + '">' + esc(display) + '</td>');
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
            title:               "Data Preview — " + sFileName,
            contentWidth:        "90%",
            contentHeight:       "580px",
            resizable:           true,
            draggable:           true,
            verticalScrolling:   false,
            horizontalScrolling: false,
            content: [ new VBox({ width: "100%", items: [
                new HBox({
                    justifyContent: "SpaceBetween", wrap: "Wrap", width: "100%",
                    items: [
                        new VBox({ items: [ new Label({ text: "File" }),             new Text({ text: sFileName }) ] }),
                        new VBox({ items: [ new Label({ text: "Sheets" }),           new ObjectStatus({ text: String(aActive.length),  state: "Information" }) ] }),
                        new VBox({ items: [ new Label({ text: "Total rows" }),       new ObjectStatus({ text: String(iTotalRows),       state: "Success" }) ] }),
                        new VBox({ items: [ new Label({ text: "CREATE" }),           new ObjectStatus({ text: String(iCreates),         state: "Information" }) ] }),
                        new VBox({ items: [ new Label({ text: "UPDATE" }),           new ObjectStatus({ text: String(iUpdates),         state: iUpdates > 0 ? "Warning" : "None" }) ] })
                    ]
                }),
                new VBox({ height: "10px" }),
                new sap.m.MessageStrip({ text: "Review your data. Click a tab to inspect each sheet. Then click 'Process in SAP'.", type: "Information", showIcon: true }),
                new VBox({ height: "8px" }),
                new sap.m.IconTabBar({
                    expandable: false, stretchContentHeight: true,
                    items: aActive.map(function (oEnt) {
                        return new sap.m.IconTabFilter({
                            text: oEnt.label, count: String(oResult[oEnt.key].length), icon: oEnt.icon,
                            content: [ new sap.ui.core.HTML({ content: buildTable(oResult[oEnt.key]), preferDOM: true, sanitizeContent: false }) ]
                        });
                    })
                })
            ]}) ],
            beginButton: new Button({
                type: "Emphasized", text: "Process in SAP (" + iTotalRows + " rows)",
                press: function () { oDialog.close(); _processTemplateData(oResult, sFileName, oView, oController); }
            }),
            endButton: new Button({ text: "Cancel", press: function () { oDialog.close(); } }),
            afterClose: function () { oDialog.destroy(); }
        });
        if (oView && oView.addDependent) { oView.addDependent(oDialog); }
        oDialog.open();
    }

    // ═══════════════════════════════════════════════════════════════
    // PROCESS TEMPLATE DATA
    // ═══════════════════════════════════════════════════════════════
    function _processTemplateData(oResult, sFileName, oView, oController) {
        var aBatchItems = _buildBatchItems(oResult);
        if (!aBatchItems.length) {
            MessageBox.warning("No PO header rows found in Sheet 1 (1 - PurchaseOrder).");
            return;
        }
        _log("Processing " + aBatchItems.length + " POs...");
        _callCapBatch(aBatchItems, oView)
        .then(function (aResults) { _showResults(aResults, oView, oController); })
        .catch(function (err) {
            _err("processBatch failed", err);
            MessageBox.error("Failed to process POs:\n\n" + (err.message || String(err)));
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // DOWNLOAD TEMPLATE
    // ═══════════════════════════════════════════════════════════════
    function _downloadFile(sUrl, sFilename) {
        MessageToast.show("Starting download...", { duration: 2000 });
        fetch(sUrl, { method: "GET", credentials: "same-origin" })
        .then(function (r) { if (!r.ok) { throw new Error("HTTP " + r.status); } return r.blob(); })
        .then(function (blob) {
            var bUrl = window.URL.createObjectURL(blob);
            var oLink = document.createElement("a");
            oLink.href = bUrl; oLink.download = sFilename; oLink.style.display = "none";
            document.body.appendChild(oLink); oLink.click();
            setTimeout(function () { document.body.removeChild(oLink); window.URL.revokeObjectURL(bUrl); }, 100);
            MessageToast.show("Template downloaded successfully");
        })
        .catch(function () {
            var oLink = document.createElement("a");
            oLink.href = window.location.origin + "/" + TEMPLATE_PATH;
            oLink.download = sFilename; oLink.target = "_blank"; oLink.style.display = "none";
            document.body.appendChild(oLink); oLink.click(); document.body.removeChild(oLink);
        });
    }

    // ═══════════════════════════════════════════════════════════════
    // GET VIEW HELPER
    // ═══════════════════════════════════════════════════════════════
    function _getView(oThis) {
        var oView = null;
        var aStrategies = [
            function () { var a = oThis.getExtensionAPI && oThis.getExtensionAPI(); return a && a.getEditFlow && a.getEditFlow().getView(); },
            function () { var a = oThis.getExtensionAPI && oThis.getExtensionAPI(); return a && a.getView && a.getView(); },
            function () { var a = oThis.base && oThis.base.getExtensionAPI && oThis.base.getExtensionAPI(); return a && (a.getEditFlow ? a.getEditFlow().getView() : a.getView && a.getView()); },
            function () { return oThis.getView && oThis.getView(); },
            function () { return oThis.base && oThis.base.getView && oThis.base.getView(); }
        ];
        for (var i = 0; i < aStrategies.length && !oView; i++) {
            try { oView = aStrategies[i](); } catch (e) { _warn("View strategy " + i + " failed", e); }
        }
        return oView;
    }

    // ═══════════════════════════════════════════════════════════════
    // CONTROLLER RETURN OBJECT
    // ═══════════════════════════════════════════════════════════════
    return {

        onDownloadTemplate: function () {
            _log("onDownloadTemplate called");
            try { _downloadFile(window.location.origin + "/" + TEMPLATE_PATH, TEMPLATE_FILENAME); }
            catch (e) { MessageBox.error("Download failed: " + e.message); }
        },

        onUploadExcel: function () {
            var that  = this;
            var oView = _getView(this);
            _log("onUploadExcel called");

            var oInput = document.createElement("input");
            oInput.type = "file"; oInput.accept = ".xlsx,.xls,.csv"; oInput.style.display = "none";
            document.body.appendChild(oInput);

            oInput.addEventListener("change", function (e) {
                var oFile = e.target.files && e.target.files[0];
                document.body.removeChild(oInput);
                if (!oFile) { return; }
                var sExt = oFile.name.split(".").pop().toLowerCase();
                if (["xlsx", "xls", "csv"].indexOf(sExt) === -1) {
                    MessageBox.error("Only .csv, .xlsx or .xls files are accepted."); return;
                }
                _showBusy(oView, "Reading '" + oFile.name + "'…");
                var bDone = false;
                var iSafety = setTimeout(function () {
                    if (!bDone) { _hideBusy(); MessageBox.error("Loading timed out. Try CSV format."); }
                }, 15000);
                _loadXlsxLibrary()
                .then(function () { return _parseExcel(oFile); })
                .then(function (oResult) {
                    bDone = true; clearTimeout(iSafety); _hideBusy();
                    if (oResult._generic) {
                        MessageBox.information("This file does not use the official template.\n\nPlease download and use the official PO Upload Template.");
                    } else {
                        _showTemplatePreview(oResult, oFile.name, oView, that);
                    }
                })
                .catch(function (err) {
                    bDone = true; clearTimeout(iSafety); _hideBusy();
                    MessageBox.error("Excel parse failed:\n\n" + (err.message || String(err)));
                });
            });
            setTimeout(function () { oInput.click(); }, 50);
        },

        onProcessPOs: function () {
            var oView       = _getView(this);
            var oController = this;
            var aContexts   = [];
            try {
                var oExtAPI = this.getExtensionAPI();
                if (oExtAPI && typeof oExtAPI.getSelectedContexts === "function") {
                    var aIds = [ "fe::table::PurchaseOrder::LineItem", "fe::table::PurchaseOrder::LineItem-innerTable" ];
                    for (var i = 0; i < aIds.length && !aContexts.length; i++) {
                        try { var aTry = oExtAPI.getSelectedContexts(aIds[i]); if (aTry && aTry.length) { aContexts = aTry; } }
                        catch (e2) { _warn("getSelectedContexts failed: " + aIds[i], e2); }
                    }
                }
            } catch (e) { _warn("getExtensionAPI threw", e); }

            if (!aContexts.length) {
                MessageBox.warning("No rows selected.\nUse the checkboxes to select Purchase Orders."); return;
            }

            var aBatchItems = aContexts.map(function (oCtx) {
                return {
                    PurchaseOrder:             oCtx.getProperty("PurchaseOrder")             || "",
                    PODocumentType:            oCtx.getProperty("PODocumentType")            || "",
                    CompanyCode:               oCtx.getProperty("CompanyCode")               || "",
                    PurchasingOrganization:    oCtx.getProperty("PurchasingOrganization")    || "",
                    PurchasingGroup:           oCtx.getProperty("PurchasingGroup")           || "",
                    Supplier:                  oCtx.getProperty("Supplier")                  || "",
                    DocumentCurrency:          oCtx.getProperty("DocumentCurrency")          || "",
                    PurchaseOrderDate:         oCtx.getProperty("PurchaseOrderDate")         || null,
                    Plant:                     oCtx.getProperty("Plant")                     || "",
                    Material:                  oCtx.getProperty("Material")                  || "",
                    OrderQuantity:             oCtx.getProperty("OrderQuantity")             || 0,
                    PurchaseOrderQuantityUnit: oCtx.getProperty("PurchaseOrderQuantityUnit") || "EA",
                    NetPriceAmount:            oCtx.getProperty("NetPriceAmount")            || 0,
                    DeliveryDate:              oCtx.getProperty("DeliveryDate")              || null,
                    CostCenter:                oCtx.getProperty("CostCenter")                || "",
                    GlAccount:                 oCtx.getProperty("GlAccount")                 || "",
                    HeaderNote:                oCtx.getProperty("HeaderNote")                || "",
                    ItemNote:                  oCtx.getProperty("ItemNote")                  || ""
                };
            });

            MessageBox.confirm(
                aBatchItems.length + " record(s) will be processed in S/4HANA.\n\n• Blank PO Number → CREATE\n• Filled PO Number → UPDATE\n\nProceed?",
                {
                    title: "Confirm: Process Purchase Orders",
                    actions: [ MessageBox.Action.YES, MessageBox.Action.NO ],
                    emphasizedAction: MessageBox.Action.YES,
                    onClose: function (s) {
                        if (s !== MessageBox.Action.YES) { return; }
                        _callCapBatch(aBatchItems, oView)
                        .then(function (aResults) { _showResults(aResults, oView, oController); })
                        .catch(function (err) { MessageBox.error("Process failed:\n\n" + (err.message || String(err))); });
                    }
                }
            );
        }
    };
});