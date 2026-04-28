sap.ui.define([
    "com/universap/po/purchaseorderpfe/util/PreviewModelBuilder",
    "com/universap/po/purchaseorderpfe/util/HistoryFormatter"
], function (PreviewModelBuilder, HistoryFormatter) {
    "use strict";

    // Handles the full upload pipeline: parse CSV/XLSX, normalize template rows,
    // validate CREATE/UPDATE grouping rules, call the ABAP HTTP endpoint, and
    // return UI-ready result/history structures.
    var DEFAULT_SERVICE_BASE_URL = "/sap/bc/http/sap/ZHTTPS_PO_UPLOAD";
    var SERVICE_CONFIG = {
        baseUrl: "",
        sapClient: "100",
        useBasicAuthDevOnly: false,
        basicAuthUser: "",
        basicAuthPassword: ""
    };
    var TEMPLATE_FILENAME = "PO_UPLOAD_TEMPLATE.xlsx";
    var TEMPLATE_PATH = "assets/Template/PO_UPLOAD_TEMPLATE.xlsx";
    var BULK_HISTORY_STORAGE_KEY = "universap-po-bulk-edit-history";
    var LANGUAGE_CODE_ALIASES = {
        "1": "EN",
        "e": "EN",
        "en": "EN",
        "english": "EN"
    };
    var PO_NOTE_TEXT_OBJECT_TYPE_ALIASES = {
        "1": "F01",
        "01": "F01",
        "f01": "F01",
        "header": "F01",
        "header note": "F01",
        "po note": "F01"
    };
    var ITEM_NOTE_TEXT_OBJECT_TYPE_ALIASES = {
        "1": "F02",
        "01": "F02",
        "2": "F02",
        "02": "F02",
        "f02": "F02",
        "item": "F02",
        "item note": "F02"
    };

    /**
     * @typedef {"HEADER" | "ITEM"} CustomFieldEntity
     * @typedef {"STRING" | "NUMBER" | "BOOLEAN" | "DATE"} CustomFieldValueType
     * @typedef {{
     *   entity: CustomFieldEntity,
     *   odataName: string,
     *   label: string,
     *   edmType?: string,
     *   valueType: CustomFieldValueType,
     *   nullable?: boolean,
     *   maxLength?: string
     * }} AvailableCustomField
     * @typedef {{
     *   entity: CustomFieldEntity,
     *   id: string,
     *   purchaseOrder: string,
     *   purchaseOrderItem: string,
     *   odataName: string,
     *   value: string,
     *   valueType: CustomFieldValueType
     * }} SelectedCustomField
     */

    // The official workbook template uses these exact sheet names. Each entry
    // maps a sheet to the payload array expected by the backend.
    var SHEET_CONFIG = {
        "1 - PurchaseOrder": {
            key: "headers",
            label: "Headers",
            icon: "sap-icon://document",
            type: "header"
        },
        "2 - PurchaseOrderItem": {
            key: "items",
            label: "Items",
            icon: "sap-icon://list",
            type: "item"
        },
        "3 - ScheduleLine": {
            key: "schedule_lines",
            label: "Schedule Lines",
            icon: "sap-icon://calendar",
            type: "child",
            requiresItem: true
        },
        "4 - AccountAssignment": {
            key: "account_assign",
            label: "Account Assignments",
            icon: "sap-icon://account",
            type: "child",
            requiresItem: true
        },
        "5 - PONote": {
            key: "po_notes",
            label: "PO Notes",
            icon: "sap-icon://notes",
            type: "child"
        },
        "6 - ItemNote": {
            key: "item_notes",
            label: "Item Notes",
            icon: "sap-icon://notes",
            type: "child",
            requiresItem: true
        }
    };

    var FRIENDLY_FIELD_LABELS = {
        ID: "ID",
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
        IncotermsLocation2: "Incoterms Location 2",
        IncotermsTransferLocation: "Incoterms Transfer Location",
        TaxCode: "Tax Code",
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
        ScheduleLine: "Schedule Line",
        ScheduleLineOrderQuantity: "Schedule Quantity",
        AccountAssignmentCategory: "Account Assignment",
        AccountAssignmentNumber: "Account Assignment Number",
        CostCenter: "Cost Center",
        GLAccount: "GL Account",
        TextObjectType: "Text Object Type",
        Language: "Language",
        PlainLongText: "Long Text"
    };

    var HEADER_ALIASES = {
        id: "ID",
        purchaseorder: "Purchase Order",
        purchaseordertype: "PO Type",
        companycode: "Company Code",
        purchasingorganization: "Purchasing Org",
        purchasinggroup: "Purchasing Group",
        supplier: "Vendor",
        vendor: "Vendor",
        documentcurrency: "Currency",
        currency: "Currency",
        purchaseorderdate: "Document Date",
        documentdate: "Document Date",
        paymentterms: "Payment Terms",
        incotermsclassification: "Incoterms",
        incoterms: "Incoterms",
        incotermslocation1: "Incoterms Location 1",
        incotermslocation2: "Incoterms Location 2",
        incotermstransferlocation: "Incoterms Transfer Location",
        taxcode: "TaxCode",
        material: "Material",
        purchaseorderitem: "Item Number",
        purchaseorderitemtext: "Short Text",
        itemnumber: "Item Number",
        itemno: "Item Number",
        shorttext: "Short Text",
        plant: "Plant",
        storagelocation: "Storage Location",
        orderquantity: "Quantity",
        quantity: "Quantity",
        purchaseorderquantityunit: "UoM",
        uom: "UoM",
        netpriceamount: "Net Price",
        netprice: "Net Price",
        netpricequantity: "Price Unit",
        priceunit: "Price Unit",
        orderpriceunit: "Order Price Unit",
        scheduleline: "Schedule Line",
        schedulelinedeliverydate: "Delivery Date",
        deliverydate: "Delivery Date",
        schedulelineorderquantity: "Schedule Quantity",
        schedulequantity: "Schedule Quantity",
        accountassignmentcategory: "Account Assignment",
        accountassignment: "Account Assignment",
        accountassignmentnumber: "Account Assignment Number",
        acctassgmtno: "Account Assignment Number",
        costcenter: "Cost Center",
        glaccount: "GL Account",
        textobjecttype: "Text Object Type",
        textid: "Text Object Type",
        language: "Language",
        languagekey: "Language",
        plainlongtext: "Long Text",
        longtext: "Long Text"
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
        // The app loads xlsx only when an Excel file or export requires it,
        // trying multiple CDNs before failing back to a user-facing error.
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

    function _toTrimmedString(vValue) {
        return vValue === undefined || vValue === null ? "" : String(vValue).trim();
    }

    function _normalizeLanguageCode(vValue) {
        var sValue = _toTrimmedString(vValue);
        var sAliasKey = sValue.toLowerCase();

        return LANGUAGE_CODE_ALIASES[sAliasKey] || sValue.toUpperCase();
    }

    function _normalizeTextObjectType(vValue, sDefaultValue, oAliases) {
        var sValue = _toTrimmedString(vValue);
        var sAliasKey = sValue.toLowerCase();

        if (!sValue) {
            return sDefaultValue;
        }

        return oAliases[sAliasKey] || sValue.toUpperCase();
    }

    function _firstTrimmedRowValue(oRow, aKeys) {
        var i;
        var sValue;

        for (i = 0; i < aKeys.length; i++) {
            sValue = _toTrimmedString(oRow[aKeys[i]]);

            if (sValue) {
                return sValue;
            }
        }

        return "";
    }

    function _normalizeIncotermsClassification(oRow) {
        return _firstTrimmedRowValue(oRow, [
            "IncotermsClassification",
            "Incoterms",
            "incoterms_classification",
            "incoterms"
        ]).toUpperCase();
    }

    function _normalizeTaxCode(vValue) {
        var sValue = _toTrimmedString(vValue).toUpperCase();

        if (/^\d$/.test(sValue)) {
            return "0" + sValue;
        }

        return sValue;
    }

    function _isUpdateRow(oRow) {
        return _deriveFlowType(oRow) === "UPDATE";
    }

    function _compactUpdatePayload(oPayload, oRow, aAlwaysKeep) {
        var oKeep = (aAlwaysKeep || []).reduce(function (oMap, sKey) {
            oMap[sKey] = true;
            return oMap;
        }, {});

        if (!_isUpdateRow(oRow)) {
            return oPayload;
        }

        Object.keys(oPayload || {}).forEach(function (sKey) {
            if (oKeep[sKey]) {
                return;
            }

            if (_toTrimmedString(oPayload[sKey]) === "") {
                delete oPayload[sKey];
            }
        });

        return oPayload;
    }

    function _canonicalizeHeaderKey(sHeader) {
        return _toTrimmedString(sHeader)
            .replace(/[^A-Za-z0-9]/g, "")
            .toLowerCase();
    }

    function _normalizeHeaderName(sHeader) {
        var sTrimmed = _toTrimmedString(sHeader);
        var sCanonical = _canonicalizeHeaderKey(sTrimmed);

        return HEADER_ALIASES[sCanonical] || sTrimmed;
    }

    function _formatDate(vValue) {
        var oDate;

        if (!vValue) {
            return "";
        }

        oDate = new Date(vValue);

        if (isNaN(oDate.getTime())) {
            return _toTrimmedString(vValue);
        }

        return oDate.getFullYear() + "-" +
            String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
            String(oDate.getDate()).padStart(2, "0");
    }

    function _parseCsvLine(sLine) {
        var aFields = [];
        var sCurrent = "";
        var bInQuotes = false;
        var i;
        var sChar;

        for (i = 0; i < sLine.length; i++) {
            sChar = sLine[i];

            if (sChar === '"') {
                if (bInQuotes && sLine[i + 1] === '"') {
                    sCurrent += '"';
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
        // CSV is treated as a generic header-only upload. It still receives
        // source metadata so failed rows can be traced back to line numbers.
        var aLines = sText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
        var aHeaders;

        while (aLines.length && !aLines[aLines.length - 1].trim()) {
            aLines.pop();
        }

        if (aLines.length < 2) {
            throw new Error("The file does not contain enough rows to preview.");
        }

        aHeaders = _parseCsvLine(aLines[0]).map(function (sHeader) {
            return _toTrimmedString(sHeader);
        });

        return aLines.slice(1).reduce(function (aRows, sLine, iIndex) {
            var aValues;
            var oRow = {};
            var bEmpty = true;

            if (!sLine.trim()) {
                return aRows;
            }

            aValues = _parseCsvLine(sLine);

            aHeaders.forEach(function (sHeader, iColumn) {
                var sValue = _toTrimmedString(aValues[iColumn]);

                if (!sHeader) {
                    return;
                }

                oRow[sHeader] = sValue;

                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sourceSheet: "CSV",
                    sourceLine: iIndex + 2,
                    sourceItem: oRow["Item Number"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);
    }

    function _sheetMatrixToObjects(aMatrix, sSheetName) {
        var aHeaders = (aMatrix[0] || []).map(function (sHeader) {
            return _toTrimmedString(sHeader);
        });

        return aMatrix.slice(1).reduce(function (aRows, aLine, iIndex) {
            var oRow = {};
            var bEmpty = true;

            aHeaders.forEach(function (sHeader, iColumn) {
                var sValue;

                if (!sHeader) {
                    return;
                }

                sValue = _toTrimmedString(aLine[iColumn]);
                oRow[sHeader] = sValue;

                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sourceSheet: sSheetName || "Sheet1",
                    sourceLine: iIndex + 2,
                    sourceItem: oRow["Item Number"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);
    }

    function _sheetToDisplayMatrix(XLSX, oSheet) {
        var oRange;
        var aMatrix = [];
        var iRow;
        var iColumn;

        if (!oSheet || !oSheet["!ref"]) {
            return aMatrix;
        }

        oRange = XLSX.utils.decode_range(oSheet["!ref"]);

        for (iRow = oRange.s.r; iRow <= oRange.e.r; iRow++) {
            aMatrix[iRow] = [];

            for (iColumn = oRange.s.c; iColumn <= oRange.e.c; iColumn++) {
                var oCell = oSheet[XLSX.utils.encode_cell({
                    r: iRow,
                    c: iColumn
                })];

                if (!oCell) {
                    aMatrix[iRow][iColumn] = "";
                    continue;
                }

                aMatrix[iRow][iColumn] = oCell.w !== undefined ? oCell.w :
                    (XLSX.utils.format_cell ? XLSX.utils.format_cell(oCell) : oCell.v);
            }
        }

        return aMatrix;
    }

    function _readTemplateSheetRows(XLSX, oSheet, sSheetName) {
        // The template keeps API headers on row 4 and user labels on row 5, with
        // data starting at row 8. Prefer API headers and fall back to labels.
        var aRaw = _sheetToDisplayMatrix(XLSX, oSheet);
        var aApiHeaders = aRaw[3] || [];
        var aLabelHeaders = aRaw[4] || [];
        var iMaxColumns = Math.max(aApiHeaders.length, aLabelHeaders.length);
        var aHeaders = Array.from({ length: iMaxColumns }, function (_, iColumn) {
            var sApiHeader = _normalizeHeaderName(aApiHeaders[iColumn]);
            var sLabelHeader = _normalizeHeaderName(aLabelHeaders[iColumn]);

            return sApiHeader || sLabelHeader || "";
        });

        if (aHeaders.indexOf("Purchase Order") === -1) {
            throw new Error("Template sheet '" + sSheetName + "' must include the 'Purchase Order' column.");
        }

        return aRaw.slice(7).reduce(function (aRows, aLine, iIndex) {
            var oRow = {};
            var bEmpty = true;

            aHeaders.forEach(function (sHeader, iColumn) {
                var sValue;

                if (!sHeader) {
                    return;
                }

                sValue = _toTrimmedString(aLine[iColumn]);
                oRow[sHeader] = sValue;

                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sourceSheet: sSheetName,
                    sourceLine: iIndex + 8,
                    sourceItem: oRow["Item Number"] || oRow["Purchase Order Item"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);
    }

    function _parseExcel(oFile) {
        // Excel files are either recognized templates or generic single-sheet
        // uploads. Template mode preserves all configured sheets separately.
        return _loadXlsxLibrary().then(function (XLSX) {
            return _readFileAsArrayBuffer(oFile).then(function (oBuffer) {
                var oWorkbook = XLSX.read(new Uint8Array(oBuffer), {
                    type: "array",
                    cellDates: true
                });
                var bIsTemplate = oWorkbook.SheetNames.some(function (sName) {
                    return !!SHEET_CONFIG[sName];
                });

                if (!bIsTemplate) {
                    var sFirstSheet = oWorkbook.SheetNames[0];
                    var aGenericMatrix = _sheetToDisplayMatrix(XLSX, oWorkbook.Sheets[sFirstSheet]);

                    if (!aGenericMatrix || aGenericMatrix.length < 2) {
                        throw new Error("The Excel file is empty or has no data rows.");
                    }

                    return {
                        mode: "generic",
                        sheetName: sFirstSheet,
                        rows: _sheetMatrixToObjects(aGenericMatrix, sFirstSheet)
                    };
                }

                return {
                    mode: "template",
                    sheets: Object.keys(SHEET_CONFIG).reduce(function (oResult, sSheetName) {
                        oResult[SHEET_CONFIG[sSheetName].key] = oWorkbook.Sheets[sSheetName] ?
                            _readTemplateSheetRows(XLSX, oWorkbook.Sheets[sSheetName], sSheetName) : [];
                        return oResult;
                    }, {})
                };
            });
        });
    }

    function _friendlyFieldName(sField) {
        return FRIENDLY_FIELD_LABELS[sField] || sField || "Not provided";
    }

    function _safeParseJson(sText) {
        if (!sText) {
            return {};
        }

        try {
            return JSON.parse(sText);
        } catch (oError) {
            return {};
        }
    }

    function _getConfiguredServiceBaseUrl() {
        return _toTrimmedString(SERVICE_CONFIG.baseUrl) || DEFAULT_SERVICE_BASE_URL;
    }

    function _buildBasicAuthToken(sUser, sPassword) {
        return window.btoa(unescape(encodeURIComponent(sUser + ":" + sPassword)));
    }

    function _extractBackendMessage(oParsedBody, sRawText) {
        if (oParsedBody && typeof oParsedBody === "object") {
            return _toTrimmedString(
                oParsedBody.error ||
                oParsedBody.message ||
                oParsedBody.userMessage ||
                oParsedBody.user_message
            );
        }

        return _toTrimmedString(sRawText);
    }

    function buildServiceUrl(sAction) {
        var sUrl = _getConfiguredServiceBaseUrl();
        var aParams = [];
        var sSapClient = _toTrimmedString(SERVICE_CONFIG.sapClient);

        if (sSapClient) {
            aParams.push("sap-client=" + encodeURIComponent(sSapClient));
        }

        if (_toTrimmedString(sAction)) {
            aParams.push("action=" + encodeURIComponent(sAction));
        }

        if (!aParams.length) {
            return sUrl;
        }

        return sUrl + (sUrl.indexOf("?") === -1 ? "?" : "&") + aParams.join("&");
    }

    function buildResourceUrl(sResource) {
        var sUrl = _getConfiguredServiceBaseUrl();
        var aParams = [];
        var sSapClient = _toTrimmedString(SERVICE_CONFIG.sapClient);

        if (sSapClient) {
            aParams.push("sap-client=" + encodeURIComponent(sSapClient));
        }

        aParams.push("resource=" + encodeURIComponent(sResource));

        return sUrl + (sUrl.indexOf("?") === -1 ? "?" : "&") + aParams.join("&");
    }

    function buildRequestHeaders(oOptions) {
        // X-Filename lets backend logs and history rows refer back to the file
        // displayed in UploadPage.
        var oHeaders = {
            "Content-Type": "application/json"
        };
        var sFileName = oOptions && _toTrimmedString(oOptions.fileName);
        var sUser = _toTrimmedString(SERVICE_CONFIG.basicAuthUser);
        var sPassword = _toTrimmedString(SERVICE_CONFIG.basicAuthPassword);

        if (sFileName) {
            oHeaders["X-Filename"] = sFileName;
        }

        // Browser cookies can support same-origin app sessions, but they do not magically provide
        // the ABAP communication-user credentials required by a protected HTTP endpoint.
        // The preferred production setup is an approuter/destination/backend proxy that handles
        // backend authentication server-side instead of exposing credentials in frontend code.
        if (SERVICE_CONFIG.useBasicAuthDevOnly && sUser && sPassword) {
            // Development-only fallback. Direct browser Basic Auth is unsafe for production because
            // the credentials end up in frontend-delivered code and browser requests.
            oHeaders.Authorization = "Basic " + _buildBasicAuthToken(sUser, sPassword);
        }

        return oHeaders;
    }

    function handleHttpError(oResponse, oParsedBody, sRawText) {
        var sBackendMessage = _extractBackendMessage(oParsedBody, sRawText);
        var sMessage;
        var oError;

        if (oResponse.status === 401 || oResponse.status === 403) {
            sMessage = "The upload service request was rejected by the backend (" + oResponse.status +
                "). This is likely a frontend authentication or proxy configuration issue, not a file-content validation issue. " +
                "Use an approuter, destination, or backend proxy for this service.";
        } else if (oResponse.status === 422) {
            sMessage = sBackendMessage || "Validation failed for one or more uploaded rows.";
        } else if (oResponse.status >= 500) {
            sMessage = sBackendMessage || "The backend service returned an internal error while processing the request.";
        } else {
            sMessage = sBackendMessage || ("HTTP " + oResponse.status + " returned from the upload service.");
        }

        oError = new Error(sMessage);
        oError.status = oResponse.status;
        oError.parsedBody = oParsedBody || {};
        oError.rawText = sRawText || "";
        oError.details = (oParsedBody && oParsedBody.details) || [];
        oError.backendMessage = sBackendMessage;
        return oError;
    }

    function performJsonRequest(sUrl, oOptions) {
        var oRequestOptions = oOptions || {};
        var oFetchOptions = {
            method: oRequestOptions.method || "GET",
            headers: buildRequestHeaders({
                fileName: oRequestOptions.fileName
            }),
            // Keep browser cookies/session credentials on the request to match the previous frontend
            // behavior, while still treating them as insufficient for protected backend auth on their own.
            credentials: "include"
        };

        if (Object.prototype.hasOwnProperty.call(oRequestOptions, "body")) {
            oFetchOptions.body = JSON.stringify(oRequestOptions.body);
        }

        return fetch(sUrl, oFetchOptions).then(function (oResponse) {
            return oResponse.text().then(function (sRawText) {
                var oParsedBody = _safeParseJson(sRawText);

                if (!oResponse.ok) {
                    throw handleHttpError(oResponse, oParsedBody, sRawText);
                }

                return {
                    response: oResponse,
                    data: oParsedBody,
                    rawText: sRawText
                };
            });
        });
    }

    function _firstDefined() {
        var iIndex;

        for (iIndex = 0; iIndex < arguments.length; iIndex++) {
            if (arguments[iIndex] !== undefined && arguments[iIndex] !== null) {
                return arguments[iIndex];
            }
        }

        return undefined;
    }

    /**
     * @returns {Promise<AvailableCustomField[]>}
     */
    function fetchAvailableCustomFields() {
        return fetch(buildResourceUrl("custom-fields"), {
            method: "GET",
            headers: Object.assign(buildRequestHeaders(), {
                Accept: "application/json",
                "X-PO-Action": "custom-fields"
            }),
            credentials: "include"
        }).then(function (oResponse) {
            if (!oResponse.ok) {
                throw new Error("Could not load custom fields");
            }

            return oResponse.json();
        }).then(function (aFields) {
            return (Array.isArray(aFields) ? aFields : []).map(function (oField) {
                var sODataName = _firstDefined(oField.odataName, oField.odata_name);

                return {
                    entity: oField.entity,
                    odataName: sODataName,
                    label: _firstDefined(oField.label, sODataName),
                    edmType: _firstDefined(oField.edmType, oField.edm_type),
                    valueType: _firstDefined(oField.valueType, oField.value_type, "STRING"),
                    nullable: oField.nullable === true || oField.nullable === "X",
                    maxLength: _firstDefined(oField.maxLength, oField.max_length, "")
                };
            });
        });
    }

    function setServiceConfig(oOverrides) {
        Object.keys(oOverrides || {}).forEach(function (sKey) {
            if (Object.prototype.hasOwnProperty.call(SERVICE_CONFIG, sKey)) {
                SERVICE_CONFIG[sKey] = oOverrides[sKey];
            }
        });
    }

    function _buildFixHint(oResult) {
        return (
            oResult.fixHint ||
            oResult.fix_hint ||
            "Correct the highlighted value in the Excel template and upload again."
        );
    }

    function _normalizeBackendResult(oResult) {
        var oInclude = oResult.include || {};
        var sSourceSheet = oResult.sourceSheet || oResult.source_sheet || oInclude.sourceSheet || oInclude.source_sheet || "";
        var sSourceLine = oResult.sourceLine || oResult.source_line || oInclude.sourceLine || oInclude.source_line || "";
        var sSourceItem = oResult.sourceItem || oResult.source_item || oInclude.sourceItem || oInclude.source_item || "";

        return {
            id: oResult.id || "",
            success: !!oResult.success,
            action: oResult.action || "PROCESS",
            poInput: oResult.purchaseOrderInput || "",
            poCreated: oResult.purchaseOrderCreated || "",
            userMessage: oResult.userMessage || oResult.user_message || "",
            message: oResult.message || "",
            technicalMessage: oResult.message || "",
            fixHint: _buildFixHint(oResult),
            httpStatus: oResult.httpStatus || "",
            sourceEntity: oResult.sourceEntity || oResult.source_entity || "",
            sourceField: oResult.sourceField || oResult.source_field || "",
            sourceSheet: sSourceSheet,
            sourceLine: sSourceLine,
            sourceItem: sSourceItem,
            changes: oResult.changes || oResult.Changes || "",
            changeDetails: oResult.changeDetails || oResult.changedetails || oResult.change_details || oResult.ChangeDetails || "",
            changedFields: oResult.changedFields || oResult.changedfields || oResult.changed_fields || oResult.ChangedFields || "",
            changeEntries: oResult.changeEntries || oResult.changeentries || oResult.change_entries || oResult.ChangeEntries || ""
        };
    }

    function _containsHistoryPersistenceWarning(vValue) {
        var sText;

        try {
            sText = typeof vValue === "string" ? vValue : JSON.stringify(vValue || {});
        } catch (oError) {
            sText = String(vValue || "");
        }

        return /History persistence warning|CX_SY_OPEN_SQL_DB/i.test(sText);
    }

    function _parseJsonObjectFromText(sText) {
        var sRaw = String(sText || "").trim();
        var iStart;
        var iEnd;

        if (!sRaw) {
            return null;
        }

        try {
            return JSON.parse(sRaw);
        } catch (oError) {
            iStart = sRaw.indexOf("{");
            iEnd = sRaw.lastIndexOf("}");

            if (iStart === -1 || iEnd <= iStart) {
                return null;
            }

            try {
                return JSON.parse(sRaw.slice(iStart, iEnd + 1));
            } catch (oNestedError) {
                return null;
            }
        }
    }

    function _cleanHistoryMessage(sMessage) {
        return String(sMessage || "")
            .replace(/\s*\[SAP code:[^\]]+\]/gi, "")
            .replace(/\s*\[Target:[^\]]+\]/gi, "")
            .replace(/\s*History persistence warning:.*$/i, "")
            .trim();
    }

    function _getReadableHistoryMessage(oRow) {
        var sDirect = oRow.userMessage || oRow.user_message || "";
        var sRaw = oRow.message || oRow.technicalMessage || "";
        var oParsed = _parseJsonObjectFromText(sRaw);
        var sParsedMessage = (
            oParsed &&
            oParsed.error &&
            oParsed.error.message
        ) || (
            oParsed &&
            oParsed.error &&
            oParsed.error.details &&
            oParsed.error.details[0] &&
            oParsed.error.details[0].message
        ) || "";

        if (sDirect && sParsedMessage && /faulty account assignments|\[SAP code:|\[Target:|History persistence warning:/i.test(sDirect)) {
            return sParsedMessage;
        }

        return _cleanHistoryMessage(sDirect || sParsedMessage || sRaw || "Upload failed.");
    }

    function _extractIdFromPoRef(sPoRef) {
        var oMatch = /Create ID\s+([^\s/]+)/i.exec(sPoRef || "");

        return oMatch ? oMatch[1] : "";
    }

    function _extractItemFromPoRef(sPoRef) {
        var oMatch = /Item\s+([^\s/]+)/i.exec(sPoRef || "");

        return oMatch ? oMatch[1] : "";
    }

    function _buildValidationFailureResult(oData, iStatus) {
        var aDetails = oData.details || [];

        return {
            totalProcessed: aDetails.length,
            totalSuccess: 0,
            totalErrors: aDetails.length,
            results: aDetails.map(function (oDetail) {
                return _normalizeBackendResult({
                    id: _extractIdFromPoRef(oDetail.poRef),
                    purchaseOrderInput: "",
                    purchaseOrderCreated: "",
                    action: /^update/i.test(oDetail.poRef || "") ? "UPDATE" : "CREATE",
                    success: false,
                    userMessage: oDetail.message || oData.error || "Validation failed.",
                    message: (oData.error || "Validation failed") + (oDetail.poRef ? " - " + oDetail.poRef : ""),
                    fixHint: oDetail.field ? "Check the '" + _friendlyFieldName(oDetail.field) + "' data for this group before reuploading." : "",
                    httpStatus: iStatus || 422,
                    sourceEntity: "validation",
                    sourceField: oDetail.field || "",
                    include: {
                        sourceSheet: "",
                        sourceLine: "",
                        sourceItem: _extractItemFromPoRef(oDetail.poRef)
                    }
                });
            })
        };
    }

    function _normalizeTemplateRow(oRow, oSheetConfig) {
        // Normalize each workbook row while preserving source sheet/line/item
        // diagnostics for validation messages and failed-row export.
        return Object.keys(oRow).reduce(function (oNormalized, sKey) {
            if (sKey === "__source") {
                return oNormalized;
            }

            oNormalized[sKey] = sKey.indexOf("Date") > -1 ? _formatDate(oRow[sKey]) : _toTrimmedString(oRow[sKey]);
            return oNormalized;
        }, {
            __sheetKey: oSheetConfig.key,
            __sheetLabel: oSheetConfig.label,
            __sheetType: oSheetConfig.type,
            __requiresItem: !!oSheetConfig.requiresItem,
            __source: {
                sourceSheet: oRow.__source.sourceSheet,
                sourceLine: oRow.__source.sourceLine,
                sourceItem: oRow.__source.sourceItem
            }
        });
    }

    function _deriveFlowType(oRow) {
        if (_toTrimmedString(oRow["Purchase Order"])) {
            return "UPDATE";
        }

        if (_toTrimmedString(oRow.ID)) {
            return "CREATE";
        }

        return "INVALID";
    }

    function _deriveGroupKey(oRow) {
        return _deriveFlowType(oRow) === "UPDATE" ? _toTrimmedString(oRow["Purchase Order"]) : _toTrimmedString(oRow.ID);
    }

    function _normalizeIdForPayload(oRow) {
        return _deriveFlowType(oRow) === "UPDATE" ? "" : _toTrimmedString(oRow.ID);
    }

    function _toSnakeCaseKey(sKey) {
        return _toTrimmedString(sKey)
            .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
            .replace(/[^A-Za-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .toLowerCase();
    }

    function _mergeAdditionalPayloadFields(oBasePayload, oRow) {
        Object.keys(oRow || {}).forEach(function (sKey) {
            var sPayloadKey;
            var vValue;

            if (sKey.indexOf("__") === 0) {
                return;
            }

            sPayloadKey = _toSnakeCaseKey(sKey);
            vValue = sKey.indexOf("Date") > -1 ? _formatDate(oRow[sKey]) : _toTrimmedString(oRow[sKey]);

            if (sPayloadKey === "incoterms" && oBasePayload.incoterms_classification) {
                return;
            }

            if (sPayloadKey === "tax_code") {
                vValue = _normalizeTaxCode(vValue);
            }

            if (!sPayloadKey || !vValue || Object.prototype.hasOwnProperty.call(oBasePayload, sPayloadKey)) {
                return;
            }

            oBasePayload[sPayloadKey] = vValue;
        });

        return oBasePayload;
    }

    function _indexTemplateRows(oTemplateRowsByKey) {
        var oIndex = {
            createHeaders: Object.create(null),
            updateHeaders: Object.create(null),
            createItems: Object.create(null),
            updateItems: Object.create(null)
        };

        (oTemplateRowsByKey.headers || []).forEach(function (oRow) {
            var sFlowType = _deriveFlowType(oRow);
            var sGroupKey = _deriveGroupKey(oRow);

            if (!sGroupKey) {
                return;
            }

            if (sFlowType === "CREATE") {
                oIndex.createHeaders[sGroupKey] = true;
            } else if (sFlowType === "UPDATE") {
                oIndex.updateHeaders[sGroupKey] = true;
            }
        });

        (oTemplateRowsByKey.items || []).forEach(function (oRow) {
            var sFlowType = _deriveFlowType(oRow);
            var sGroupKey = _deriveGroupKey(oRow);
            var sItemNumber = _toTrimmedString(oRow["Item Number"]);

            if (!sGroupKey || !sItemNumber) {
                return;
            }

            if (sFlowType === "CREATE") {
                oIndex.createItems[sGroupKey + "::" + sItemNumber] = true;
            } else if (sFlowType === "UPDATE") {
                oIndex.updateItems[sGroupKey + "::" + sItemNumber] = true;
            }
        });

        return oIndex;
    }

    function _buildValidationForRow(oRow, oIndex) {
        var sFlowType = _deriveFlowType(oRow);
        var sGroupKey = _deriveGroupKey(oRow);
        var sItemNumber = _toTrimmedString(oRow["Item Number"]);
        var aErrors = [];
        var aWarnings = [];

        if (!oRow.ID && !_toTrimmedString(oRow["Purchase Order"])) {
            aErrors.push("Blank ID and blank Purchase Order. CREATE needs ID, UPDATE needs Purchase Order.");
        }

        if (oRow.__sheetKey !== "headers") {
            if (sFlowType === "CREATE" && !oIndex.createHeaders[sGroupKey]) {
                aErrors.push("This CREATE child row does not match any CREATE header group with the same ID.");
            }

            if (sFlowType === "UPDATE" && !oIndex.updateHeaders[sGroupKey]) {
                aWarnings.push("This UPDATE child row does not match any uploaded header row with the same Purchase Order.");
            }
        }

        if (oRow.__requiresItem) {
            if (!sItemNumber) {
                aErrors.push("This row requires Item Number.");
            } else if (sFlowType === "CREATE" && !oIndex.createItems[sGroupKey + "::" + sItemNumber]) {
                aErrors.push("This CREATE child row does not match any CREATE item row with the same ID and Item Number.");
            } else if (sFlowType === "UPDATE" && !oIndex.updateItems[sGroupKey + "::" + sItemNumber]) {
                aWarnings.push("This UPDATE child row does not match any uploaded item row with the same Purchase Order and Item Number.");
            }
        }

        if (oRow.__sheetKey === "items" && sFlowType === "UPDATE" && !sItemNumber) {
            aErrors.push("UPDATE item rows require Item Number so the existing item can be changed.");
        }

        return {
            flowType: sFlowType,
            groupKey: sGroupKey,
            errors: aErrors,
            warnings: aWarnings
        };
    }

    function _decorateRowForPreview(oRow, oValidation) {
        var sValidationText = "Ready";

        if (oValidation.errors.length) {
            sValidationText = "Error: " + oValidation.errors.join(" ");
        } else if (oValidation.warnings.length) {
            sValidationText = "Warning: " + oValidation.warnings.join(" ");
        }

        return Object.assign({}, oRow, {
            Flow: oValidation.flowType,
            "Group Key": oValidation.groupKey || "(missing)",
            Validation: sValidationText,
            "Backend Support": "Supported"
        });
    }

    function _buildValidationSummary(oTemplateRowsByKey) {
        // Validate grouping before upload. CREATE rows must group by ID, UPDATE
        // rows by Purchase Order; child rows need a matching header/item context.
        var oIndex = _indexTemplateRows(oTemplateRowsByKey);
        var iErrorCount = 0;
        var iWarningCount = 0;
        var oSeenCreateGroups = Object.create(null);
        var oSeenUpdateGroups = Object.create(null);
        var oPreviewRows = {};
        var aIssues = [];

        Object.keys(oTemplateRowsByKey).forEach(function (sKey) {
            oPreviewRows[sKey] = (oTemplateRowsByKey[sKey] || []).map(function (oRow) {
                var oValidation = _buildValidationForRow(oRow, oIndex);
                var sReference = (oRow.__source.sourceSheet || oRow.__sheetLabel || sKey) + " line " + (oRow.__source.sourceLine || "-");

                if (oValidation.errors.length) {
                    iErrorCount++;
                    oValidation.errors.forEach(function (sMessage) {
                        aIssues.push({
                            severity: "Error",
                            reference: sReference,
                            flowType: oValidation.flowType,
                            groupKey: oValidation.groupKey || "(missing)",
                            message: sMessage
                        });
                    });
                }
                if (oValidation.warnings.length) {
                    iWarningCount++;
                    oValidation.warnings.forEach(function (sMessage) {
                        aIssues.push({
                            severity: "Warning",
                            reference: sReference,
                            flowType: oValidation.flowType,
                            groupKey: oValidation.groupKey || "(missing)",
                            message: sMessage
                        });
                    });
                }
                if (oValidation.flowType === "CREATE" && oValidation.groupKey) {
                    oSeenCreateGroups[oValidation.groupKey] = true;
                }
                if (oValidation.flowType === "UPDATE" && oValidation.groupKey) {
                    oSeenUpdateGroups[oValidation.groupKey] = true;
                }

                return _decorateRowForPreview(oRow, oValidation);
            });
        });

        return {
            errorCount: iErrorCount,
            warningCount: iWarningCount,
            createGroupCount: Object.keys(oSeenCreateGroups).length,
            updateGroupCount: Object.keys(oSeenUpdateGroups).length,
            blocking: false,
            summaryText: Object.keys(oSeenCreateGroups).length + " CREATE groups by ID, " +
                Object.keys(oSeenUpdateGroups).length + " UPDATE groups by Purchase Order, " +
                iErrorCount + " blocking issues, " + iWarningCount + " warnings.",
            previewRows: oPreviewRows,
            issues: aIssues
        };
    }

    function _mapHeaderRow(oRow) {
        // Map friendly template column names into the snake_case request contract
        // consumed by the ABAP HTTP endpoint.
        var sPurchaseOrderType = _toTrimmedString(oRow["PO Type"]);

        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_type: sPurchaseOrderType || (_isUpdateRow(oRow) ? "" : "NB"),
            company_code: _toTrimmedString(oRow["Company Code"]),
            purchasing_organization: _toTrimmedString(oRow["Purchasing Org"]),
            purchasing_group: _toTrimmedString(oRow["Purchasing Group"]),
            supplier: _toTrimmedString(oRow.Vendor),
            document_currency: _toTrimmedString(oRow.Currency),
            purchase_order_date: _formatDate(oRow["Document Date"]),
            payment_terms: _toTrimmedString(oRow["Payment Terms"]),
            incoterms_classification: _normalizeIncotermsClassification(oRow),
            incoterms_transfer_location: _firstTrimmedRowValue(oRow, ["IncotermsTransferLocation", "Incoterms Transfer Location", "incoterms_transfer_location"]),
            incoterms_location1: _firstTrimmedRowValue(oRow, ["IncotermsLocation1", "Incoterms Location 1", "incoterms_location1"]),
            incoterms_location2: _firstTrimmedRowValue(oRow, ["IncotermsLocation2", "Incoterms Location 2", "incoterms_location2"]),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow), oRow, ["purchase_order", "source_sheet", "source_line", "source_item"]);
    }

    function _mapItemRow(oRow) {
        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]) || (_isUpdateRow(oRow) ? "" : "00010"),
            plant: _toTrimmedString(oRow.Plant),
            material: _toTrimmedString(oRow.Material),
            purchase_order_item_text: _toTrimmedString(oRow["Short Text"]),
            order_quantity: _toTrimmedString(oRow.Quantity),
            purchase_order_quantity_unit: _toTrimmedString(oRow.UoM),
            document_currency: _toTrimmedString(oRow.Currency),
            net_price_amount: _toTrimmedString(oRow["Net Price"]),
            net_price_quantity: _toTrimmedString(oRow["Price Unit"]),
            order_price_unit: _toTrimmedString(oRow["Order Price Unit"]),
            account_assignment_category: _toTrimmedString(oRow["Account Assignment"]),
            storage_location: _toTrimmedString(oRow["Storage Location"]),
            tax_code: _normalizeTaxCode(_firstTrimmedRowValue(oRow, ["TaxCode", "Tax Code", "tax_code"])),
            incoterms_classification: _normalizeIncotermsClassification(oRow),
            incoterms_transfer_location: _firstTrimmedRowValue(oRow, ["IncotermsTransferLocation", "Incoterms Transfer Location", "incoterms_transfer_location"]),
            incoterms_location1: _firstTrimmedRowValue(oRow, ["IncotermsLocation1", "Incoterms Location 1", "incoterms_location1"]),
            incoterms_location2: _firstTrimmedRowValue(oRow, ["IncotermsLocation2", "Incoterms Location 2", "incoterms_location2"]),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow), oRow, ["purchase_order", "purchase_order_item", "source_sheet", "source_line", "source_item"]);
    }

    function _mapScheduleRow(oRow) {
        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]),
            schedule_line: _toTrimmedString(oRow["Schedule Line"]) || "0001",
            schedule_line_delivery_date: _formatDate(oRow["Delivery Date"]),
            schedule_line_order_quantity: _toTrimmedString(oRow["Schedule Quantity"] || oRow.Quantity),
            purchase_order_quantity_unit: _toTrimmedString(oRow.UoM),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow), oRow, ["purchase_order", "purchase_order_item", "schedule_line", "source_sheet", "source_line", "source_item"]);
    }

    function _mapAccountAssignmentRow(oRow) {
        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]),
            account_assignment_number: _toTrimmedString(oRow["Account Assignment Number"]) || "01",
            cost_center: _toTrimmedString(oRow["Cost Center"]),
            gl_account: _toTrimmedString(oRow["GL Account"]),
            tax_code: _normalizeTaxCode(_firstTrimmedRowValue(oRow, ["TaxCode", "Tax Code", "tax_code"])),
            document_currency: _toTrimmedString(oRow.Currency),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow), oRow, ["purchase_order", "purchase_order_item", "account_assignment_number", "source_sheet", "source_line", "source_item"]);
    }

    function _mapPoNoteRow(oRow) {
        var sTextObjectType = _normalizeTextObjectType(oRow["Text Object Type"], "F01", PO_NOTE_TEXT_OBJECT_TYPE_ALIASES);
        var sLanguage = _normalizeLanguageCode(oRow.Language) || "EN";
        var sPlainLongText = _toTrimmedString(oRow["Long Text"] || oRow.PlainLongText);

        return _mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            text_object_type: sTextObjectType,
            language: sLanguage,
            plain_long_text: sPlainLongText,
            TextObjectType: sTextObjectType,
            Language: sLanguage,
            PlainLongText: sPlainLongText,
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow);
    }

    function _mapItemNoteRow(oRow) {
        var sTextObjectType = _normalizeTextObjectType(oRow["Text Object Type"], "F02", ITEM_NOTE_TEXT_OBJECT_TYPE_ALIASES);
        var sLanguage = _normalizeLanguageCode(oRow.Language) || "EN";
        var sPlainLongText = _toTrimmedString(oRow["Long Text"] || oRow.PlainLongText);

        return _mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]),
            text_object_type: sTextObjectType,
            language: sLanguage,
            plain_long_text: sPlainLongText,
            TextObjectType: sTextObjectType,
            Language: sLanguage,
            PlainLongText: sPlainLongText,
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow);
    }

    function _groupNotesByPoReference(aNotes, bItemNotes) {
        return (aNotes || []).reduce(function (oLookup, oNote) {
            var sKey = oNote.purchase_order || oNote.id;
            var oODataNote;

            if (!sKey || !oNote.plain_long_text) {
                return oLookup;
            }

            oODataNote = {
                TextObjectType: oNote.TextObjectType || oNote.text_object_type,
                Language: oNote.Language || oNote.language,
                PlainLongText: oNote.PlainLongText || oNote.plain_long_text
            };

            if (bItemNotes) {
                oODataNote.PurchaseOrderItem = oNote.purchase_order_item;
            }

            if (!oLookup[sKey]) {
                oLookup[sKey] = [];
            }

            oLookup[sKey].push(oODataNote);
            return oLookup;
        }, {});
    }

    function _attachODataNotesToPayload(oRequestBody) {
        var oHeaderNotesByRef = _groupNotesByPoReference(oRequestBody.po_notes, false);
        var oItemNotesByRef = _groupNotesByPoReference(oRequestBody.item_notes, true);

        oRequestBody.headers.forEach(function (oHeader) {
            var sHeaderRef = oHeader.purchase_order || oHeader.id;
            var aHeaderNotes = oHeaderNotesByRef[sHeaderRef] || [];

            if (aHeaderNotes.length) {
                oHeader._PurchaseOrderNote = aHeaderNotes;
            }
        });

        oRequestBody.items.forEach(function (oItem) {
            var sItemRef = oItem.purchase_order || oItem.id;
            var aItemNotes = (oItemNotesByRef[sItemRef] || []).filter(function (oNote) {
                return !oNote.PurchaseOrderItem || oNote.PurchaseOrderItem === oItem.purchase_order_item;
            }).map(function (oNote) {
                return {
                    TextObjectType: oNote.TextObjectType,
                    Language: oNote.Language,
                    PlainLongText: oNote.PlainLongText
                };
            });

            if (aItemNotes.length) {
                oItem._PurchaseOrderItemNote = aItemNotes;
            }
        });

        return oRequestBody;
    }

    function _buildFlatPayload(oTemplateRowsByKey) {
        return {
            headers: (oTemplateRowsByKey.headers || []).map(_mapHeaderRow),
            items: (oTemplateRowsByKey.items || []).map(_mapItemRow),
            schedule_lines: (oTemplateRowsByKey.schedule_lines || []).map(_mapScheduleRow),
            account_assign: (oTemplateRowsByKey.account_assign || []).map(_mapAccountAssignmentRow),
            po_notes: (oTemplateRowsByKey.po_notes || []).map(_mapPoNoteRow),
            item_notes: (oTemplateRowsByKey.item_notes || []).map(_mapItemNoteRow)
        };
    }

    function _clonePayload(oPayload) {
        return JSON.parse(JSON.stringify(oPayload || {}));
    }

    /**
     * @param {object} oPayload
     * @param {SelectedCustomField[]} aCustomFields
     * @returns {object}
     */
    function buildPayloadWithCustomFields(oPayload, aCustomFields) {
        var oNextPayload = _clonePayload(oPayload);

        oNextPayload.customFields = (aCustomFields || []).map(function (oField) {
            return {
                entity: oField.entity,
                id: _toTrimmedString(oField.id),
                purchaseOrder: _toTrimmedString(oField.purchaseOrder),
                purchaseOrderItem: _toTrimmedString(oField.purchaseOrderItem),
                odataName: _toTrimmedString(oField.odataName),
                value: _toTrimmedString(oField.value),
                valueType: oField.valueType
            };
        });
        return oNextPayload;
    }

    function _parseTemplatePayload(oTemplateRowsByKey) {
        // Convert parsed workbook sheets into normalized rows, validation
        // details, and the flat backend payload arrays.
        var oNormalizedRowsByKey = {};
        var oConfigByKey = Object.keys(SHEET_CONFIG).reduce(function (oMap, sSheetName) {
            oMap[SHEET_CONFIG[sSheetName].key] = SHEET_CONFIG[sSheetName];
            return oMap;
        }, {});

        Object.keys(oTemplateRowsByKey).forEach(function (sKey) {
            oNormalizedRowsByKey[sKey] = (oTemplateRowsByKey[sKey] || []).map(function (oRow) {
                return _normalizeTemplateRow(oRow, oConfigByKey[sKey]);
            });
        });

        return {
            rowsByKey: oNormalizedRowsByKey,
            validation: _buildValidationSummary(oNormalizedRowsByKey),
            payload: _buildFlatPayload(oNormalizedRowsByKey)
        };
    }

    function _buildGenericPayload(aRows) {
        return _parseTemplatePayload({
            headers: aRows.map(function (oRow) {
                return Object.assign({}, oRow, {
                    __sheetKey: "headers",
                    __sheetLabel: "Flat File",
                    __sheetType: "header",
                    __requiresItem: false
                });
            }),
            items: [],
            schedule_lines: [],
            account_assign: [],
            po_notes: [],
            item_notes: []
        });
    }

    function parseFile(oFile) {
        // Public parse entry point used by UploadPage. It returns the backend
        // payload and the preview model from the same normalized row set.
        var sExtension = _validateExtension(oFile.name);

        if (sExtension === "csv") {
            return _readFileAsText(oFile).then(function (sContent) {
                var aRows = _parseCsv(sContent);
                var oParsed = _buildGenericPayload(aRows);

                return {
                    payload: oParsed.payload,
                    validation: oParsed.validation,
                    preview: PreviewModelBuilder.buildGenericPreview("CSV preview", oParsed.rowsByKey.headers, oParsed.validation),
                    meta: {
                        rowCount: aRows.length,
                        mode: "generic",
                        validationSummary: oParsed.validation.summaryText
                    }
                };
            });
        }

        return _parseExcel(oFile).then(function (oExcelResult) {
            var oParsed;

            if (oExcelResult.mode === "generic") {
                oParsed = _buildGenericPayload(oExcelResult.rows);
                return {
                    payload: oParsed.payload,
                    validation: oParsed.validation,
                    preview: PreviewModelBuilder.buildGenericPreview(oExcelResult.sheetName || "Excel preview", oParsed.rowsByKey.headers, oParsed.validation),
                    meta: {
                        rowCount: oExcelResult.rows.length,
                        mode: "generic",
                        validationSummary: oParsed.validation.summaryText
                    }
                };
            }

            oParsed = _parseTemplatePayload(oExcelResult.sheets);
            return {
                payload: oParsed.payload,
                validation: oParsed.validation,
                preview: PreviewModelBuilder.buildTemplatePreview(oParsed.rowsByKey, SHEET_CONFIG, oParsed.validation),
                meta: {
                    rowCount: Object.keys(oParsed.rowsByKey).reduce(function (iTotal, sKey) {
                        return iTotal + (oParsed.rowsByKey[sKey] || []).length;
                    }, 0),
                    mode: "template",
                    validationSummary: oParsed.validation.summaryText
                }
            };
        });
    }

    function uploadPurchaseOrders(oPayload, sFileName) {
        // Public upload entry point. It posts the already-previewed payload and
        // normalizes backend row results for display/export/navigation.
        var oRequestBody;
        var iPayloadRowCount = ["headers", "items", "schedule_lines", "account_assign", "po_notes", "item_notes"].reduce(function (iTotal, sKey) {
            return iTotal + ((oPayload[sKey] || []).length);
        }, 0);

        if (!iPayloadRowCount) {
            return Promise.reject(new Error("No rows were found to upload."));
        }

        oRequestBody = _attachODataNotesToPayload({
            headers: oPayload.headers || [],
            items: oPayload.items || [],
            schedule_lines: oPayload.schedule_lines || [],
            account_assign: oPayload.account_assign || [],
            po_notes: oPayload.po_notes || [],
            item_notes: oPayload.item_notes || []
        });

        if ((oPayload.customFields || []).length) {
            oRequestBody.customFields = oPayload.customFields;
        }

        window.__lastUploadRequestBody = oRequestBody;
        console.log("UPLOAD REQUEST BODY", JSON.stringify(oRequestBody, null, 2));

        return performJsonRequest(buildServiceUrl(""), {
            method: "POST",
            fileName: sFileName || "",
            body: oRequestBody
        })
            .then(function (oRequestResult) {
                var oData = oRequestResult.data || {};
                var aResults = (oData.results || []).map(_normalizeBackendResult);

                return {
                    totalProcessed: oData.totalProcessed || aResults.length,
                    totalSuccess: oData.totalSuccess || 0,
                    totalErrors: oData.totalErrors || 0,
                    results: aResults,
                    historyPersistenceWarning: _containsHistoryPersistenceWarning(oData)
                };
            })
            .catch(function (oError) {
                if (oError.status === 422 && Array.isArray(oError.details)) {
                    return _buildValidationFailureResult(oError.parsedBody, oError.status);
                }

                throw oError;
            });
    }

    function exportFailedRowsAsTemplate(oFile, oPayload, aFailedRows, sOriginalFileName) {
        // Rebuild a workbook containing only failed source rows, grouped back
        // into the original template sheet structure.
        var oFailureLookup = (aFailedRows || []).reduce(function (oLookup, oRow) {
            if (oRow.sourceSheet && oRow.sourceLine) {
                oLookup[oRow.sourceSheet + "::" + oRow.sourceLine] = true;
            }
            return oLookup;
        }, {});

        return _loadXlsxLibrary().then(function (XLSX) {
            var oWorkbook = XLSX.utils.book_new();

            Object.keys(SHEET_CONFIG).forEach(function (sSheetName) {
                var sKey = SHEET_CONFIG[sSheetName].key;
                var aRows = (oPayload[sKey] || []).filter(function (oRow) {
                    return !!oFailureLookup[oRow.source_sheet + "::" + oRow.source_line];
                });
                var aHeaders;
                var aMatrix;

                if (!aRows.length) {
                    return;
                }

                aHeaders = Object.keys(aRows[0]).filter(function (sHeader) {
                    return sHeader.indexOf("source_") !== 0;
                });
                aMatrix = [[], [], [], aHeaders, [], [], []];

                aRows.forEach(function (oRow) {
                    aMatrix.push(aHeaders.map(function (sHeader) {
                        return _toTrimmedString(oRow[sHeader]);
                    }));
                });

                XLSX.utils.book_append_sheet(oWorkbook, XLSX.utils.aoa_to_sheet(aMatrix), sSheetName);
            });

            XLSX.writeFile(oWorkbook, (sOriginalFileName || "PO_Upload").replace(/\.(xlsx|xls|csv)$/i, "") + "_Failed_Rows.xlsx");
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

    function readLocalBulkEditHistory() {
        var sRaw;
        var aRecords;

        try {
            sRaw = window.localStorage.getItem(BULK_HISTORY_STORAGE_KEY);
            aRecords = sRaw ? JSON.parse(sRaw) : [];
        } catch (oError) {
            aRecords = [];
        }

        return Array.isArray(aRecords) ? aRecords : [];
    }

    function appendBulkEditHistory(oRecord) {
        var aRecords = readLocalBulkEditHistory();

        if (!oRecord) {
            return;
        }

        aRecords.unshift(oRecord);
        aRecords = aRecords.slice(0, 100);

        try {
            window.localStorage.setItem(BULK_HISTORY_STORAGE_KEY, JSON.stringify(aRecords));
        } catch (oError) {
            // Audit history should not block a successful SAP update.
        }
    }

    function appendUploadHistory(oUploadResult, sFileName) {
        var aRecords = readLocalBulkEditHistory();
        var sSessionId = (oUploadResult && oUploadResult.localHistorySessionId) || "local-upload-" + Date.now();
        var sTimestamp = new Date().toISOString();
        var aResults = (oUploadResult && oUploadResult.results) || [];

        if (aRecords.some(function (oRecord) {
            return oRecord && oRecord.sessionId === sSessionId;
        })) {
            return;
        }

        if (oUploadResult) {
            oUploadResult.localHistorySessionId = sSessionId;
        }

        aResults.forEach(function (oRow, iIndex) {
            var sMessage = _getReadableHistoryMessage(oRow);

            aRecords.unshift({
                sessionId: sSessionId,
                resultNo: String(iIndex + 1),
                timestamp: sTimestamp,
                uploadedBy: "Current user",
                fileName: sFileName || "",
                totalProcessed: oUploadResult.totalProcessed || aResults.length,
                totalSuccess: oUploadResult.totalSuccess || 0,
                totalErrors: oUploadResult.totalErrors || 0,
                purchaseOrderInput: oRow.poInput || "",
                purchaseOrderResult: oRow.poCreated || "",
                action: oRow.action || "",
                success: !!oRow.success,
                localHistoryKind: "uploadFallback",
                userMessage: sMessage,
                message: sMessage,
                sourceEntity: oRow.sourceEntity || "",
                sourceField: oRow.sourceField || "",
                sourceSheet: oRow.sourceSheet || "",
                sourceLine: oRow.sourceLine || "",
                sourceItem: oRow.sourceItem || "",
                changes: oRow.changes || "",
                changeDetails: oRow.changeDetails || "",
                changedFields: oRow.changedFields || "",
                changeEntries: oRow.changeEntries || ""
            });
        });

        aRecords = aRecords.slice(0, 100);

        try {
            window.localStorage.setItem(BULK_HISTORY_STORAGE_KEY, JSON.stringify(aRecords));
        } catch (oError) {
            // Local history fallback should not block the completed upload.
        }
    }

    function _normalizeHistorySessions(aSessions) {
        return (aSessions || []).map(HistoryFormatter.normalizeHistoryRecord).sort(function (oLeft, oRight) {
            return (oRight.timestampSort || 0) - (oLeft.timestampSort || 0);
        }).map(function (oSession, iIndex) {
            oSession.sessionKey = String(iIndex);
            return oSession;
        });
    }

    function _getHistoryRows(oData) {
        var vRows;
        var aKeys = [
            "sessions",
            "results",
            "history",
            "entries",
            "value",
            "d"
        ];
        var i;
        var sKey;

        function fnCanonical(sValue) {
            return String(sValue || "").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
        }

        function fnLooksLikeHistoryRows(aRows) {
            var oFirst = aRows && aRows[0];

            if (!Array.isArray(aRows)) {
                return false;
            }

            if (!aRows.length) {
                return false;
            }

            return !!(oFirst && typeof oFirst === "object" && Object.keys(oFirst).some(function (sRowKey) {
                return [
                    "sessionid",
                    "resultno",
                    "sessiontimestamp",
                    "uploadedby",
                    "filename",
                    "purchaseorderinput",
                    "purchaseorderresult",
                    "changes"
                ].indexOf(fnCanonical(sRowKey)) > -1;
            }));
        }

        if (Array.isArray(oData)) {
            return oData;
        }

        if (!oData || typeof oData !== "object") {
            return [];
        }

        for (i = 0; i < aKeys.length; i++) {
            sKey = Object.keys(oData).find(function (sCandidate) {
                return sCandidate.toLowerCase() === aKeys[i];
            });

            if (!sKey) {
                continue;
            }

            vRows = oData[sKey];

            if (Array.isArray(vRows) && (!vRows.length || fnLooksLikeHistoryRows(vRows))) {
                return vRows;
            }

            if (vRows && typeof vRows === "object") {
                if (Array.isArray(vRows.results)) {
                    return vRows.results;
                }

                vRows = _getHistoryRows(vRows);
                if (vRows.length) {
                    return vRows;
                }
            }
        }

        sKey = Object.keys(oData).find(function (sCandidate) {
            return fnLooksLikeHistoryRows(oData[sCandidate]);
        });

        if (sKey) {
            return oData[sKey];
        }

        for (i = 0; i < Object.keys(oData).length; i++) {
            vRows = oData[Object.keys(oData)[i]];
            if (vRows && typeof vRows === "object" && !Array.isArray(vRows)) {
                vRows = _getHistoryRows(vRows);
                if (vRows.length) {
                    return vRows;
                }
            }
        }

        return [];
    }

    function _isLocalUploadFallback(oRow) {
        return oRow && (
            oRow.localHistoryKind === "uploadFallback" ||
            String(oRow.sessionId || oRow.session_id || "").indexOf("local-upload-") === 0
        );
    }

    function _historyMatchValue(oRow, aKeys) {
        var i;
        var vValue;

        for (i = 0; i < aKeys.length; i++) {
            vValue = oRow && oRow[aKeys[i]];

            if (vValue !== undefined && vValue !== null && String(vValue).trim()) {
                return String(vValue).trim();
            }
        }

        return "";
    }

    function _historyIdentity(oRow) {
        return [
            _historyMatchValue(oRow, ["fileName", "filename", "file_name"]),
            _historyMatchValue(oRow, ["action"]).toUpperCase(),
            _historyMatchValue(oRow, ["purchaseOrderResult", "purchaseorderresult", "purchase_order_result"]),
            _historyMatchValue(oRow, ["purchaseOrderInput", "purchaseorderinput", "purchase_order_input"])
        ].join("|");
    }

    function _mergeBackendAndLocalHistory(aBackendRows, aLocalRows) {
        var oBackendIdentities = (aBackendRows || []).reduce(function (oLookup, oRow) {
            var sKey = _historyIdentity(oRow);

            if (sKey.replace(/\|/g, "")) {
                oLookup[sKey] = true;
            }

            return oLookup;
        }, {});

        return (aBackendRows || []).concat((aLocalRows || []).filter(function (oRow) {
            if (!_isLocalUploadFallback(oRow)) {
                return true;
            }

            return !oBackendIdentities[_historyIdentity(oRow)];
        }));
    }

    function fetchHistory() {
        return performJsonRequest(buildServiceUrl("history"), {
            method: "GET"
        }).then(function (oRequestResult) {
            var oData = oRequestResult.data || {};
            var aBackendRows = _getHistoryRows(oData);
            var aLocalRows = readLocalBulkEditHistory();

            window.__lastHistoryFetch = {
                backendRowCount: aBackendRows.length,
                localRowCount: aLocalRows.length,
                raw: oData
            };

            return {
                sessions: _normalizeHistorySessions(_mergeBackendAndLocalHistory(aBackendRows, aLocalRows))
            };
        }).catch(function (oError) {
            var aLocalSessions = readLocalBulkEditHistory();

            window.__lastHistoryFetch = {
                error: oError && (oError.message || String(oError)),
                localRowCount: aLocalSessions.length
            };

            if (!aLocalSessions.length) {
                throw oError;
            }

            return {
                sessions: _normalizeHistorySessions(aLocalSessions)
            };
        }).then(function (oResult) {
            return {
                sessions: oResult.sessions,
                successCount: oResult.sessions.filter(function (oItem) {
                    return oItem.success;
                }).length,
                failureCount: oResult.sessions.filter(function (oItem) {
                    return !oItem.success;
                }).length
            };
        });
    }

    return {
        downloadTemplate: downloadTemplate,
        parseFile: parseFile,
        fetchAvailableCustomFields: fetchAvailableCustomFields,
        buildPayloadWithCustomFields: buildPayloadWithCustomFields,
        uploadPurchaseOrders: uploadPurchaseOrders,
        fetchHistory: fetchHistory,
        appendBulkEditHistory: appendBulkEditHistory,
        appendUploadHistory: appendUploadHistory,
        exportFailedRowsAsTemplate: exportFailedRowsAsTemplate,
        serviceConfig: SERVICE_CONFIG,
        setServiceConfig: setServiceConfig,
        buildServiceUrl: buildServiceUrl
    };
});
