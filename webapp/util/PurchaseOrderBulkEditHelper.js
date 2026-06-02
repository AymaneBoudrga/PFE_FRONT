sap.ui.define([
    "com/universap/po/purchaseorderpfe/util/PurchaseOrderBulkEditFieldCatalog"
], function (PurchaseOrderBulkEditFieldCatalog) {
    "use strict";

    // Pure helper for bulk edit. It defines the editable PO sections, converts
    // field catalogs into editor rows, decorates backend results, and handles SAP
    // field dependencies that should not live in the controller.
    var ENTITY_EDIT_CONFIGS = [
        {
            sectionKey: "header",
            title: "Header",
            entitySet: "PurchaseOrder",
            entityType: "PurchaseOrder_Type",
            keyFields: ["PurchaseOrder"],
            summaryFields: ["PurchaseOrderType", "Supplier", "CompanyCode"]
        },
        {
            sectionKey: "items",
            title: "Items",
            entitySet: "PurchaseOrderItem",
            entityType: "PurchaseOrderItem_Type",
            keyFields: ["PurchaseOrder", "PurchaseOrderItem"],
            summaryFields: ["PurchaseOrderItem", "Material", "PurchaseOrderItemText"]
        },
        {
            sectionKey: "scheduleLines",
            title: "Schedule Lines",
            entitySet: "PurchaseOrderScheduleLine",
            entityType: "PurchaseOrderScheduleLine_Type",
            keyFields: ["PurchaseOrder", "PurchaseOrderItem", "ScheduleLine"],
            summaryFields: ["PurchaseOrderItem", "ScheduleLine", "Batch"]
        },
        {
            sectionKey: "accountAssignments",
            title: "Account Assignments",
            entitySet: "PurchaseOrderAccountAssignment",
            entityType: "PurchaseOrderAccountAssignment_Type",
            keyFields: ["PurchaseOrder", "PurchaseOrderItem", "AccountAssignmentNumber"],
            summaryFields: ["PurchaseOrderItem", "AccountAssignmentNumber", "CostCenter"]
        },
        {
            sectionKey: "poNotes",
            title: "Header Texts",
            entitySet: "PurchaseOrderNote",
            entityType: "PurchaseOrderNote_Type",
            keyFields: ["PurchaseOrder", "TextObjectType", "Language"],
            summaryFields: ["TextObjectType", "Language", "PlainLongText"]
        },
        {
            sectionKey: "itemNotes",
            title: "Item Texts",
            entitySet: "PurchaseOrderItemNote",
            entityType: "PurchaseOrderItemNote_Type",
            keyFields: ["PurchaseOrder", "PurchaseOrderItem", "TextObjectType", "Language"],
            summaryFields: ["PurchaseOrderItem", "TextObjectType", "Language"]
        }
    ];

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

    function _text(sEnglish, sFrench) {
        return _currentLanguage().indexOf("fr") === 0 ? sFrench : sEnglish;
    }
    var ENTITY_CONFIG_MAP = ENTITY_EDIT_CONFIGS.reduce(function (oMap, oConfig) {
        oMap[oConfig.sectionKey] = oConfig;
        oMap[oConfig.entityType] = oConfig;
        oMap[oConfig.entitySet] = oConfig;
        return oMap;
    }, {});
    var SELECTABLE_FIELD_MAP = {
        PurchaseOrder: {
            CompanyCode: true,
            Supplier: true,
            PurchaseOrderType: true,
            PurchasingOrganization: true,
            PurchasingGroup: true,
            PaymentTerms: true,
            DocumentCurrency: true,
            IncotermsClassification: true,
            IncotermsLocation1: true,
            IncotermsLocation2: true
        },
        PurchaseOrderItem: {
            Plant: true,
            Material: true,
            MaterialGroup: true,
            OrderQuantityUnit: true,
            PurchaseOrderQuantityUnit: true,
            TaxCode: true,
            DocumentCurrency: true
        },
        PurchaseOrderScheduleLine: {
            Batch: true,
            PurchaseOrderQuantityUnit: true
        },
        PurchaseOrderAccountAssignment: {
            CostCenter: true,
            GLAccount: true,
            WBSElement: true,
            MasterFixedAsset: true
        },
        PurchaseOrderNote: {
            Language: true,
            TextObjectType: true
        },
        PurchaseOrderItemNote: {
            Language: true,
            TextObjectType: true
        }
    };
    var EDITABLE_KEY_FIELDS_BY_TYPE = {
        PurchaseOrderNote_Type: {
            TextObjectType: {
                label: "Text Object Type",
                type: "select"
            },
            Language: {
                label: "Language",
                type: "select"
            }
        },
        PurchaseOrderItemNote_Type: {
            TextObjectType: {
                label: "Text Object Type",
                type: "select"
            },
            Language: {
                label: "Language",
                type: "select"
            }
        }
    };

    function fieldOptionsCacheKey(sEntitySet, sProperty) {
        return sEntitySet + "::" + sProperty;
    }

    function normalizeFieldOptions(aOptions, vCurrentValue) {
        var oSeen = {};
        var aNormalized = [{
            key: "",
            text: ""
        }];

        (aOptions || []).forEach(function (oOption) {
            var sKey = String(oOption && oOption.key !== undefined && oOption.key !== null ? oOption.key : "");

            if (!sKey || oSeen[sKey]) {
                return;
            }

            oSeen[sKey] = true;
            aNormalized.push({
                key: sKey,
                text: String(oOption.text !== undefined && oOption.text !== null ? oOption.text : sKey)
            });
        });

        if (vCurrentValue !== undefined && vCurrentValue !== null && String(vCurrentValue) && !oSeen[String(vCurrentValue)]) {
            aNormalized.push({
                key: String(vCurrentValue),
                text: String(vCurrentValue)
            });
        }

        return aNormalized;
    }

    function metadataFieldExclusions(oConfig) {
        return (oConfig.keyFields || []).concat(["SAP__Messages"]).reduce(function (oMap, sField) {
            oMap[sField] = !(EDITABLE_KEY_FIELDS_BY_TYPE[oConfig.entityType] || {})[sField];
            return oMap;
        }, {});
    }

    function isSelectableMetadataField(oConfig, oProperty) {
        var oSelectableMap = SELECTABLE_FIELD_MAP[oConfig.entitySet] || {};

        return ["Edm.String", "Edm.Guid"].indexOf(oProperty.type) > -1 && !!oSelectableMap[oProperty.name];
    }

    function labelForMetadataProperty(sProperty) {
        return String(sProperty || "")
            .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
            .replace(/SAP__/g, "SAP ")
            .trim();
    }

    function editorTypeForEdmType(sType) {
        if (sType === "Edm.Date" || sType === "Edm.DateTimeOffset") {
            return "date";
        }

        if (sType === "Edm.Boolean") {
            return "boolean";
        }

        return "text";
    }

    function mapMetadataPropertiesToFieldCatalog(aProperties, oConfig) {
        // Converts OData properties into the field objects consumed by the UI,
        // excluding keys and technical message fields from editable choices.
        var oExclusions = metadataFieldExclusions(oConfig);
        var aFields = (aProperties || []).filter(function (oProperty) {
            return !oExclusions[oProperty.name];
        }).map(function (oProperty) {
            var bSelectable = isSelectableMetadataField(oConfig, oProperty);

            return {
                property: oProperty.name,
                label: labelForMetadataProperty(oProperty.name),
                type: bSelectable ? "select" : editorTypeForEdmType(oProperty.type),
                edmType: oProperty.type,
                maxLength: oProperty.maxLength || "",
                nullable: oProperty.nullable !== "false"
            };
        });

        aFields.sort(function (oLeft, oRight) {
            return oLeft.label.localeCompare(oRight.label);
        });

        return aFields;
    }

    function ensureEditableKeyFields(oCatalogByType) {
        var oNextCatalog = JSON.parse(JSON.stringify(oCatalogByType || {}));

        Object.keys(EDITABLE_KEY_FIELDS_BY_TYPE).forEach(function (sEntityType) {
            var aFields = oNextCatalog[sEntityType] || [];
            var oExisting = aFields.reduce(function (oMap, oField) {
                oMap[oField.property] = true;
                return oMap;
            }, {});

            Object.keys(EDITABLE_KEY_FIELDS_BY_TYPE[sEntityType]).forEach(function (sProperty) {
                var oConfig = EDITABLE_KEY_FIELDS_BY_TYPE[sEntityType][sProperty];

                if (oExisting[sProperty]) {
                    return;
                }

                aFields.push({
                    property: sProperty,
                    label: oConfig.label || labelForMetadataProperty(sProperty),
                    type: oConfig.type || "text",
                    edmType: "Edm.String",
                    maxLength: "",
                    nullable: false
                });
            });

            oNextCatalog[sEntityType] = aFields.sort(function (oLeft, oRight) {
                return String(oLeft.label || oLeft.property).localeCompare(String(oRight.label || oRight.property));
            });
        });

        return oNextCatalog;
    }

    function loadFieldCatalogFromLocalMetadataFile() {
        return Promise.resolve(ensureEditableKeyFields(PurchaseOrderBulkEditFieldCatalog));
    }

    function selectFieldRequestsFromCatalog(oCatalogByType) {
        var oEntitySetByType = ENTITY_EDIT_CONFIGS.reduce(function (oMap, oConfig) {
            oMap[oConfig.entityType] = oConfig.entitySet;
            return oMap;
        }, {});
        var oUnique = {};

        Object.keys(oCatalogByType || {}).forEach(function (sEntityType) {
            var sEntitySet = oEntitySetByType[sEntityType];

            (oCatalogByType[sEntityType] || []).forEach(function (oField) {
                var sCacheKey;

                if (oField.type !== "select" || !sEntitySet) {
                    return;
                }

                sCacheKey = fieldOptionsCacheKey(sEntitySet, oField.property);
                oUnique[sCacheKey] = {
                    cacheKey: sCacheKey,
                    entitySet: sEntitySet,
                    property: oField.property
                };
            });
        });

        return Object.keys(oUnique).map(function (sKey) {
            return oUnique[sKey];
        });
    }

    function friendlyEntityName(sEntitySet) {
        return {
            PurchaseOrder: _text("Header", "En-tête"),
            PurchaseOrderItem: _text("Item", "Poste"),
            PurchaseOrderScheduleLine: _text("Schedule Line", "Échéance"),
            PurchaseOrderAccountAssignment: _text("Account Assignment", "Imputation"),
            PurchaseOrderNote: _text("Header Text", "Texte d'en-tête"),
            PurchaseOrderItemNote: _text("Item Text", "Texte de poste")
        }[sEntitySet] || _text("Purchase Order", "Commande d'achat");
    }

    function friendlyErrorMessage(sMessage) {
        // Translate common SAP/OData technical errors into actionable text while
        // leaving unknown messages available for troubleshooting.
        var sText = String(sMessage || "");
        var sLower = sText.toLowerCase();
        var oInvalidPropertyMatch = /Property\s+'([^']+)'\s+is\s+invalid/i.exec(sText);

        if (!sText) {
            return _text(
                "We could not save this change. Please review the values and try again.",
                "Impossible d'enregistrer cette modification. Vérifiez les valeurs, puis réessayez."
            );
        }

        if (oInvalidPropertyMatch) {
            return _text("SAP rejected invalid property", "SAP a rejeté la propriété invalide") + " '" + oInvalidPropertyMatch[1] + "'.";
        }

        if (/purchaseorderquantityunit/.test(sLower)) {
            return _text("Please choose the quantity unit together with the quantity.", "Choisissez l'unité de quantité avec la quantité.");
        }

        if (/openpurchaseorderquantity/.test(sLower)) {
            return _text("Please review the open quantity and unit, then try again.", "Vérifiez la quantité ouverte et l'unité, puis réessayez.");
        }

        if (/schedulelineorderquantity/.test(sLower)) {
            return _text("Please review the delivery quantity and unit, then try again.", "Vérifiez la quantité de livraison et l'unité, puis réessayez.");
        }

        if (/netpricequantity/.test(sLower) && /orderpriceunit/.test(sLower)) {
            return _text("Please provide the order price unit together with the net price quantity.", "Renseignez l'unité de prix de commande avec la quantité de prix net.");
        }

        if (/xml stream|cx_sxml_parse_error|malformed syntax|bad request/.test(sLower)) {
            return _text("This change could not be understood by the backend. Please review the values and try again.", "Le backend n'a pas pu interpréter cette modification. Vérifiez les valeurs, puis réessayez.");
        }

        if (/unauthorized|forbidden|csrf|authorization|authenticate/.test(sLower)) {
            return _text("You do not currently have access to save this change.", "Vous n'avez pas l'autorisation d'enregistrer cette modification.");
        }

        if (/timeout|gateway|destination|refused|connect/.test(sLower)) {
            return _text("The system is temporarily unavailable. Please try again in a moment.", "Le système est temporairement indisponible. Réessayez dans un instant.");
        }

        return sText
            .replace(/PurchaseOrderQuantityUnit/g, "Quantity Unit")
            .replace(/OpenPurchaseOrderQuantity/g, "Open Quantity")
            .replace(/ScheduleLineOrderQuantity/g, "Schedule Line Quantity")
            .replace(/NetPriceQuantity/g, "Net Price Quantity")
            .replace(/OrderPriceUnit/g, "Order Price Unit")
            .replace(/PurchaseOrderScheduleLine/g, "Schedule Line")
            .replace(/PurchaseOrderItem/g, "Item")
            .replace(/PurchaseOrderAccountAssignment/g, "Account Assignment")
            .replace(/PurchaseOrderItemNote/g, "Item Text")
            .replace(/PurchaseOrderNote/g, "Header Text");
    }

    function formatFieldValueForUser(vValue, sType) {
        if (vValue === undefined || vValue === null || vValue === "") {
            return _text("Blank", "Vide");
        }

        if (sType === "boolean") {
            return vValue ? _text("Yes", "Oui") : _text("No", "Non");
        }

        return String(vValue);
    }

    function buildRecordSubtitle(oConfig, oKeys) {
        if (oConfig.entitySet === "PurchaseOrder") {
            return "Header";
        }

        if (oConfig.entitySet === "PurchaseOrderItem") {
            return "Item " + (oKeys.PurchaseOrderItem || "");
        }

        if (oConfig.entitySet === "PurchaseOrderScheduleLine") {
            return "Item " + (oKeys.PurchaseOrderItem || "") + " · Schedule Line " + (oKeys.ScheduleLine || "");
        }

        if (oConfig.entitySet === "PurchaseOrderAccountAssignment") {
            return "Item " + (oKeys.PurchaseOrderItem || "") + " · Account Assignment " + (oKeys.AccountAssignmentNumber || "");
        }

        if (oConfig.entitySet === "PurchaseOrderNote") {
            return "Header Text" + (oKeys.Language ? " · " + oKeys.Language : "");
        }

        if (oConfig.entitySet === "PurchaseOrderItemNote") {
            return "Item " + (oKeys.PurchaseOrderItem || "") + " · Item Text" + (oKeys.Language ? " · " + oKeys.Language : "");
        }

        return "Purchase order details";
    }

    function friendlyResultTarget(sEntitySet, sRecordLabel) {
        var aParts = String(sRecordLabel || "").split(/\s*,\s*/).filter(Boolean);
        var oKeys = aParts.reduce(function (oMap, sPart) {
            var aPair = sPart.split("=");

            if (aPair.length === 2) {
                oMap[aPair[0]] = aPair[1];
            }

            return oMap;
        }, {});

        return buildRecordSubtitle({
            entitySet: sEntitySet
        }, oKeys);
    }

    function decorateUpdateResults(aResults) {
        return (aResults || []).map(function (oResult) {
            return Object.assign({}, oResult, {
                areaLabel: friendlyEntityName(oResult.entitySet),
                targetLabel: friendlyResultTarget(oResult.entitySet, oResult.recordLabel),
                message: oResult.success ? _text("Saved successfully.", "Enregistré avec succès.") : friendlyErrorMessage(oResult.message)
            });
        });
    }

    function recordIdForEntity(sEntitySet, oKeys) {
        return sEntitySet + "::" + Object.keys(oKeys || {}).map(function (sKey) {
            return sKey + "=" + oKeys[sKey];
        }).join("|");
    }

    function summaryTextForRecord(oRecord, oConfig) {
        return (oConfig.summaryFields || []).map(function (sField) {
            return oRecord[sField];
        }).filter(Boolean).join(" · ");
    }

    function buildRecordEditor(oRecord, oConfig, oCatalogByType, oFieldOptionsByKey) {
        // Builds the editable representation of one OData entity record. Every
        // field keeps entity keys so the save flow can PATCH the exact record.
        var aFields = oCatalogByType[oConfig.entityType] || [];
        var oKeys = (oConfig.keyFields || []).reduce(function (oMap, sKey) {
            oMap[sKey] = oRecord[sKey];
            return oMap;
        }, {});
        var sRecordId = recordIdForEntity(oConfig.entitySet, oKeys);

        return {
            recordId: sRecordId,
            entitySet: oConfig.entitySet,
            purchaseOrder: oRecord.PurchaseOrder,
            title: summaryTextForRecord(oRecord, oConfig) || sRecordId,
            subtitle: buildRecordSubtitle(oConfig, oKeys),
            fields: aFields.map(function (oField) {
                var vOriginalValue = oRecord[oField.property];

                return {
                    recordId: sRecordId,
                    entitySet: oConfig.entitySet,
                    purchaseOrder: oRecord.PurchaseOrder,
                    keys: oKeys,
                    property: oField.property,
                    label: oField.label,
                    type: oField.type,
                    edmType: oField.edmType,
                    maxLength: oField.maxLength,
                    originalValue: vOriginalValue,
                    value: vOriginalValue === undefined || vOriginalValue === null ? "" : vOriginalValue,
                    currentValueText: formatFieldValueForUser(vOriginalValue, oField.type),
                    options: oField.type === "select" ?
                        normalizeFieldOptions(oFieldOptionsByKey[fieldOptionsCacheKey(oConfig.entitySet, oField.property)] || [], vOriginalValue) :
                        []
                };
            })
        };
    }

    function buildEditorSectionsFromPurchaseOrder(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey) {
        // Flatten the expanded PO into the six business sections shown in bulk
        // edit: header, items, schedule lines, account assignments, header texts,
        // and item texts.
        var aItems = oPurchaseOrder._PurchaseOrderItem || [];
        var aScheduleLines = [];
        var aAccountAssignments = [];
        var aItemNotes = [];

        aItems.forEach(function (oItem) {
            aScheduleLines = aScheduleLines.concat(oItem._PurchaseOrderScheduleLineTP || []);
            aAccountAssignments = aAccountAssignments.concat(oItem._PurOrdAccountAssignment || []);
            aItemNotes = aItemNotes.concat(oItem._PurchaseOrderItemNote || []);
        });

        return [
            {
                key: "header",
                title: ENTITY_CONFIG_MAP.header.title,
                count: 1,
                records: [buildRecordEditor(oPurchaseOrder, ENTITY_CONFIG_MAP.header, oCatalogByType, oFieldOptionsByKey)]
            },
            {
                key: "items",
                title: ENTITY_CONFIG_MAP.items.title,
                count: aItems.length,
                records: aItems.map(function (oRecord) {
                    return buildRecordEditor(oRecord, ENTITY_CONFIG_MAP.items, oCatalogByType, oFieldOptionsByKey);
                })
            },
            {
                key: "scheduleLines",
                title: ENTITY_CONFIG_MAP.scheduleLines.title,
                count: aScheduleLines.length,
                records: aScheduleLines.map(function (oRecord) {
                    return buildRecordEditor(oRecord, ENTITY_CONFIG_MAP.scheduleLines, oCatalogByType, oFieldOptionsByKey);
                })
            },
            {
                key: "accountAssignments",
                title: ENTITY_CONFIG_MAP.accountAssignments.title,
                count: aAccountAssignments.length,
                records: aAccountAssignments.map(function (oRecord) {
                    return buildRecordEditor(oRecord, ENTITY_CONFIG_MAP.accountAssignments, oCatalogByType, oFieldOptionsByKey);
                })
            },
            {
                key: "poNotes",
                title: ENTITY_CONFIG_MAP.poNotes.title,
                count: (oPurchaseOrder._PurchaseOrderNote || []).length,
                records: (oPurchaseOrder._PurchaseOrderNote || []).map(function (oRecord) {
                    return buildRecordEditor(oRecord, ENTITY_CONFIG_MAP.poNotes, oCatalogByType, oFieldOptionsByKey);
                })
            },
            {
                key: "itemNotes",
                title: ENTITY_CONFIG_MAP.itemNotes.title,
                count: aItemNotes.length,
                records: aItemNotes.map(function (oRecord) {
                    return buildRecordEditor(oRecord, ENTITY_CONFIG_MAP.itemNotes, oCatalogByType, oFieldOptionsByKey);
                })
            }
        ].filter(function (oSection) {
            return oSection.count > 0;
        });
    }

    function fieldMatchesSearch(oField, sQuery) {
        var sNeedle = String(sQuery || "").trim().toLowerCase();

        if (!sNeedle) {
            return true;
        }

        return [
            oField.label,
            oField.property,
            oField.currentValueText,
            oField.value
        ].some(function (vValue) {
            return String(vValue === undefined || vValue === null ? "" : vValue).toLowerCase().indexOf(sNeedle) > -1;
        });
    }

    function applySelectedSectionToRow(oEditorRow, sSelectedSectionKey, sFieldSearchQuery) {
        var sResolvedSearchQuery = sFieldSearchQuery !== undefined ? sFieldSearchQuery : (oEditorRow.fieldSearchQuery || "");
        var sResolvedKey = sSelectedSectionKey || oEditorRow.selectedSectionKey || ((oEditorRow.sections || [])[0] && oEditorRow.sections[0].key) || "";
        var aSections = (oEditorRow.sections || []).map(function (oSection) {
            var iFilteredRecordCount = 0;

            return Object.assign({}, oSection, {
                visible: oSection.key === sResolvedKey,
                records: (oSection.records || []).map(function (oRecord) {
                    var aFields = (oRecord.fields || []).map(function (oField) {
                        return Object.assign({}, oField, {
                            visible: fieldMatchesSearch(oField, sResolvedSearchQuery)
                        });
                    });
                    var iVisibleFieldCount = aFields.filter(function (oField) {
                        return oField.visible;
                    }).length;
                    var bRecordVisible = !sResolvedSearchQuery || iVisibleFieldCount > 0;

                    if (bRecordVisible) {
                        iFilteredRecordCount += 1;
                    }

                    return Object.assign({}, oRecord, {
                        visible: bRecordVisible,
                        visibleFieldCount: iVisibleFieldCount,
                        fields: aFields
                    });
                }),
                filteredRecordCount: iFilteredRecordCount
            });
        });

        return Object.assign({}, oEditorRow, {
            fieldSearchQuery: sResolvedSearchQuery,
            selectedSectionKey: sResolvedKey,
            sections: aSections
        });
    }

    function buildEditorRow(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey) {
        return applySelectedSectionToRow({
            PurchaseOrder: oPurchaseOrder.PurchaseOrder,
            Supplier: oPurchaseOrder.Supplier,
            CompanyCode: oPurchaseOrder.CompanyCode,
            PurchaseOrderType: oPurchaseOrder.PurchaseOrderType,
            PurchasingOrganization: oPurchaseOrder.PurchasingOrganization,
            PurchasingGroup: oPurchaseOrder.PurchasingGroup,
            CreatedByUser: oPurchaseOrder.CreatedByUser,
            LastChangeDateTime: oPurchaseOrder.LastChangeDateTime,
            sections: buildEditorSectionsFromPurchaseOrder(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey)
        });
    }

    function buildFullEditorRows(aPurchaseOrders, oCatalogByType, oFieldOptionsByKey) {
        return (aPurchaseOrders || []).map(function (oPurchaseOrder) {
            return buildEditorRow(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey);
        });
    }

    function editorFieldValueLookup(aEditorRows) {
        var oLookup = {};

        (aEditorRows || []).forEach(function (oEditorRow) {
            (oEditorRow.sections || []).forEach(function (oSection) {
                (oSection.records || []).forEach(function (oRecord) {
                    oLookup[oRecord.recordId] = (oRecord.fields || []).reduce(function (oMap, oField) {
                        oMap[oField.property] = oField.value;
                        return oMap;
                    }, {});
                });
            });
        });

        return oLookup;
    }

    /**
     * Adds dependent field values that SAP requires together with certain edits
     * when those values are already available on the loaded editor rows.
     */
    function augmentDependentChanges(aUpdates, aEditorRows) {
        // Some SAP fields cannot be patched alone. Add dependent values already
        // present on the loaded record when that prevents a backend rejection.
        var oValueLookup = editorFieldValueLookup(aEditorRows);

        return (aUpdates || []).map(function (oUpdate) {
            var oChanges = Object.assign({}, oUpdate.changes);
            var sRecordId = oUpdate.entitySet + "::" + Object.keys(oUpdate.keys || {}).map(function (sKey) {
                return sKey + "=" + oUpdate.keys[sKey];
            }).join("|");
            var oFieldValues = oValueLookup[sRecordId] || {};

            if (oUpdate.entitySet === "PurchaseOrderScheduleLine") {
                if (Object.prototype.hasOwnProperty.call(oChanges, "OpenPurchaseOrderQuantity") &&
                    !Object.prototype.hasOwnProperty.call(oChanges, "PurchaseOrderQuantityUnit") &&
                    oFieldValues.PurchaseOrderQuantityUnit !== undefined) {
                    oChanges.PurchaseOrderQuantityUnit = oFieldValues.PurchaseOrderQuantityUnit;
                }

                if (Object.prototype.hasOwnProperty.call(oChanges, "ScheduleLineOrderQuantity") &&
                    !Object.prototype.hasOwnProperty.call(oChanges, "PurchaseOrderQuantityUnit") &&
                    oFieldValues.PurchaseOrderQuantityUnit !== undefined) {
                    oChanges.PurchaseOrderQuantityUnit = oFieldValues.PurchaseOrderQuantityUnit;
                }
            }

            if (oUpdate.entitySet === "PurchaseOrderItem") {
                if (Object.prototype.hasOwnProperty.call(oChanges, "NetPriceQuantity") &&
                    !Object.prototype.hasOwnProperty.call(oChanges, "OrderPriceUnit") &&
                    oFieldValues.OrderPriceUnit !== undefined &&
                    oFieldValues.OrderPriceUnit !== null &&
                    oFieldValues.OrderPriceUnit !== "") {
                    oChanges.OrderPriceUnit = oFieldValues.OrderPriceUnit;
                }
            }

            return Object.assign({}, oUpdate, {
                changes: oChanges
            });
        });
    }

    /**
     * Detects edits that would fail because a required dependent value is
     * missing from both the draft changes and the loaded source record.
     */
    function findDependentChangeIssues(aUpdates, aEditorRows) {
        // If a dependent value is missing from both the draft and loaded record,
        // return row-level issues instead of sending PATCHes that will fail.
        var oValueLookup = editorFieldValueLookup(aEditorRows);
        var aIssues = [];

        (aUpdates || []).forEach(function (oUpdate) {
            var sRecordId = oUpdate.entitySet + "::" + Object.keys(oUpdate.keys || {}).map(function (sKey) {
                return sKey + "=" + oUpdate.keys[sKey];
            }).join("|");
            var oFieldValues = oValueLookup[sRecordId] || {};
            var oChanges = oUpdate.changes || {};

            if (oUpdate.entitySet === "PurchaseOrderItem" &&
                Object.prototype.hasOwnProperty.call(oChanges, "NetPriceQuantity") &&
                !Object.prototype.hasOwnProperty.call(oChanges, "OrderPriceUnit") &&
                (oFieldValues.OrderPriceUnit === undefined || oFieldValues.OrderPriceUnit === null || oFieldValues.OrderPriceUnit === "")) {
                aIssues.push({
                    purchaseOrder: oUpdate.purchaseOrder || (oUpdate.keys || {}).PurchaseOrder || "",
                    entitySet: oUpdate.entitySet,
                    recordLabel: Object.keys(oUpdate.keys || {}).map(function (sKey) {
                        return sKey + "=" + oUpdate.keys[sKey];
                    }).join(", "),
                    success: false,
                    message: _text(
                        "Together with property 'NetPriceQuantity' also property 'OrderPriceUnit' needs to be provided.",
                        "Avec la propriété 'NetPriceQuantity', la propriété 'OrderPriceUnit' doit aussi être renseignée."
                    )
                });
            }
        });

        return aIssues;
    }

    return {
        getEntityEditConfigs: function () {
            return ENTITY_EDIT_CONFIGS.slice();
        },
        fieldOptionsCacheKey: fieldOptionsCacheKey,
        normalizeFieldOptions: normalizeFieldOptions,
        selectFieldRequestsFromCatalog: selectFieldRequestsFromCatalog,
        loadFieldCatalogFromLocalMetadataFile: loadFieldCatalogFromLocalMetadataFile,
        friendlyEntityName: friendlyEntityName,
        friendlyErrorMessage: friendlyErrorMessage,
        decorateUpdateResults: decorateUpdateResults,
        applySelectedSectionToRow: applySelectedSectionToRow,
        buildEditorRow: buildEditorRow,
        buildFullEditorRows: buildFullEditorRows,
        augmentDependentChanges: augmentDependentChanges,
        findDependentChangeIssues: findDependentChangeIssues
    };
});
