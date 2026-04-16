sap.ui.define([], function () {
    "use strict";

    var UPLOAD_URL = "/sap/bc/http/sap/ZHTTP_PO_UPLOAD?sap-client=100";
    var HISTORY_URL = UPLOAD_URL + "&action=history";
    var TEMPLATE_FILENAME = "PO_Upload_Template Final.xlsx";
    var TEMPLATE_PATH = "assets/Template/PO_Upload_Template Final.xlsx";
    var PREVIEW_MAX_ROWS = 50;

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
    var NUMERIC_FIELDS = ["OrderQuantity", "NetPriceAmount", "NetPriceQuantity", "PurchaseOrderItem"];
    var DATE_FIELDS = ["PurchaseOrderDate", "ScheduleLineDeliveryDate"];

    var TEMPLATE_SHEET_MAP = {
        "1 - PurchaseOrder": {
            key: "PurchaseOrder",
            label: "PO Header",
            icon: "sap-icon://document"
        },
        "2 - PurchaseOrderItem": {
            key: "PurchaseOrderItem",
            label: "Line Items",
            icon: "sap-icon://list"
        },
        "3 - ScheduleLine": {
            key: "ScheduleLine",
            label: "Schedule Lines",
            icon: "sap-icon://calendar"
        },
        "4 - AccountAssignment": {
            key: "AccountAssignment",
            label: "Account Assignment",
            icon: "sap-icon://account"
        },
        "5 - PONote": {
            key: "PONote",
            label: "PO Notes",
            icon: "sap-icon://notes"
        },
        "6 - ItemNote": {
            key: "ItemNote",
            label: "Item Notes",
            icon: "sap-icon://notes"
        },
        "7 - SupplierAddress": {
            key: "SupplierAddress",
            label: "Supplier Address",
            icon: "sap-icon://map"
        }
    };

    function _validateExtension(sName) {
        var sExt = (sName || "").split(".").pop().toLowerCase();
        if (["csv", "xlsx", "xls"].indexOf(sExt) === -1) {
            throw new Error("Only .csv, .xlsx, or .xls files are accepted.");
        }
        return sExt;
    }

    function _readFileAsText(oFile) {
        return new Promise(function (resolve, reject) {
            var oReader = new FileReader();
            oReader.onload = function (oEvent) {
                resolve(oEvent.target.result);
            };
            oReader.onerror = function () {
                reject(new Error("Could not read the file."));
            };
            oReader.readAsText(oFile, "UTF-8");
        });
    }

    function _readFileAsArrayBuffer(oFile) {
        return new Promise(function (resolve, reject) {
            var oReader = new FileReader();
            oReader.onload = function (oEvent) {
                resolve(oEvent.target.result);
            };
            oReader.onerror = function () {
                reject(new Error("Could not read the file."));
            };
            oReader.readAsArrayBuffer(oFile);
        });
    }

    function _loadXlsxLibrary() {
        return new Promise(function (resolve, reject) {
            if (window.XLSX) {
                resolve(window.XLSX);
                return;
            }

            var bTimedOut = false;
            var iTimeoutId = setTimeout(function () {
                bTimedOut = true;
                reject(new Error("Timeout loading Excel support. Try again or use CSV."));
            }, 8000);

            [
                "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js",
                "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"
            ].reduce(function (oPrev, sUrl) {
                return oPrev.catch(function () {
                    return new Promise(function (resolveScript, rejectScript) {
                        if (bTimedOut) {
                            rejectScript(new Error("Timed out"));
                            return;
                        }
                        var oScript = document.createElement("script");
                        oScript.src = sUrl;
                        oScript.async = true;
                        oScript.onload = function () {
                            if (window.XLSX) {
                                resolveScript(window.XLSX);
                            } else {
                                rejectScript(new Error("Excel library did not initialize."));
                            }
                        };
                        oScript.onerror = function () {
                            rejectScript(new Error("Could not load " + sUrl));
                        };
                        document.head.appendChild(oScript);
                    });
                });
            }, Promise.reject())
                .then(function (XLSX) {
                    clearTimeout(iTimeoutId);
                    resolve(XLSX);
                })
                .catch(function () {
                    clearTimeout(iTimeoutId);
                    reject(new Error("Excel preview is currently unavailable. Please try CSV if the issue continues."));
                });
        });
    }

    function _parseCsvLine(sLine) {
        var aFields = [];
        var sCurrent = "";
        var bInQuotes = false;
        var i;
        var sChar;

        for (i = 0; i < sLine.length; i++) {
            sChar = sLine[i];
            if (sChar === "\"") {
                if (bInQuotes && sLine[i + 1] === "\"") {
                    sCurrent += "\"";
                    i++;
                } else {
                    bInQuotes = !bInQuotes;
                }
            } else if (sChar === "," && !bInQuotes) {
                aFields.push(sCurrent);
                sCurrent = "";
            } else {
                sCurrent += sChar;
            }
        }

        aFields.push(sCurrent);
        return aFields;
    }

    function _parseCsv(sText) {
        var aLines = sText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
        var aHeaders;
        var aRows = [];

        while (aLines.length && !aLines[aLines.length - 1].trim()) {
            aLines.pop();
        }

        if (aLines.length < 2) {
            throw new Error("The file does not contain enough rows to preview.");
        }

        aHeaders = _parseCsvLine(aLines[0]).map(function (sHeader) {
            return sHeader.trim();
        });

        aLines.slice(1).forEach(function (sLine, iIndex) {
            var aValues;
            var oRow = {};
            var bEmpty = true;

            if (!sLine.trim()) {
                return;
            }

            aValues = _parseCsvLine(sLine);

            aHeaders.forEach(function (sHeader, iColumn) {
                var sValue = (aValues[iColumn] !== undefined ? aValues[iColumn] : "").trim();
                oRow[sHeader] = sValue;
                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sheet: "CSV",
                    line: iIndex + 2,
                    entity: "Generic",
                    item: oRow["Item Number"] || ""
                };
                aRows.push(oRow);
            }
        });

        return aRows;
    }

    function _parseDate(vValue) {
        if (!vValue) {
            return null;
        }
        var oDate = new Date(vValue);
        return isNaN(oDate.getTime()) ? null : oDate;
    }

    function _formatDate(vValue) {
        var oDate = _parseDate(vValue);
        if (!oDate) {
            return "";
        }
        return oDate.getFullYear() + "-" +
            String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
            String(oDate.getDate()).padStart(2, "0");
    }

    function _toTrimmedString(vValue) {
        return vValue === undefined || vValue === null ? "" : String(vValue).trim();
    }

    function _sheetMatrixToObjects(aMatrix, sSheetName) {
        var aHeaders = (aMatrix[0] || []).map(function (sHeader) {
            return _toTrimmedString(sHeader);
        });

        return aMatrix.slice(1).reduce(function (aRows, aLine, iIndex) {
            var oRow = {};
            var bEmpty = true;

            aHeaders.forEach(function (sHeader, iColumn) {
                if (!sHeader) {
                    return;
                }
                var sValue = _toTrimmedString(aLine[iColumn]);
                oRow[sHeader] = sValue;
                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sheet: sSheetName || "Sheet1",
                    line: iIndex + 2,
                    entity: "Generic",
                    item: oRow["Item Number"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);
    }

    function _parseExcel(oFile) {
        return _loadXlsxLibrary()
            .then(function (XLSX) {
                return _readFileAsArrayBuffer(oFile).then(function (oBuffer) {
                    var oWorkbook = XLSX.read(new Uint8Array(oBuffer), {
                        type: "array",
                        cellDates: true
                    });
                    var bIsTemplate = oWorkbook.SheetNames.some(function (sName) {
                        return !!TEMPLATE_SHEET_MAP[sName];
                    });
                    var oResult;
                    var iTotalRows = 0;

                    if (!bIsTemplate) {
                        var sFirstSheet = oWorkbook.SheetNames[0];
                        var aGenericMatrix = XLSX.utils.sheet_to_json(oWorkbook.Sheets[sFirstSheet], {
                            header: 1,
                            defval: "",
                            raw: false
                        });

                        if (!aGenericMatrix || aGenericMatrix.length < 2) {
                            throw new Error("The Excel file is empty or has no data rows.");
                        }

                        return {
                            mode: "generic",
                            sheetName: sFirstSheet,
                            rows: _sheetMatrixToObjects(aGenericMatrix, sFirstSheet)
                        };
                    }

                    oResult = {};

                    oWorkbook.SheetNames.forEach(function (sSheetName) {
                        var oSheetMeta = TEMPLATE_SHEET_MAP[sSheetName];
                        var aRaw;
                        var aHeaders;
                        var aRows = [];

                        if (!oSheetMeta) {
                            return;
                        }

                        aRaw = XLSX.utils.sheet_to_json(oWorkbook.Sheets[sSheetName], {
                            header: 1,
                            defval: "",
                            raw: false
                        });
                        aHeaders = (aRaw[3] || []).map(function (sHeader) {
                            return _toTrimmedString(sHeader);
                        });

                        aRaw.slice(7).forEach(function (aLine, iIndex) {
                            var oRow = {};
                            var bEmpty = true;

                            aHeaders.forEach(function (sHeader, iColumn) {
                                if (!sHeader) {
                                    return;
                                }
                                var sValue = _toTrimmedString(aLine[iColumn]);
                                oRow[sHeader] = sValue;
                                if (sValue) {
                                    bEmpty = false;
                                }
                            });

                            if (!bEmpty) {
                                oRow.__source = {
                                    sheet: sSheetName,
                                    line: iIndex + 8,
                                    entity: oSheetMeta.key,
                                    item: oRow.PurchaseOrderItem || ""
                                };
                                aRows.push(oRow);
                                iTotalRows++;
                            }
                        });

                        oResult[oSheetMeta.key] = aRows;
                    });

                    if (!iTotalRows) {
                        throw new Error("No data was found. Fill rows starting from line 8 in the template sheets.");
                    }

                    return {
                        mode: "template",
                        sheets: oResult
                    };
                });
            });
    }

    function _friendlyFieldName(sField) {
        var mLabels = {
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

        return mLabels[sField] || sField || "Not provided";
    }

    function _buildFixHint(sMessage, sField) {
        var oPairMatch;
        var oSingleMatch;
        var sResolvedField = sField || "Not provided";

        sMessage = String(sMessage || "");

        oPairMatch = sMessage.match(/Together with property '([^']+)' also property '([^']+)' needs to be provided/i);
        if (oPairMatch) {
            return "Fill both '" + _friendlyFieldName(oPairMatch[1]) + "' and '" + _friendlyFieldName(oPairMatch[2]) + "' in the file.";
        }

        if (/Document contains no items/i.test(sMessage)) {
            return "Add at least one line item in the '2 - PurchaseOrderItem' sheet for this PO.";
        }

        if (/faulty items/i.test(sMessage)) {
            return "Review the material, plant, quantity, unit, net price, and currency values for the affected item.";
        }

        if (/Item\s+\d{5}\s+not found in same bundle/i.test(sMessage)) {
            return "Use the same item number in all related template sheets for this PO.";
        }

        if (/CSRF|401|403/i.test(sMessage)) {
            return "This looks like a system access issue rather than a file issue. Check the integration user and authorizations.";
        }

        oSingleMatch = sMessage.match(/Property '([^']+)'/i);
        if (oSingleMatch) {
            sResolvedField = _friendlyFieldName(oSingleMatch[1]);
        }

        if (sResolvedField && sResolvedField !== "Not provided") {
            return "Check and correct the '" + sResolvedField + "' value in the file.";
        }

        return "Review the values on this line and correct the fields mentioned in the message.";
    }

    function _normalizeBackendResult(oResult) {
        var sMessage = oResult.userMessage || oResult.user_message || oResult.message || "Unknown error";
        var sFieldRaw = oResult.sourceField || oResult.source_field || "";
        var sFriendlyField = sFieldRaw ? _friendlyFieldName(sFieldRaw) : "";

        if (!sFriendlyField) {
            if (/Document contains no items/i.test(sMessage)) {
                sFriendlyField = "Items";
            } else if (/faulty items/i.test(sMessage)) {
                sFriendlyField = "Item data";
            }
        }

        return {
            success: !!oResult.success,
            action: oResult.action || "PROCESS",
            poInput: oResult.purchaseOrderInput || "(new)",
            poCreated: oResult.purchaseOrderCreated || "",
            sheet: oResult.sourceSheet || oResult.source_sheet || "Not provided",
            line: oResult.sourceLine || oResult.source_line || "Not provided",
            entity: oResult.sourceEntity || oResult.source_entity || "Not provided",
            item: oResult.sourceItem || oResult.source_item || "Not provided",
            field: sFriendlyField || "Not provided",
            error: sMessage,
            fix: oResult.fixHint || oResult.fix_hint || _buildFixHint(sMessage, sFriendlyField)
        };
    }

    function _mapGenericRowsToPayload(aRows) {
        var aHeaders;
        var aMissing;
        var aNormalizedRows = [];
        var oResult = {
            PurchaseOrder: [],
            PurchaseOrderItem: [],
            ScheduleLine: [],
            AccountAssignment: [],
            PONote: [],
            ItemNote: [],
            SupplierAddress: []
        };

        if (!aRows.length) {
            throw new Error("No data rows were found in the file.");
        }

        aHeaders = Object.keys(aRows[0]).filter(function (sKey) {
            return sKey !== "__source";
        });
        aMissing = MANDATORY_COLUMNS.filter(function (sColumn) {
            return aHeaders.indexOf(sColumn) === -1;
        });

        if (aMissing.length) {
            throw new Error("Missing mandatory column(s): " + aMissing.join(", "));
        }

        aRows.forEach(function (oRow) {
            var bHasMandatoryValues = MANDATORY_COLUMNS.every(function (sColumn) {
                return oRow[sColumn] && String(oRow[sColumn]).trim();
            });
            var oRecord = {};

            if (!bHasMandatoryValues) {
                return;
            }

            Object.keys(COLUMN_MAP).forEach(function (sColumn) {
                oRecord[COLUMN_MAP[sColumn]] = _toTrimmedString(oRow[sColumn]);
            });

            if (oRow.__source) {
                oRecord.__source = {
                    sheet: oRow.__source.sheet || "Generic",
                    line: oRow.__source.line || 0,
                    entity: oRow.__source.entity || "Generic",
                    item: oRow.__source.item || oRecord.PurchaseOrderItem || ""
                };
            }

            DATE_FIELDS.forEach(function (sField) {
                if (oRecord[sField]) {
                    oRecord[sField] = _formatDate(oRecord[sField]) || "";
                }
            });

            NUMERIC_FIELDS.forEach(function (sField) {
                var nValue;
                if (oRecord[sField] !== "") {
                    nValue = parseFloat(String(oRecord[sField]).replace(/,/g, ""));
                    oRecord[sField] = isNaN(nValue) ? "" : String(nValue);
                }
            });

            aNormalizedRows.push(oRecord);
        });

        aNormalizedRows.forEach(function (oRow) {
            var sQtyUnit = oRow.PurchaseOrderQuantityUnit || "";
            var sNetPriceQuantity = oRow.NetPriceQuantity || "";
            var sOrderPriceUnit = oRow.OrderPriceUnit || "";

            if (sNetPriceQuantity && !sOrderPriceUnit) {
                sOrderPriceUnit = sQtyUnit;
            }

            oResult.PurchaseOrder.push({
                PurchaseOrder: oRow.PurchaseOrder || "",
                PurchaseOrderType: oRow.PurchaseOrderType || "NB",
                CompanyCode: oRow.CompanyCode || "",
                PurchasingOrganization: oRow.PurchasingOrganization || "",
                PurchasingGroup: oRow.PurchasingGroup || "",
                Supplier: oRow.Supplier || "",
                DocumentCurrency: oRow.DocumentCurrency || "",
                PurchaseOrderDate: oRow.PurchaseOrderDate || "",
                PaymentTerms: oRow.PaymentTerms || "",
                IncotermsClassification: oRow.IncotermsClassification || "",
                IncotermsLocation1: oRow.IncotermsLocation1 || "",
                __source: oRow.__source || null
            });

            oResult.PurchaseOrderItem.push({
                PurchaseOrder: oRow.PurchaseOrder || "",
                PurchaseOrderItem: oRow.PurchaseOrderItem || "00010",
                Plant: oRow.Plant || "",
                Material: oRow.Material || "",
                PurchaseOrderItemText: oRow.PurchaseOrderItemText || "",
                OrderQuantity: oRow.OrderQuantity || "0",
                PurchaseOrderQuantityUnit: sQtyUnit,
                DocumentCurrency: oRow.DocumentCurrency || "",
                NetPriceAmount: oRow.NetPriceAmount || "",
                NetPriceQuantity: sNetPriceQuantity,
                OrderPriceUnit: sOrderPriceUnit,
                AccountAssignmentCategory: oRow.AccountAssignmentCategory || "",
                StorageLocation: oRow.StorageLocation || "",
                __source: oRow.__source || null
            });

            if (oRow.ScheduleLineDeliveryDate) {
                oResult.ScheduleLine.push({
                    PurchaseOrder: oRow.PurchaseOrder || "",
                    PurchaseOrderItem: oRow.PurchaseOrderItem || "00010",
                    ScheduleLine: "0001",
                    ScheduleLineDeliveryDate: oRow.ScheduleLineDeliveryDate,
                    ScheduleLineOrderQuantity: oRow.OrderQuantity || "",
                    __source: oRow.__source || null
                });
            }

            if (oRow.CostCenter || oRow.GLAccount || oRow.AccountAssignmentCategory) {
                oResult.AccountAssignment.push({
                    PurchaseOrder: oRow.PurchaseOrder || "",
                    PurchaseOrderItem: oRow.PurchaseOrderItem || "00010",
                    AccountAssignmentNumber: "01",
                    CostCenter: oRow.CostCenter || "",
                    GLAccount: oRow.GLAccount || "",
                    __source: oRow.__source || null
                });
            }
        });

        return {
            payload: oResult,
            validRowCount: aNormalizedRows.length
        };
    }

    function _buildPreviewColumns(aRows) {
        var aPreferredColumns = Object.keys(aRows[0] || {}).filter(function (sKey) {
            return sKey !== "__source";
        });

        return aPreferredColumns.slice(0, 10);
    }

    function _buildGenericPreview(sLabel, aRows) {
        var aColumns = _buildPreviewColumns(aRows);
        return {
            mode: "generic",
            title: sLabel,
            summary: "Showing the first " + Math.min(aRows.length, PREVIEW_MAX_ROWS) + " of " + aRows.length + " rows.",
            tabs: [{
                key: "generic",
                title: sLabel,
                icon: "sap-icon://table-view",
                count: aRows.length,
                columns: aColumns,
                rows: aRows.slice(0, PREVIEW_MAX_ROWS).map(function (oRow) {
                    return aColumns.reduce(function (oPreviewRow, sColumn) {
                        oPreviewRow[sColumn] = oRow[sColumn] || "";
                        return oPreviewRow;
                    }, {
                        __source: oRow.__source
                    });
                })
            }]
        };
    }

    function _buildTemplatePreview(oPayload) {
        var aTabs = Object.keys(TEMPLATE_SHEET_MAP).reduce(function (aAccumulator, sSheetName) {
            var oSheetMeta = TEMPLATE_SHEET_MAP[sSheetName];
            var aRows = oPayload[oSheetMeta.key] || [];
            var aColumns;

            if (!aRows.length) {
                return aAccumulator;
            }

            aColumns = _buildPreviewColumns(aRows);

            aAccumulator.push({
                key: oSheetMeta.key,
                title: oSheetMeta.label,
                icon: oSheetMeta.icon,
                count: aRows.length,
                columns: aColumns,
                rows: aRows.slice(0, PREVIEW_MAX_ROWS).map(function (oRow) {
                    return aColumns.reduce(function (oPreviewRow, sColumn) {
                        oPreviewRow[sColumn] = oRow[sColumn] || "";
                        return oPreviewRow;
                    }, {
                        __source: oRow.__source
                    });
                })
            });

            return aAccumulator;
        }, []);

        return {
            mode: "template",
            title: "Template preview",
            summary: aTabs.length + " populated sheets found. Each tab shows up to " + PREVIEW_MAX_ROWS + " rows.",
            tabs: aTabs
        };
    }

    function _value(vValue) {
        return vValue === undefined || vValue === null ? "" : String(vValue).trim();
    }

    function _toInteger(vValue) {
        var iNumber = parseInt(_value(vValue), 10);
        return isNaN(iNumber) ? null : iNumber;
    }

    function _sequenceItem(oRow) {
        return _toInteger(oRow.PurchaseOrderItem);
    }

    function _sequenceSchedule(oRow) {
        var iItem = _toInteger(oRow.PurchaseOrderItem);
        var iSchedule = _toInteger(oRow.ScheduleLine);
        if (iItem === null && iSchedule === null) {
            return null;
        }
        return (iItem || 0) * 10000 + (iSchedule || 0);
    }

    function _sequenceAccount(oRow) {
        var iItem = _toInteger(oRow.PurchaseOrderItem);
        var iAssignment = _toInteger(oRow.AccountAssignmentNumber);
        if (iItem === null && iAssignment === null) {
            return null;
        }
        return (iItem || 0) * 100 + (iAssignment || 0);
    }

    function _sequenceItemNote(oRow) {
        return _toInteger(oRow.PurchaseOrderItem);
    }

    function _splitRowsByReset(aRows, fnSequence) {
        var aGroups = [];
        var aCurrent = [];
        var iLast = null;

        aRows.forEach(function (oRow) {
            var iCurrent = fnSequence(oRow);

            if (aCurrent.length && iCurrent !== null && iLast !== null && iCurrent <= iLast) {
                aGroups.push(aCurrent);
                aCurrent = [];
            }

            aCurrent.push(oRow);

            if (iCurrent !== null) {
                iLast = iCurrent;
            }
        });

        if (aCurrent.length) {
            aGroups.push(aCurrent);
        }

        return aGroups;
    }

    function _assignGroupsToCreateBundles(aBundles, aGroups, sTarget, fnMapper) {
        if (!aBundles.length || !aGroups.length) {
            return;
        }

        aGroups.forEach(function (aGroup, iIndex) {
            var oTargetBundle = aBundles[Math.min(iIndex, aBundles.length - 1)];
            aGroup.forEach(function (oRow) {
                oTargetBundle[sTarget].push(fnMapper(oRow));
            });
        });
    }

    function _assignSequentialRowsToCreateBundles(aBundles, aRows, sTarget, fnMapper) {
        if (!aBundles.length || !aRows.length) {
            return;
        }

        aRows.forEach(function (oRow, iIndex) {
            aBundles[Math.min(iIndex, aBundles.length - 1)][sTarget].push(fnMapper(oRow));
        });
    }

    function _bundleHasItem(oBundle, sItemNumber) {
        return (oBundle.items || []).some(function (oItem) {
            return _value(oItem.purchaseOrderItem) === _value(sItemNumber);
        });
    }

    function _assignCreateChildRowsByItem(aBundles, aRows, sTarget, fnMapper, fnSequence) {
        var iCursor = 0;
        var iPreviousSequence = null;

        if (!aBundles.length || !aRows.length) {
            return;
        }

        aRows.forEach(function (oRow) {
            var iCurrentSequence = fnSequence(oRow);
            var sItemNumber = _value(oRow.PurchaseOrderItem);
            var iFoundIndex = -1;
            var iIndex;

            if (iPreviousSequence !== null && iCurrentSequence !== null && iCurrentSequence <= iPreviousSequence && iCursor < aBundles.length - 1) {
                iCursor++;
            }

            for (iIndex = iCursor; iIndex < aBundles.length; iIndex++) {
                if (_bundleHasItem(aBundles[iIndex], sItemNumber)) {
                    iFoundIndex = iIndex;
                    break;
                }
            }

            if (iFoundIndex === -1) {
                for (iIndex = 0; iIndex < iCursor; iIndex++) {
                    if (_bundleHasItem(aBundles[iIndex], sItemNumber)) {
                        iFoundIndex = iIndex;
                        break;
                    }
                }
            }

            if (iFoundIndex === -1) {
                iFoundIndex = Math.min(iCursor, aBundles.length - 1);
            }

            aBundles[iFoundIndex][sTarget].push(fnMapper(oRow));

            if (iCurrentSequence !== null) {
                iPreviousSequence = iCurrentSequence;
            }
        });
    }

    function _mapHeader(oHeader) {
        return {
            purchaseOrder: _value(oHeader.PurchaseOrder),
            purchaseOrderType: _value(oHeader.PurchaseOrderType) || "NB",
            companyCode: _value(oHeader.CompanyCode),
            purchasingOrganization: _value(oHeader.PurchasingOrganization),
            purchasingGroup: _value(oHeader.PurchasingGroup),
            supplier: _value(oHeader.Supplier),
            documentCurrency: _value(oHeader.DocumentCurrency),
            purchaseOrderDate: _value(oHeader.PurchaseOrderDate),
            paymentTerms: _value(oHeader.PaymentTerms),
            incotermsClassification: _value(oHeader.IncotermsClassification),
            incotermsLocation1: _value(oHeader.IncotermsLocation1),
            source_sheet: oHeader.__source ? oHeader.__source.sheet : "",
            source_line: oHeader.__source ? oHeader.__source.line : 0,
            source_item: oHeader.__source ? oHeader.__source.item : ""
        };
    }

    function _mapItem(oItem) {
        var sQuantityUnit = _value(oItem.PurchaseOrderQuantityUnit);
        var sNetPriceQuantity = _value(oItem.NetPriceQuantity);
        var sOrderPriceUnit = _value(oItem.OrderPriceUnit) || (sNetPriceQuantity ? sQuantityUnit : "");

        return {
            purchaseOrderItem: _value(oItem.PurchaseOrderItem) || "00010",
            plant: _value(oItem.Plant),
            material: _value(oItem.Material),
            purchaseOrderItemText: _value(oItem.PurchaseOrderItemText),
            orderQuantity: _value(oItem.OrderQuantity),
            purchaseOrderQuantityUnit: sQuantityUnit,
            documentCurrency: _value(oItem.DocumentCurrency),
            netPriceAmount: _value(oItem.NetPriceAmount),
            netPriceQuantity: sNetPriceQuantity,
            orderPriceUnit: sOrderPriceUnit,
            accountAssignmentCategory: _value(oItem.AccountAssignmentCategory),
            storageLocation: _value(oItem.StorageLocation),
            source_sheet: oItem.__source ? oItem.__source.sheet : "",
            source_line: oItem.__source ? oItem.__source.line : 0,
            source_item: oItem.__source ? oItem.__source.item : _value(oItem.PurchaseOrderItem)
        };
    }

    function _mapScheduleLine(oLine) {
        return {
            purchaseOrderItem: _value(oLine.PurchaseOrderItem),
            scheduleLine: _value(oLine.ScheduleLine) || "0001",
            scheduleLineDeliveryDate: _value(oLine.ScheduleLineDeliveryDate),
            scheduleLineOrderQuantity: _value(oLine.ScheduleLineOrderQuantity),
            purchaseOrderQuantityUnit: _value(oLine.PurchaseOrderQuantityUnit),
            batch: _value(oLine.Batch),
            source_sheet: oLine.__source ? oLine.__source.sheet : "",
            source_line: oLine.__source ? oLine.__source.line : 0,
            source_item: oLine.__source ? oLine.__source.item : _value(oLine.PurchaseOrderItem)
        };
    }

    function _mapAccountAssignment(oAssignment) {
        return {
            purchaseOrderItem: _value(oAssignment.PurchaseOrderItem),
            accountAssignmentNumber: _value(oAssignment.AccountAssignmentNumber) || "01",
            costCenter: _value(oAssignment.CostCenter),
            glAccount: _value(oAssignment.GLAccount),
            documentCurrency: _value(oAssignment.DocumentCurrency),
            purgDocNetAmount: _value(oAssignment.PurgDocNetAmount),
            source_sheet: oAssignment.__source ? oAssignment.__source.sheet : "",
            source_line: oAssignment.__source ? oAssignment.__source.line : 0,
            source_item: oAssignment.__source ? oAssignment.__source.item : _value(oAssignment.PurchaseOrderItem)
        };
    }

    function _mapPoNote(oNote) {
        return {
            textObjectType: _value(oNote.TextObjectType) || "F01",
            language: _value(oNote.Language) || "EN",
            plainLongText: _value(oNote.PlainLongText),
            source_sheet: oNote.__source ? oNote.__source.sheet : "",
            source_line: oNote.__source ? oNote.__source.line : 0,
            source_item: oNote.__source ? oNote.__source.item : ""
        };
    }

    function _mapItemNote(oNote) {
        return {
            purchaseOrderItem: _value(oNote.PurchaseOrderItem),
            textObjectType: _value(oNote.TextObjectType) || "F02",
            language: _value(oNote.Language) || "EN",
            plainLongText: _value(oNote.PlainLongText),
            source_sheet: oNote.__source ? oNote.__source.sheet : "",
            source_line: oNote.__source ? oNote.__source.line : 0,
            source_item: oNote.__source ? oNote.__source.item : _value(oNote.PurchaseOrderItem)
        };
    }

    function _buildNestedPayload(oPayload) {
        var aHeaders = oPayload.PurchaseOrder || [];
        var aItems = oPayload.PurchaseOrderItem || [];
        var aSchedules = oPayload.ScheduleLine || [];
        var aAssignments = oPayload.AccountAssignment || [];
        var aPoNotes = oPayload.PONote || [];
        var aItemNotes = oPayload.ItemNote || [];
        var mUpdateBundles = Object.create(null);
        var aCreateBundles = [];
        var aAllBundles = [];

        if (!aHeaders.length) {
            throw new Error("No PO header rows were found.");
        }

        aHeaders.forEach(function (oHeader) {
            var sPurchaseOrder = _value(oHeader.PurchaseOrder);
            var oBundle = {
                header: _mapHeader(oHeader),
                items: [],
                scheduleLines: [],
                accountAssign: [],
                poNotes: [],
                itemNotes: []
            };

            if (sPurchaseOrder) {
                if (mUpdateBundles[sPurchaseOrder]) {
                    throw new Error("Duplicate header for Purchase Order " + sPurchaseOrder + ".");
                }
                mUpdateBundles[sPurchaseOrder] = oBundle;
            } else {
                aCreateBundles.push(oBundle);
            }

            aAllBundles.push(oBundle);
        });

        aItems.forEach(function (oItem) {
            var sPurchaseOrder = _value(oItem.PurchaseOrder);
            if (sPurchaseOrder && mUpdateBundles[sPurchaseOrder]) {
                mUpdateBundles[sPurchaseOrder].items.push(_mapItem(oItem));
            }
        });

        aSchedules.forEach(function (oLine) {
            var sPurchaseOrder = _value(oLine.PurchaseOrder);
            if (sPurchaseOrder && mUpdateBundles[sPurchaseOrder]) {
                mUpdateBundles[sPurchaseOrder].scheduleLines.push(_mapScheduleLine(oLine));
            }
        });

        aAssignments.forEach(function (oAssignment) {
            var sPurchaseOrder = _value(oAssignment.PurchaseOrder);
            if (sPurchaseOrder && mUpdateBundles[sPurchaseOrder]) {
                mUpdateBundles[sPurchaseOrder].accountAssign.push(_mapAccountAssignment(oAssignment));
            }
        });

        aPoNotes.forEach(function (oNote) {
            var sPurchaseOrder = _value(oNote.PurchaseOrder);
            if (sPurchaseOrder && mUpdateBundles[sPurchaseOrder]) {
                mUpdateBundles[sPurchaseOrder].poNotes.push(_mapPoNote(oNote));
            }
        });

        aItemNotes.forEach(function (oNote) {
            var sPurchaseOrder = _value(oNote.PurchaseOrder);
            if (sPurchaseOrder && mUpdateBundles[sPurchaseOrder]) {
                mUpdateBundles[sPurchaseOrder].itemNotes.push(_mapItemNote(oNote));
            }
        });

        _assignGroupsToCreateBundles(
            aCreateBundles,
            _splitRowsByReset(aItems.filter(function (oItem) {
                return !_value(oItem.PurchaseOrder);
            }), _sequenceItem),
            "items",
            _mapItem
        );

        _assignCreateChildRowsByItem(
            aCreateBundles,
            aSchedules.filter(function (oLine) {
                return !_value(oLine.PurchaseOrder);
            }),
            "scheduleLines",
            _mapScheduleLine,
            _sequenceSchedule
        );

        _assignCreateChildRowsByItem(
            aCreateBundles,
            aAssignments.filter(function (oAssignment) {
                return !_value(oAssignment.PurchaseOrder);
            }),
            "accountAssign",
            _mapAccountAssignment,
            _sequenceAccount
        );

        _assignSequentialRowsToCreateBundles(
            aCreateBundles,
            aPoNotes.filter(function (oNote) {
                return !_value(oNote.PurchaseOrder);
            }),
            "poNotes",
            _mapPoNote
        );

        _assignCreateChildRowsByItem(
            aCreateBundles,
            aItemNotes.filter(function (oNote) {
                return !_value(oNote.PurchaseOrder);
            }),
            "itemNotes",
            _mapItemNote,
            _sequenceItemNote
        );

        return {
            purchaseOrders: aAllBundles
        };
    }

    function _fetchJson(sUrl, oOptions) {
        return fetch(sUrl, oOptions).then(function (oResponse) {
            return oResponse.text().then(function (sText) {
                var oData = {};

                if (!oResponse.ok) {
                    try {
                        oData = JSON.parse(sText);
                    } catch (oError) {
                        oData = {};
                    }
                    throw new Error(oData.error || ("HTTP " + oResponse.status + ": " + sText.slice(0, 500)));
                }

                return sText ? JSON.parse(sText) : {};
            });
        });
    }

    function downloadTemplate() {
        var sUrl = window.location.origin + "/" + TEMPLATE_PATH;

        return fetch(sUrl, {
            method: "GET",
            credentials: "same-origin"
        }).then(function (oResponse) {
            if (!oResponse.ok) {
                throw new Error("HTTP " + oResponse.status);
            }
            return oResponse.blob();
        }).then(function (oBlob) {
            var sBlobUrl = window.URL.createObjectURL(oBlob);
            var oLink = document.createElement("a");
            oLink.href = sBlobUrl;
            oLink.download = TEMPLATE_FILENAME;
            oLink.style.display = "none";
            document.body.appendChild(oLink);
            oLink.click();
            setTimeout(function () {
                document.body.removeChild(oLink);
                window.URL.revokeObjectURL(sBlobUrl);
            }, 100);
        }).catch(function () {
            var oLink = document.createElement("a");
            oLink.href = sUrl;
            oLink.download = TEMPLATE_FILENAME;
            oLink.target = "_blank";
            oLink.style.display = "none";
            document.body.appendChild(oLink);
            oLink.click();
            setTimeout(function () {
                document.body.removeChild(oLink);
            }, 100);
        });
    }

    function parseFile(oFile) {
        var sExtension = _validateExtension(oFile.name);

        if (sExtension === "csv") {
            return _readFileAsText(oFile).then(function (sContent) {
                var aRows = _parseCsv(sContent);
                var oPayloadResult = _mapGenericRowsToPayload(aRows);

                return {
                    payload: oPayloadResult.payload,
                    preview: _buildGenericPreview("CSV preview", aRows),
                    meta: {
                        rowCount: aRows.length,
                        validRowCount: oPayloadResult.validRowCount,
                        mode: "generic"
                    }
                };
            });
        }

        return _parseExcel(oFile).then(function (oExcelResult) {
            var oPayloadResult;

            if (oExcelResult.mode === "generic") {
                oPayloadResult = _mapGenericRowsToPayload(oExcelResult.rows);
                return {
                    payload: oPayloadResult.payload,
                    preview: _buildGenericPreview(oExcelResult.sheetName || "Excel preview", oExcelResult.rows),
                    meta: {
                        rowCount: oExcelResult.rows.length,
                        validRowCount: oPayloadResult.validRowCount,
                        mode: "generic"
                    }
                };
            }

            return {
                payload: oExcelResult.sheets,
                preview: _buildTemplatePreview(oExcelResult.sheets),
                meta: {
                    rowCount: Object.keys(oExcelResult.sheets).reduce(function (iTotal, sKey) {
                        return iTotal + (oExcelResult.sheets[sKey] || []).length;
                    }, 0),
                    validRowCount: Object.keys(oExcelResult.sheets).reduce(function (iTotal, sKey) {
                        return iTotal + (oExcelResult.sheets[sKey] || []).length;
                    }, 0),
                    mode: "template"
                }
            };
        });
    }

    function uploadPurchaseOrders(oPayload, sFileName) {
        var oRequestPayload = _buildNestedPayload(oPayload);
        var iCount = (oRequestPayload.purchaseOrders || []).length;

        if (!iCount) {
            return Promise.reject(new Error("No purchase orders were found to upload."));
        }

        return _fetchJson(UPLOAD_URL, {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json",
                "X-Filename": sFileName || ""
            },
            body: JSON.stringify(oRequestPayload)
        }).then(function (oData) {
            var aResults = (oData.results || []).map(_normalizeBackendResult);
            return {
                successRows: aResults.filter(function (oResult) {
                    return oResult.success;
                }),
                failedRows: aResults.filter(function (oResult) {
                    return !oResult.success;
                })
            };
        });
    }

    function _normalizeHistoryRecord(oRecord) {
        var bSuccess = oRecord.success === "X" || oRecord.success === true || oRecord.success === "true";

        return {
            timestamp: oRecord.sessionTimestamp || oRecord.session_timestamp || "",
            uploadedBy: oRecord.uploadedBy || oRecord.uploaded_by || "",
            fileName: oRecord.fileName || oRecord.file_name || "",
            totalProcessed: oRecord.totalProcessed || oRecord.total_processed || "",
            totalSuccess: oRecord.totalSuccess || oRecord.total_success || "",
            totalErrors: oRecord.totalErrors || oRecord.total_errors || "",
            purchaseOrderInput: oRecord.purchaseOrderInput || oRecord.purchase_order_input || "",
            purchaseOrderResult: oRecord.purchaseOrderResult || oRecord.purchase_order_result || "",
            action: oRecord.action || "",
            success: bSuccess,
            statusText: bSuccess ? "Success" : "Error",
            message: oRecord.userMessage || oRecord.user_message || oRecord.message || ""
        };
    }

    function fetchHistory() {
        return _fetchJson(HISTORY_URL, {
            method: "GET",
            headers: {
                "Content-Type": "application/json"
            }
        }).then(function (oData) {
            var aSessions = (oData.sessions || []).map(_normalizeHistoryRecord);
            return {
                sessions: aSessions,
                successCount: aSessions.filter(function (oItem) {
                    return oItem.success;
                }).length,
                failureCount: aSessions.filter(function (oItem) {
                    return !oItem.success;
                }).length
            };
        });
    }

    return {
        downloadTemplate: downloadTemplate,
        parseFile: parseFile,
        uploadPurchaseOrders: uploadPurchaseOrders,
        fetchHistory: fetchHistory
    };
});
