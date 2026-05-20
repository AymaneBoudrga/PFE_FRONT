sap.ui.define([], function () {
    "use strict";

    // Normalizes upload-history rows returned by the backend. The backend can
    // send changes as JSON arrays, message text, or before/after fields, so this
    // utility canonicalizes them for HistoryPage and HistoryDetailPage.
    var CHANGE_FIELD_LABELS = {
        supplier: "Supplier",
        purchasinggroup: "Purchasing Group",
        purchasingorganization: "Purchasing Organization",
        companycode: "Company Code",
        paymentterms: "Payment Terms",
        incotermsclassification: "Incoterms",
        incotermslocation1: "Incoterms Location 1",
        documentcurrency: "Currency",
        purchaseorderdate: "Document Date",
        plant: "Plant",
        material: "Material",
        orderquantity: "Quantity",
        netpriceamount: "Net Price",
        storagelocation: "Storage Location",
        accountassignmentcategory: "Account Assignment",
        schedulelinedeliverydate: "Delivery Date",
        plainlongtext: "Long Text",
        textobjecttype: "Text Type",
        netpricequantity: "Price Unit",
        orderpriceunit: "Order Price Unit"
    };

    function parseTimestamp(sTimestamp) {
        // ABAP timestamps can arrive as YYYYMMDDhhmmss.mmm, while other rows may
        // already look like browser-readable dates. Support both for sorting.
        var oMatch;
        var sNormalized;
        var oParsed;

        if (!sTimestamp) {
            return null;
        }

        oMatch = String(sTimestamp).match(
            /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{1,3}))?$/
        );
        if (oMatch) {
            return new Date(
                Number(oMatch[1]),
                Number(oMatch[2]) - 1,
                Number(oMatch[3]),
                Number(oMatch[4]),
                Number(oMatch[5]),
                Number(oMatch[6]),
                Number((oMatch[7] || "0").padEnd(3, "0"))
            );
        }

        oMatch = String(sTimestamp).match(
            /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:[,.](\d+))?Z?$/
        );
        if (oMatch) {
            return new Date(
                Number(oMatch[1]),
                Number(oMatch[2]) - 1,
                Number(oMatch[3]),
                Number(oMatch[4]),
                Number(oMatch[5]),
                Number(oMatch[6]),
                Number((oMatch[7] || "0").slice(0, 3).padEnd(3, "0"))
            );
        }

        sNormalized = String(sTimestamp).replace(",", ".");
        oParsed = new Date(sNormalized);
        return isNaN(oParsed.getTime()) ? null : oParsed;
    }

    function formatTimestamp(oDate, sFallback) {
        if (!oDate) {
            return sFallback || "";
        }

        return [
            oDate.getFullYear(),
            String(oDate.getMonth() + 1).padStart(2, "0"),
            String(oDate.getDate()).padStart(2, "0")
        ].join("-") + " " + [
            String(oDate.getHours()).padStart(2, "0"),
            String(oDate.getMinutes()).padStart(2, "0"),
            String(oDate.getSeconds()).padStart(2, "0")
        ].join(":");
    }

    function _isBlankValue(vValue) {
        return vValue === undefined || vValue === null || vValue === "";
    }

    function _toText(vValue) {
        if (_isBlankValue(vValue)) {
            return "";
        }

        if (typeof vValue === "object") {
            try {
                return JSON.stringify(vValue);
            } catch (oError) {
                return String(vValue);
            }
        }

        return String(vValue);
    }

    function _getValueByVariants(oSource, aKeys) {
        var i;
        var sKey;
        var sCanonicalKey;
        var aSourceKeys;

        for (i = 0; i < aKeys.length; i++) {
            sKey = aKeys[i];
            if (oSource && oSource[sKey] !== undefined && oSource[sKey] !== null) {
                return oSource[sKey];
            }
        }

        if (!oSource || typeof oSource !== "object") {
            return undefined;
        }

        aSourceKeys = Object.keys(oSource);
        for (i = 0; i < aKeys.length; i++) {
            sCanonicalKey = _canonicalize(aKeys[i]);
            var sMatchedKey = aSourceKeys.find(function (sSourceKey) {
                return _canonicalize(sSourceKey) === sCanonicalKey;
            });

            if (sMatchedKey && oSource[sMatchedKey] !== undefined && oSource[sMatchedKey] !== null) {
                return oSource[sMatchedKey];
            }
        }

        return undefined;
    }

    function _safeParseJson(vValue) {
        if (typeof vValue !== "string" || !vValue.trim()) {
            return null;
        }

        try {
            return JSON.parse(vValue);
        } catch (oError) {
            return null;
        }
    }

    function _valueOrEmpty(vValue) {
        return vValue === undefined || vValue === null ? "" : vValue;
    }

    function _canonicalize(sValue) {
        return String(sValue || "")
            .replace(/[^A-Za-z0-9]/g, "")
            .toLowerCase();
    }

    function _normalizeFieldLabel(sField) {
        // Known technical fields get business labels. Unknown names fall back to
        // a readable split of camelCase/snake_case text.
        var sCanonical = _canonicalize(sField);

        if (!sCanonical) {
            return "Field";
        }

        if (CHANGE_FIELD_LABELS[sCanonical]) {
            return CHANGE_FIELD_LABELS[sCanonical];
        }

        return String(sField || "")
            .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
            .replace(/[_-]+/g, " ")
            .replace(/\s+/g, " ")
            .replace(/^\w/, function (sChar) {
                return sChar.toUpperCase();
            }) || "Field";
    }

    function _normalizeValueForCompare(vValue) {
        var sValue = _toText(vValue).trim();

        if (!sValue) {
            return "";
        }

        sValue = sValue.replace(/,/g, ".");

        if (/^-?\d+(\.\d+)?$/.test(sValue)) {
            return String(Number(sValue));
        }

        return sValue;
    }

    function _formatDisplayValue(vValue) {
        return _isBlankValue(vValue) ? "(blank)" : _toText(vValue);
    }

    function _currentLanguage() {
        var oConfig = typeof sap !== "undefined" && sap.ui && sap.ui.getCore && sap.ui.getCore().getConfiguration &&
            sap.ui.getCore().getConfiguration();

        return String(
            (oConfig && oConfig.getLanguageTag && oConfig.getLanguageTag()) ||
            (oConfig && oConfig.getLanguage && oConfig.getLanguage()) ||
            (typeof navigator !== "undefined" && (navigator.language || navigator.userLanguage)) ||
            "en"
        ).toLowerCase();
    }

    function _isFrench() {
        return _currentLanguage().indexOf("fr") === 0;
    }

    function _formatText(sText) {
        var aArgs = Array.prototype.slice.call(arguments, 1);

        return String(sText || "").replace(/\{(\d+)\}/g, function (sMatch, sIndex) {
            return aArgs[Number(sIndex)] !== undefined ? aArgs[Number(sIndex)] : sMatch;
        });
    }

    function _text(sKey) {
        var oEnglish = {
            success: "Success",
            error: "Error",
            fieldChangesCaptured: "{0} field changes captured",
            noFieldChangesCaptured: "No field-level changes captured"
        };
        var oFrench = {
            success: "Réussi",
            error: "Erreur",
            fieldChangesCaptured: "{0} changements de champs capturés",
            noFieldChangesCaptured: "Aucun changement de champ capturé"
        };

        return (_isFrench() ? oFrench : oEnglish)[sKey] || oEnglish[sKey] || sKey;
    }

    function _changeSummary(iCount) {
        return iCount ? _formatText(_text("fieldChangesCaptured"), iCount) : _text("noFieldChangesCaptured");
    }

    function _buildLocationText(sEntity, sItem, sSourceItem) {
        var aParts = [];
        var sEntityLabel = _toText(sEntity).trim();
        var sItemLabel = _toText(sItem).trim();
        var sFallbackItem = _toText(sSourceItem).trim();

        if (sEntityLabel) {
            aParts.push(_normalizeFieldLabel(sEntityLabel));
        }

        if (sItemLabel) {
            aParts.push("Item " + sItemLabel);
        } else if (sFallbackItem) {
            aParts.push("Item " + sFallbackItem);
        }

        return aParts.join(" · ");
    }

    function _coerceChangeArray(vValue) {
        var vParsed = _safeParseJson(vValue);
        var vSource;
        var aArrayKeys = [
            "items",
            "changes",
            "changeDetails",
            "changedetails",
            "change_details",
            "changedFields",
            "changedfields",
            "changed_fields",
            "details",
            "delta",
            "deltas",
            "changeEntries",
            "changeentries",
            "change_entries"
        ];
        var i;

        if (Array.isArray(vValue)) {
            return vValue;
        }

        if (Array.isArray(vParsed)) {
            return vParsed;
        }

        for (i = 0; i < aArrayKeys.length; i++) {
            if (vValue && typeof vValue === "object" && Array.isArray(vValue[aArrayKeys[i]])) {
                return vValue[aArrayKeys[i]];
            }
        }

        for (i = 0; i < aArrayKeys.length; i++) {
            if (vParsed && typeof vParsed === "object" && Array.isArray(vParsed[aArrayKeys[i]])) {
                return vParsed[aArrayKeys[i]];
            }
        }

        vSource = vParsed || vValue;

        if (vSource && typeof vSource === "object") {
            return Object.keys(vSource).map(function (sKey) {
                var vEntry = vSource[sKey];

                if (vEntry && typeof vEntry === "object" && !Array.isArray(vEntry)) {
                    return Object.assign({}, vEntry, {
                        field: vEntry.field || vEntry.fieldName || vEntry.property || sKey
                    });
                }

                return {
                    field: sKey,
                    newValue: vEntry
                };
            });
        }

        return [];
    }

    function _isFalseChange(sField, vFromValue, vToValue) {
        // Some backend logs repeat unchanged values as field changes. Suppress
        // those so the UI only shows meaningful before/after differences.
        var sFieldCanonical = _canonicalize(sField);
        var sFromNorm = _normalizeValueForCompare(vFromValue);
        var sToNorm = _normalizeValueForCompare(vToValue);

        if (sFromNorm === sToNorm) {
            return true;
        }

        if (sFieldCanonical === "orderpriceunit" && sToNorm === "0") {
            return true;
        }

        return false;
    }

    function _buildChangeEntry(oChange, oRecord, iIndex) {
        var sFieldRaw = _getValueByVariants(oChange, [
            "field",
            "Field",
            "fieldName",
            "FieldName",
            "changedField",
            "changed_field",
            "property",
            "propertyName",
            "PropertyName",
            "path",
            "name"
        ]) || "";
        var sFieldCanonical = _canonicalize(sFieldRaw);
        var vFromRaw = _getValueByVariants(oChange, [
            "old_value",
            "oldvalue",
            "oldValue",
            "OldValue",
            "old",
            "Old",
            "from",
            "From",
            "before",
            "Before",
            "beforeValue",
            "BeforeValue",
            "previousValue",
            "previous",
            "Previous",
            "fromValue",
            "FromValue",
            "valueBefore"
        ]);
        var vToRaw = _getValueByVariants(oChange, [
            "new_value",
            "newvalue",
            "newValue",
            "NewValue",
            "new",
            "New",
            "to",
            "To",
            "after",
            "After",
            "afterValue",
            "AfterValue",
            "currentValue",
            "current",
            "Current",
            "toValue",
            "ToValue",
            "valueAfter",
            "value"
        ]);
        var sFieldLabel;
        var sUser;
        var sFromDisplay;
        var sToDisplay;
        var sFromNormalized;
        var sToNormalized;
        var sEntity;
        var sItem;
        var sSourceItem;
        var sPurchaseOrder;
        var sLocationText;
        var sDescription;

        if (_isFalseChange(sFieldRaw, vFromRaw, vToRaw)) {
            return null;
        }

        sFieldLabel = _normalizeFieldLabel(
            _getValueByVariants(oChange, ["label", "Label"]) || sFieldRaw
        );
        sUser = _getValueByVariants(oChange, [
            "changed_by",
            "changedby",
            "changedBy",
            "ChangedBy",
            "user",
            "actor"
        ]) || _getValueByVariants(oRecord, [
            "uploaded_by",
            "uploadedby",
            "uploadedBy"
        ]) || "User";

        sFromDisplay = _formatDisplayValue(vFromRaw);
        sToDisplay = _formatDisplayValue(vToRaw);
        sFromNormalized = _normalizeValueForCompare(vFromRaw);
        sToNormalized = _normalizeValueForCompare(vToRaw);
        sEntity = _getValueByVariants(oChange, ["entity", "Entity"]);
        sItem = _getValueByVariants(oChange, ["item", "Item"]);
        sSourceItem = _getValueByVariants(oChange, [
            "include_source_item",
            "includeSourceItem",
            "sourceItem"
        ]);
        sPurchaseOrder = _toText(_getValueByVariants(oChange, [
            "purchaseOrder",
            "PurchaseOrder",
            "purchase_order"
        ]) || _getValueByVariants(oRecord, [
            "purchaseOrderResult",
            "purchaseorderresult",
            "purchase_order_result",
            "purchaseOrderInput",
            "purchaseorderinput",
            "purchase_order_input"
        ])).trim();
        sLocationText = _buildLocationText(sEntity, sItem, sSourceItem);

        sDescription = (sPurchaseOrder ? "PO " + sPurchaseOrder + (sLocationText ? " · " : "") : "") +
            (sLocationText || sFieldLabel);

        return {
            id: String(iIndex),
            field: sFieldLabel,
            fromValue: sFromDisplay,
            toValue: sToDisplay,
            description: sDescription,
            entity: _toText(sEntity),
            item: _toText(sItem || sSourceItem),
            purchaseOrder: sPurchaseOrder,
            locationText: sDescription,
            user: sUser,
            sessionId: _valueOrEmpty(_getValueByVariants(oRecord, ["sessionId", "session_id", "sessionid"])),
            resultNo: _valueOrEmpty(_getValueByVariants(oRecord, ["resultNo", "result_no", "resultno"])),
            timestampSort: _valueOrEmpty(_getValueByVariants(oRecord, ["timestampSort"])) || 0,
            _entityCanonical: _canonicalize(sEntity),
            _itemCanonical: _canonicalize(sItem || sSourceItem),
            _fieldCanonical: sFieldCanonical,
            _fromNormalized: sFromNormalized,
            _toNormalized: sToNormalized
        };
    }

    function _extractChangesFromMessage(sMessage, oRecord) {
        // Older result messages embed text like "X changed from A to B". Extract
        // those changes when structured change arrays are not available.
        var oRegex = /([A-Za-z0-9_ ]+?)\s+changed\s+from\s+(.+?)\s+to\s+(.+?)(?:[.;]|$)/gi;
        var oMatch;
        var aMatches = [];
        var oEntry;

        while ((oMatch = oRegex.exec(sMessage || ""))) {
            oEntry = _buildChangeEntry({
                field: oMatch[1],
                oldValue: oMatch[2],
                newValue: oMatch[3]
            }, oRecord, aMatches.length);

            if (oEntry) {
                aMatches.push(oEntry);
            }
        }

        return aMatches;
    }

    function _dedupeChangeEntries(aEntries) {
        var oSeen = Object.create(null);
        var iVisibleIndex = 0;

        return (aEntries || []).filter(function (oEntry) {
            var sKey;

            if (!oEntry) {
                return false;
            }

            sKey = [
                oEntry._entityCanonical || _canonicalize(oEntry.entity),
                oEntry._itemCanonical || _canonicalize(oEntry.item),
                oEntry._fieldCanonical || _canonicalize(oEntry.field),
                oEntry._fromNormalized || _normalizeValueForCompare(oEntry.fromValue),
                oEntry._toNormalized || _normalizeValueForCompare(oEntry.toValue)
            ].join("|");

            if (oSeen[sKey]) {
                return false;
            }

            oSeen[sKey] = true;
            oEntry.id = String(iVisibleIndex++);
            delete oEntry._entityCanonical;
            delete oEntry._itemCanonical;
            delete oEntry._fieldCanonical;
            delete oEntry._fromNormalized;
            delete oEntry._toNormalized;
            return true;
        });
    }

    function _extractChangeEntries(oRecord) {
        var aCandidates = []
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["changes", "Changes"])))
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["changeDetails", "changedetails", "change_details", "ChangeDetails"])))
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["changedFields", "changedfields", "changed_fields", "ChangedFields"])))
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["details"])))
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["delta"])))
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["deltas"])))
            .concat(_coerceChangeArray(_getValueByVariants(oRecord, ["changeEntries", "changeentries", "change_entries", "ChangeEntries"])));

        if (aCandidates.length) {
            return _dedupeChangeEntries(aCandidates.map(function (oChange, iIndex) {
                return _buildChangeEntry(oChange, oRecord, iIndex);
            }));
        }

        return _dedupeChangeEntries(_extractChangesFromMessage(
            _getValueByVariants(oRecord, [
                "usermessage",
                "userMessage",
                "user_message",
                "message"
            ]) || "",
            oRecord
        ));
    }

    /**
     * Converts one backend/local history row into the stable shape consumed by
     * the history list and detail pages.
     */
    function normalizeHistoryRecord(oRecord) {
        // Produce the stable row shape used by both history views, independent
        // of backend casing/naming variants.
        var bSuccess = oRecord.success === "X"
            || oRecord.success === true
            || oRecord.success === "true";
        var sRawTimestamp = _getValueByVariants(oRecord, [
            "sessiontimestamp",
            "session_timestamp",
            "sessionTimestamp",
            "timestampRaw",
            "timestamp"
        ]) || "";
        var oParsedTimestamp = parseTimestamp(sRawTimestamp);
        var aChangeEntries = _extractChangeEntries(oRecord);

        return {
            sessionId: _valueOrEmpty(_getValueByVariants(oRecord, ["sessionId", "sessionid", "session_id"])),
            resultNo: _valueOrEmpty(_getValueByVariants(oRecord, ["resultNo", "resultno", "result_no"])),
            timestamp: formatTimestamp(oParsedTimestamp, sRawTimestamp),
            timestampRaw: sRawTimestamp,
            timestampSort: oParsedTimestamp ? oParsedTimestamp.getTime() : (_getValueByVariants(oRecord, ["timestampSort"]) || 0),
            uploadedBy: _valueOrEmpty(_getValueByVariants(oRecord, ["uploadedBy", "uploadedby", "uploaded_by"])),
            fileName: _valueOrEmpty(_getValueByVariants(oRecord, ["fileName", "filename", "file_name"])),
            totalProcessed: _valueOrEmpty(_getValueByVariants(oRecord, ["totalProcessed", "totalprocessed", "total_processed"])),
            totalSuccess: _valueOrEmpty(_getValueByVariants(oRecord, ["totalSuccess", "totalsuccess", "total_success"])),
            totalErrors: _valueOrEmpty(_getValueByVariants(oRecord, ["totalErrors", "totalerrors", "total_errors"])),
            purchaseOrderInput: _valueOrEmpty(_getValueByVariants(oRecord, ["purchaseOrderInput", "purchaseorderinput", "purchase_order_input"])),
            purchaseOrderResult: _valueOrEmpty(_getValueByVariants(oRecord, ["purchaseOrderResult", "purchaseorderresult", "purchase_order_result"])),
            action: _valueOrEmpty(_getValueByVariants(oRecord, ["action"])),
            success: bSuccess,
            statusText: bSuccess ? _text("success") : _text("error"),
            message: _valueOrEmpty(_getValueByVariants(oRecord, ["userMessage", "usermessage", "user_message", "message"])),
            changeEntries: aChangeEntries,
            changeCount: aChangeEntries.length,
            changeSummary: _changeSummary(aChangeEntries.length)
        };
    }

    /**
     * Filters raw history rows to the selected backend session/result and keeps
     * only rows that carry field-level change entries.
     */
    function normalizeHistoryRecordsForSession(aRecords, sCurrentSessionId, sCurrentResultNo) {
        return (Array.isArray(aRecords) ? aRecords : [])
            .map(normalizeHistoryRecord)
            .filter(function (oRow) {
                if (sCurrentSessionId !== undefined && sCurrentSessionId !== null && sCurrentSessionId !== "") {
                    if (String(oRow.sessionId) !== String(sCurrentSessionId)) {
                        return false;
                    }
                }

                if (sCurrentResultNo !== undefined && sCurrentResultNo !== null && sCurrentResultNo !== "") {
                    return String(oRow.resultNo) === String(sCurrentResultNo);
                }

                return true;
            })
            .filter(function (oRow) {
                return oRow.changeEntries && oRow.changeEntries.length > 0;
            })
            .sort(function (a, b) {
                return (b.timestampSort || 0) - (a.timestampSort || 0);
            });
    }

    /**
     * Merges all matching history rows for the detail page so one session shows
     * every captured change once.
     */
    function buildSessionHistory(aRecords, sCurrentSessionId, sCurrentResultNo) {
        // A detail page combines rows that share the same backend session/result
        // identifiers so all changes from one import are visible together.
        var bHasResultNo = sCurrentResultNo !== undefined && sCurrentResultNo !== null && sCurrentResultNo !== "";
        var aRows = normalizeHistoryRecordsForSession(aRecords, sCurrentSessionId, sCurrentResultNo);
        var oPrimaryRow;
        var aMergedEntries;

        if (!aRows.length && !bHasResultNo && sCurrentSessionId !== undefined && sCurrentSessionId !== null && sCurrentSessionId !== "") {
            aRows = normalizeHistoryRecordsForSession(aRecords, sCurrentSessionId, "");
        }

        if (!aRows.length) {
            return null;
        }

        oPrimaryRow = aRows[0];
        aMergedEntries = _dedupeChangeEntries([].concat.apply([], aRows.map(function (oRow) {
            return oRow.changeEntries || [];
        })));

        return Object.assign({}, oPrimaryRow, {
            changeEntries: aMergedEntries,
            changeCount: aMergedEntries.length,
            changeSummary: _changeSummary(aMergedEntries.length)
        });
    }

    return {
        normalizeHistoryRecord: normalizeHistoryRecord,
        normalizeHistoryRecordsForSession: normalizeHistoryRecordsForSession,
        buildSessionHistory: buildSessionHistory
    };
});
