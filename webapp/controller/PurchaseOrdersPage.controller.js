sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/Sorter",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "com/universap/po/purchaseorderpfe/util/PurchaseOrderUpdateService",
    "sap/ui/thirdparty/jquery"
], function (
    Controller,
    Filter,
    FilterOperator,
    Sorter,
    History,
    JSONModel,
    MessageBox,
    MessageToast,
    PurchaseOrderUpdateService,
    jQuery
) {
    "use strict";

    return Controller.extend("com.universap.po.purchaseorderpfe.controller.PurchaseOrdersPage", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("purchaseOrders").attachPatternMatched(this._onRouteMatched, this);
            this.getView().setModel(new JSONModel({
                filters: {
                    search: "",
                    companyCode: "",
                    supplier: "",
                    orderType: ""
                },
                sortKey: "changedDesc",
                bulkEdit: {
                    enabled: false,
                    editingActive: false,
                    dialogOpen: false,
                    tableMode: "None",
                    selectedCount: 0,
                    visibleCount: 0,
                    saving: false,
                    resultMessageVisible: false,
                    resultMessageType: "Information",
                    resultMessageText: "",
                    results: [],
                    selectedMap: {},
                    selectedRows: [],
                    editorBusy: false,
                    editorRows: [],
                    fieldCatalogByType: {},
                    fieldOptionsByKey: {},
                    rowDrafts: {},
                    draftCount: 0,
                    metadataLoaded: false
                }
            }), "purchaseOrders");
        },

        _uiModel: function () {
            return this.getView().getModel("purchaseOrders");
        },

        _table: function () {
            return this.byId("purchaseOrdersTable");
        },

        _tableBinding: function () {
            return this._table().getBinding("items");
        },

        _updateVisibleCount: function () {
            this._uiModel().setProperty("/bulkEdit/visibleCount", this._table().getItems().length);
        },

        _entityEditConfigs: function () {
            return [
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
        },

        _entityConfigMap: function () {
            if (!this._oEntityConfigMap) {
                this._oEntityConfigMap = this._entityEditConfigs().reduce(function (oMap, oConfig) {
                    oMap[oConfig.sectionKey] = oConfig;
                    oMap[oConfig.entityType] = oConfig;
                    oMap[oConfig.entitySet] = oConfig;
                    return oMap;
                }, {});
            }

            return this._oEntityConfigMap;
        },

        _metadataFieldExclusions: function (oConfig) {
            return (oConfig.keyFields || []).concat(["SAP__Messages"]).reduce(function (oMap, sField) {
                oMap[sField] = true;
                return oMap;
            }, {});
        },

        _selectableFieldMap: function () {
            return {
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
        },

        _isSelectableMetadataField: function (oConfig, oProperty) {
            var oSelectableMap = this._selectableFieldMap()[oConfig.entitySet] || {};

            return ["Edm.String", "Edm.Guid"].indexOf(oProperty.type) > -1 && !!oSelectableMap[oProperty.name];
        },

        _fieldOptionsCacheKey: function (sEntitySet, sProperty) {
            return sEntitySet + "::" + sProperty;
        },

        _normalizeFieldOptions: function (aOptions, vCurrentValue) {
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
        },

        _fieldOptionsFor: function (sEntitySet, sProperty, vCurrentValue) {
            var oOptionsByKey = this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {};
            var sCacheKey = this._fieldOptionsCacheKey(sEntitySet, sProperty);

            return this._normalizeFieldOptions(oOptionsByKey[sCacheKey] || [], vCurrentValue);
        },

        _selectFieldRequestsFromCatalog: function (oCatalogByType) {
            var oEntitySetByType = this._entityEditConfigs().reduce(function (oMap, oConfig) {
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

                    sCacheKey = this._fieldOptionsCacheKey(sEntitySet, oField.property);
                    oUnique[sCacheKey] = {
                        cacheKey: sCacheKey,
                        entitySet: sEntitySet,
                        property: oField.property
                    };
                }.bind(this));
            }.bind(this));

            return Object.keys(oUnique).map(function (sKey) {
                return oUnique[sKey];
            });
        },

        _ensureBulkEditSelectOptions: function () {
            var oCatalogByType = this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {};
            var oOptionsByKey = Object.assign({}, this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {});
            var aRequests = this._selectFieldRequestsFromCatalog(oCatalogByType).filter(function (oRequest) {
                return !Object.prototype.hasOwnProperty.call(oOptionsByKey, oRequest.cacheKey);
            });

            if (!aRequests.length) {
                return Promise.resolve(oOptionsByKey);
            }

            return Promise.all(aRequests.map(function (oRequest) {
                return PurchaseOrderUpdateService.loadDistinctValuesForEntity(
                    this.getOwnerComponent(),
                    oRequest.entitySet,
                    oRequest.property
                ).then(function (aOptions) {
                    oOptionsByKey[oRequest.cacheKey] = aOptions;
                }).catch(function () {
                    oOptionsByKey[oRequest.cacheKey] = [];
                });
            }.bind(this))).then(function () {
                this._uiModel().setProperty("/bulkEdit/fieldOptionsByKey", oOptionsByKey);
                return oOptionsByKey;
            }.bind(this));
        },

        _labelForMetadataProperty: function (sProperty) {
            return String(sProperty || "")
                .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
                .replace(/SAP__/g, "SAP ")
                .trim();
        },

        _friendlyEntityName: function (sEntitySet) {
            return {
                PurchaseOrder: "Header",
                PurchaseOrderItem: "Item",
                PurchaseOrderScheduleLine: "Schedule Line",
                PurchaseOrderAccountAssignment: "Account Assignment",
                PurchaseOrderNote: "Header Text",
                PurchaseOrderItemNote: "Item Text"
            }[sEntitySet] || "Purchase Order";
        },

        _friendlyErrorMessage: function (sMessage) {
            var sText = String(sMessage || "");
            var sLower = sText.toLowerCase();

            if (!sText) {
                return "We could not save this change. Please review the values and try again.";
            }

            if (/purchaseorderquantityunit/.test(sLower)) {
                return "Please choose the quantity unit together with the quantity.";
            }

            if (/openpurchaseorderquantity/.test(sLower)) {
                return "Please review the open quantity and unit, then try again.";
            }

            if (/schedulelineorderquantity/.test(sLower)) {
                return "Please review the delivery quantity and unit, then try again.";
            }

            if (/xml stream|cx_sxml_parse_error|malformed syntax|bad request/.test(sLower)) {
                return "This change could not be understood by the backend. Please review the values and try again.";
            }

            if (/unauthorized|forbidden|csrf|authorization|authenticate/.test(sLower)) {
                return "You do not currently have access to save this change.";
            }

            if (/timeout|gateway|destination|refused|connect/.test(sLower)) {
                return "The system is temporarily unavailable. Please try again in a moment.";
            }

            return sText
                .replace(/PurchaseOrderQuantityUnit/g, "Quantity Unit")
                .replace(/OpenPurchaseOrderQuantity/g, "Open Quantity")
                .replace(/ScheduleLineOrderQuantity/g, "Schedule Line Quantity")
                .replace(/PurchaseOrderScheduleLine/g, "Schedule Line")
                .replace(/PurchaseOrderItem/g, "Item")
                .replace(/PurchaseOrderAccountAssignment/g, "Account Assignment")
                .replace(/PurchaseOrderItemNote/g, "Item Text")
                .replace(/PurchaseOrderNote/g, "Header Text");
        },

        _formatFieldValueForUser: function (vValue, sType) {
            if (vValue === undefined || vValue === null || vValue === "") {
                return "Blank";
            }

            if (sType === "boolean") {
                return vValue ? "Yes" : "No";
            }

            return String(vValue);
        },

        _buildRecordSubtitle: function (oConfig, oKeys) {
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
        },

        _friendlyResultTarget: function (sEntitySet, sRecordLabel) {
            var aParts = String(sRecordLabel || "").split(/\s*,\s*/).filter(Boolean);
            var oKeys = aParts.reduce(function (oMap, sPart) {
                var aPair = sPart.split("=");

                if (aPair.length === 2) {
                    oMap[aPair[0]] = aPair[1];
                }

                return oMap;
            }, {});

            return this._buildRecordSubtitle({
                entitySet: sEntitySet
            }, oKeys);
        },

        _decorateUpdateResults: function (aResults) {
            return (aResults || []).map(function (oResult) {
                return Object.assign({}, oResult, {
                    areaLabel: this._friendlyEntityName(oResult.entitySet),
                    targetLabel: this._friendlyResultTarget(oResult.entitySet, oResult.recordLabel),
                    message: oResult.success ? "Saved successfully." : this._friendlyErrorMessage(oResult.message)
                });
            }.bind(this));
        },

        _editorTypeForEdmType: function (sType) {
            if (sType === "Edm.Date" || sType === "Edm.DateTimeOffset") {
                return "date";
            }

            if (sType === "Edm.Boolean") {
                return "boolean";
            }

            return "text";
        },

        _mapMetadataPropertiesToFieldCatalog: function (aProperties, oConfig) {
            var oExclusions = this._metadataFieldExclusions(oConfig);
            var aFields = (aProperties || []).filter(function (oProperty) {
                return !oExclusions[oProperty.name];
            }).map(function (oProperty) {
                var bSelectable = this._isSelectableMetadataField(oConfig, oProperty);

                return {
                    property: oProperty.name,
                    label: this._labelForMetadataProperty(oProperty.name),
                    type: bSelectable ? "select" : this._editorTypeForEdmType(oProperty.type),
                    edmType: oProperty.type,
                    maxLength: oProperty.maxLength || "",
                    nullable: oProperty.nullable !== "false"
                };
            }.bind(this));

            aFields.sort(function (oLeft, oRight) {
                return oLeft.label.localeCompare(oRight.label);
            });

            return aFields;
        },

        _loadFieldCatalogFromLocalMetadataFile: function () {
            var sMetadataUrl = sap.ui.require.toUrl("com/universap/po/purchaseorderpfe/localService/mainService/metadata.xml");
            var oConfigMap = this._entityConfigMap();

            return jQuery.ajax({
                url: sMetadataUrl,
                method: "GET",
                dataType: "xml",
                cache: true
            }).then(function (oXmlDocument) {
                var oCatalogByType = {};

                this._entityEditConfigs().forEach(function (oConfig) {
                    var oEntityTypeNode = oXmlDocument.querySelector('EntityType[Name="' + oConfig.entityType + '"]');
                    var aProperties;

                    if (!oEntityTypeNode) {
                        oCatalogByType[oConfig.entityType] = [];
                        return;
                    }

                    aProperties = Array.prototype.map.call(
                        Array.prototype.filter.call(oEntityTypeNode.childNodes, function (oNode) {
                            return oNode.nodeType === 1 && oNode.nodeName === "Property";
                        }),
                        function (oPropertyNode) {
                            return {
                                name: oPropertyNode.getAttribute("Name"),
                                type: oPropertyNode.getAttribute("Type"),
                                maxLength: oPropertyNode.getAttribute("MaxLength") || "",
                                nullable: oPropertyNode.getAttribute("Nullable")
                            };
                        }
                    );

                    oCatalogByType[oConfig.entityType] = this._mapMetadataPropertiesToFieldCatalog(aProperties, oConfigMap[oConfig.entityType]);
                }.bind(this));

                return oCatalogByType;
            }.bind(this));
        },

        _ensureBulkEditMetadata: function () {
            if (this._uiModel().getProperty("/bulkEdit/metadataLoaded")) {
                return Promise.resolve(this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {});
            }

            return this._loadFieldCatalogFromLocalMetadataFile()
                .then(function (oCatalogByType) {
                    var bHasFields = Object.keys(oCatalogByType).some(function (sType) {
                        return (oCatalogByType[sType] || []).length > 0;
                    });

                    if (!bHasFields) {
                        throw new Error("No fields are available for editing.");
                    }

                    this._uiModel().setProperty("/bulkEdit/fieldCatalogByType", oCatalogByType);
                    this._uiModel().setProperty("/bulkEdit/metadataLoaded", true);
                    return oCatalogByType;
                }.bind(this));
        },

        _recordIdForEntity: function (sEntitySet, oKeys) {
            return sEntitySet + "::" + Object.keys(oKeys || {}).map(function (sKey) {
                return sKey + "=" + oKeys[sKey];
            }).join("|");
        },

        _summaryTextForRecord: function (oRecord, oConfig) {
            return (oConfig.summaryFields || []).map(function (sField) {
                return oRecord[sField];
            }).filter(Boolean).join(" · ");
        },

        _buildRecordEditor: function (oRecord, oConfig) {
            var oCatalogByType = this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {};
            var aFields = oCatalogByType[oConfig.entityType] || [];
            var oKeys = (oConfig.keyFields || []).reduce(function (oMap, sKey) {
                oMap[sKey] = oRecord[sKey];
                return oMap;
            }, {});
            var sRecordId = this._recordIdForEntity(oConfig.entitySet, oKeys);

            return {
                recordId: sRecordId,
                entitySet: oConfig.entitySet,
                purchaseOrder: oRecord.PurchaseOrder,
                title: this._summaryTextForRecord(oRecord, oConfig) || sRecordId,
                subtitle: this._buildRecordSubtitle(oConfig, oKeys),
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
                        currentValueText: this._formatFieldValueForUser(vOriginalValue, oField.type),
                        options: oField.type === "select" ? this._fieldOptionsFor(oConfig.entitySet, oField.property, vOriginalValue) : []
                    };
                }.bind(this))
            };
        },

        _buildEditorSectionsFromPurchaseOrder: function (oPurchaseOrder) {
            var oConfigMap = this._entityConfigMap();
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
                    title: oConfigMap.header.title,
                    count: 1,
                    records: [this._buildRecordEditor(oPurchaseOrder, oConfigMap.header)]
                },
                {
                    key: "items",
                    title: oConfigMap.items.title,
                    count: aItems.length,
                    records: aItems.map(function (oRecord) {
                        return this._buildRecordEditor(oRecord, oConfigMap.items);
                    }.bind(this))
                },
                {
                    key: "scheduleLines",
                    title: oConfigMap.scheduleLines.title,
                    count: aScheduleLines.length,
                    records: aScheduleLines.map(function (oRecord) {
                        return this._buildRecordEditor(oRecord, oConfigMap.scheduleLines);
                    }.bind(this))
                },
                {
                    key: "accountAssignments",
                    title: oConfigMap.accountAssignments.title,
                    count: aAccountAssignments.length,
                    records: aAccountAssignments.map(function (oRecord) {
                        return this._buildRecordEditor(oRecord, oConfigMap.accountAssignments);
                    }.bind(this))
                },
                {
                    key: "poNotes",
                    title: oConfigMap.poNotes.title,
                    count: (oPurchaseOrder._PurchaseOrderNote || []).length,
                    records: (oPurchaseOrder._PurchaseOrderNote || []).map(function (oRecord) {
                        return this._buildRecordEditor(oRecord, oConfigMap.poNotes);
                    }.bind(this))
                },
                {
                    key: "itemNotes",
                    title: oConfigMap.itemNotes.title,
                    count: aItemNotes.length,
                    records: aItemNotes.map(function (oRecord) {
                        return this._buildRecordEditor(oRecord, oConfigMap.itemNotes);
                    }.bind(this))
                }
            ].filter(function (oSection) {
                return oSection.count > 0;
            });
        },

        _fieldMatchesSearch: function (oField, sQuery) {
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
        },

        _applySelectedSectionToRow: function (oEditorRow, sSelectedSectionKey, sFieldSearchQuery) {
            var sResolvedKey;
            var sResolvedSearchQuery;
            var aSections;

            sResolvedSearchQuery = sFieldSearchQuery !== undefined ? sFieldSearchQuery : (oEditorRow.fieldSearchQuery || "");
            sResolvedKey = sSelectedSectionKey || oEditorRow.selectedSectionKey || ((oEditorRow.sections || [])[0] && oEditorRow.sections[0].key) || "";

            aSections = (oEditorRow.sections || []).map(function (oSection) {
                var iFilteredRecordCount = 0;

                return Object.assign({}, oSection, {
                    visible: oSection.key === sResolvedKey,
                    records: (oSection.records || []).map(function (oRecord) {
                        var aFields = (oRecord.fields || []).map(function (oField) {
                            return Object.assign({}, oField, {
                                visible: this._fieldMatchesSearch(oField, sResolvedSearchQuery)
                            });
                        }.bind(this));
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
                    }.bind(this)),
                    filteredRecordCount: iFilteredRecordCount
                });
            }.bind(this));

            return Object.assign({}, oEditorRow, {
                fieldSearchQuery: sResolvedSearchQuery,
                selectedSectionKey: sResolvedKey,
                sections: aSections
            });
        },

        _buildFullEditorRows: function (aPurchaseOrders) {
            return (aPurchaseOrders || []).map(function (oRow) {
                return this._applySelectedSectionToRow({
                    PurchaseOrder: oRow.PurchaseOrder,
                    Supplier: oRow.Supplier,
                    CompanyCode: oRow.CompanyCode,
                    PurchaseOrderType: oRow.PurchaseOrderType,
                    PurchasingOrganization: oRow.PurchasingOrganization,
                    PurchasingGroup: oRow.PurchasingGroup,
                    CreatedByUser: oRow.CreatedByUser,
                    LastChangeDateTime: oRow.LastChangeDateTime,
                    sections: this._buildEditorSectionsFromPurchaseOrder(oRow)
                });
            }.bind(this));
        },

        _editorFieldValueLookup: function () {
            var aEditorRows = this._uiModel().getProperty("/bulkEdit/editorRows") || [];
            var oLookup = {};

            aEditorRows.forEach(function (oEditorRow) {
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
        },

        _augmentDependentChanges: function (aUpdates) {
            var oValueLookup = this._editorFieldValueLookup();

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

                return Object.assign({}, oUpdate, {
                    changes: oChanges
                });
            });
        },

        _selectedMap: function () {
            return this._uiModel().getProperty("/bulkEdit/selectedMap") || {};
        },

        _selectedRows: function () {
            return this._uiModel().getProperty("/bulkEdit/selectedRows") || [];
        },

        _setBulkSelectionState: function (oSelectedMap, aSelectedRows) {
            this._uiModel().setProperty("/bulkEdit/selectedMap", oSelectedMap);
            this._uiModel().setProperty("/bulkEdit/selectedRows", aSelectedRows);
            this._uiModel().setProperty("/bulkEdit/selectedCount", Object.keys(oSelectedMap).length);
        },

        _setSelectedMapFromTable: function () {
            var oSelectedMap = Object.assign({}, this._selectedMap());
            var aVisibleRows = this._table().getItems().map(function (oItem) {
                var oContext = oItem.getBindingContext();

                return oContext && oContext.getObject();
            }).filter(Boolean);

            aVisibleRows.forEach(function (oRow) {
                if (!oRow.PurchaseOrder) {
                    return;
                }

                delete oSelectedMap[oRow.PurchaseOrder];
            });

            this._table().getSelectedContexts().forEach(function (oContext) {
                var oRow = oContext.getObject();

                if (oRow && oRow.PurchaseOrder) {
                    oSelectedMap[oRow.PurchaseOrder] = true;
                }
            });

            return oSelectedMap;
        },

        _setSelectedRowsFromTable: function (oSelectedMap) {
            var oRowsByPurchaseOrder = this._selectedRows().reduce(function (oMap, oRow) {
                if (oRow && oRow.PurchaseOrder && oSelectedMap[oRow.PurchaseOrder]) {
                    oMap[oRow.PurchaseOrder] = oRow;
                }

                return oMap;
            }, {});

            this._table().getItems().forEach(function (oItem) {
                var oContext = oItem.getBindingContext();
                var oRow = oContext && oContext.getObject();

                if (!oRow || !oRow.PurchaseOrder) {
                    return;
                }

                if (oSelectedMap[oRow.PurchaseOrder]) {
                    oRowsByPurchaseOrder[oRow.PurchaseOrder] = Object.assign({}, oRow);
                } else {
                    delete oRowsByPurchaseOrder[oRow.PurchaseOrder];
                }
            });

            return Object.keys(oRowsByPurchaseOrder).map(function (sPurchaseOrder) {
                return oRowsByPurchaseOrder[sPurchaseOrder];
            });
        },

        _syncBulkSelectionFromTable: function () {
            var oSelectedMap = this._setSelectedMapFromTable();
            var aSelectedRows = this._setSelectedRowsFromTable(oSelectedMap);

            this._setBulkSelectionState(oSelectedMap, aSelectedRows);
        },

        _syncTableSelectionFromModel: function () {
            var oSelectedMap = this._selectedMap();

            this._table().getItems().forEach(function (oItem) {
                var oContext = oItem.getBindingContext();
                var oRow = oContext && oContext.getObject();
                var bShouldBeSelected = !!(oRow && oRow.PurchaseOrder && oSelectedMap[oRow.PurchaseOrder]);

                this._table().setSelectedItem(oItem, bShouldBeSelected);
            }.bind(this));
        },

        _resetInlineEditState: function () {
            this._uiModel().setProperty("/bulkEdit/editingActive", false);
            this._uiModel().setProperty("/bulkEdit/dialogOpen", false);
            this._uiModel().setProperty("/bulkEdit/selectedMap", {});
            this._uiModel().setProperty("/bulkEdit/selectedRows", []);
            this._uiModel().setProperty("/bulkEdit/editorBusy", false);
            this._uiModel().setProperty("/bulkEdit/editorRows", []);
            this._uiModel().setProperty("/bulkEdit/rowDrafts", {});
            this._uiModel().setProperty("/bulkEdit/draftCount", 0);
        },

        rowHighlightForInlineEdit: function (sPurchaseOrder, oSelectedMap, bBulkEnabled, bEditingActive) {
            if (bBulkEnabled && bEditingActive && oSelectedMap && oSelectedMap[sPurchaseOrder]) {
                return "Information";
            }

            if (bBulkEnabled && oSelectedMap && oSelectedMap[sPurchaseOrder]) {
                return "Success";
            }

            return "None";
        },

        _normalizeComparableDraftValue: function (vValue) {
            if (typeof vValue === "boolean") {
                return vValue;
            }

            return String(vValue === undefined || vValue === null ? "" : vValue);
        },

        _normalizeDraftValueByType: function (vValue, sEdmType) {
            var sValue;

            if (vValue === undefined || vValue === null) {
                return "";
            }

            if (sEdmType === "Edm.Boolean") {
                return !!vValue;
            }

            sValue = String(vValue).trim();

            if (!sValue) {
                return "";
            }

            if ([
                "Edm.Byte",
                "Edm.SByte",
                "Edm.Int16",
                "Edm.Int32",
                "Edm.Int64",
                "Edm.Decimal",
                "Edm.Double",
                "Edm.Single"
            ].indexOf(sEdmType) > -1) {
                return Number(sValue);
            }

            return sValue;
        },

        coerceBooleanFieldValue: function (vValue, sType) {
            if (sType !== "boolean") {
                return false;
            }

            if (typeof vValue === "boolean") {
                return vValue;
            }

            return String(vValue).toLowerCase() === "true";
        },

        draftChangeCountForRow: function (sPurchaseOrder, oRowDrafts) {
            return Object.keys(oRowDrafts || {}).reduce(function (iTotal, sRecordId) {
                var oDraft = oRowDrafts[sRecordId];

                if (!oDraft || oDraft.__purchaseOrder !== sPurchaseOrder) {
                    return iTotal;
                }

                return iTotal + this.draftChangeCountForRecord(sRecordId, oRowDrafts);
            }.bind(this), 0);
        },

        draftStatusTextForRow: function (sPurchaseOrder, oRowDrafts) {
            var iCount = this.draftChangeCountForRow(sPurchaseOrder, oRowDrafts);

            return iCount ? iCount + " pending change" + (iCount > 1 ? "s" : "") : "No pending changes";
        },

        draftStatusStateForRow: function (sPurchaseOrder, oRowDrafts) {
            return this.draftChangeCountForRow(sPurchaseOrder, oRowDrafts) ? "Warning" : "Success";
        },

        draftChangeCountForRecord: function (sRecordId, oRowDrafts) {
            var oDraft = oRowDrafts && oRowDrafts[sRecordId];

            if (!oDraft) {
                return 0;
            }

            return Object.keys(oDraft).filter(function (sKey) {
                return sKey.indexOf("__") !== 0;
            }).length;
        },

        draftStatusTextForRecord: function (sRecordId, oRowDrafts) {
            var iCount = this.draftChangeCountForRecord(sRecordId, oRowDrafts);

            return iCount ? iCount + " edited field" + (iCount > 1 ? "s" : "") : "No edits yet";
        },

        draftStatusStateForRecord: function (sRecordId, oRowDrafts) {
            return this.draftChangeCountForRecord(sRecordId, oRowDrafts) ? "Warning" : "Information";
        },

        totalDraftChangeCount: function (oRowDrafts) {
            return Object.keys(oRowDrafts || {}).reduce(function (iTotal, sRecordId) {
                return iTotal + this.draftChangeCountForRecord(sRecordId, oRowDrafts);
            }.bind(this), 0);
        },

        fieldChangedInDraft: function (sRecordId, sField, oRowDrafts) {
            return !!(oRowDrafts && oRowDrafts[sRecordId] && Object.prototype.hasOwnProperty.call(oRowDrafts[sRecordId], sField));
        },

        fieldValueStateForDraft: function (sRecordId, sField, oRowDrafts) {
            return this.fieldChangedInDraft(sRecordId, sField, oRowDrafts) ? "Warning" : "None";
        },

        fieldValueStateTextForDraft: function (sRecordId, sField, oRowDrafts) {
            return this.fieldChangedInDraft(sRecordId, sField, oRowDrafts) ? "Edited but not saved yet." : "";
        },

        fieldRowHighlightForDraft: function (sRecordId, sField, oRowDrafts) {
            return this.fieldChangedInDraft(sRecordId, sField, oRowDrafts) ? "Warning" : "None";
        },

        _syncDraftSummary: function () {
            this._uiModel().setProperty(
                "/bulkEdit/draftCount",
                this.totalDraftChangeCount(this._uiModel().getProperty("/bulkEdit/rowDrafts") || {})
            );
        },

        _setRowDraftValue: function (sRecordId, sEntitySet, oKeys, sPurchaseOrder, sField, sEdmType, vValue, vOriginalValue) {
            var oDrafts = Object.assign({}, this._uiModel().getProperty("/bulkEdit/rowDrafts") || {});
            var oRowDraft = Object.assign({}, oDrafts[sRecordId] || {});
            var vNewValue = this._normalizeDraftValueByType(vValue, sEdmType);
            var vNormalizedOriginal = this._normalizeDraftValueByType(vOriginalValue, sEdmType);
            var vComparableNew = this._normalizeComparableDraftValue(vNewValue);
            var vComparableOriginal = this._normalizeComparableDraftValue(vNormalizedOriginal);

            if (vComparableNew === vComparableOriginal) {
                delete oRowDraft[sField];
            } else {
                oRowDraft.__entitySet = sEntitySet;
                oRowDraft.__keys = oKeys;
                oRowDraft.__purchaseOrder = sPurchaseOrder;
                oRowDraft[sField] = vNewValue;
            }

            if (Object.keys(oRowDraft).filter(function (sKey) {
                return sKey.indexOf("__") !== 0;
            }).length) {
                oDrafts[sRecordId] = oRowDraft;
            } else {
                delete oDrafts[sRecordId];
            }

            this._uiModel().setProperty("/bulkEdit/rowDrafts", oDrafts);
            this._syncDraftSummary();
        },

        _onRouteMatched: function () {
            this._applyListState();
            this.onRefresh();
        },

        _buildFilters: function () {
            var oFilters = this._uiModel().getProperty("/filters");
            var aFilters = [];
            var aSearchFields;

            if (oFilters.companyCode) {
                aFilters.push(new Filter("CompanyCode", FilterOperator.EQ, oFilters.companyCode.trim()));
            }

            if (oFilters.supplier) {
                aFilters.push(new Filter("Supplier", FilterOperator.Contains, oFilters.supplier.trim()));
            }

            if (oFilters.orderType) {
                aFilters.push(new Filter("PurchaseOrderType", FilterOperator.EQ, oFilters.orderType));
            }

            if (oFilters.search) {
                aSearchFields = [
                    "PurchaseOrder",
                    "PurchaseOrderType",
                    "CompanyCode",
                    "PurchasingOrganization",
                    "PurchasingGroup",
                    "Supplier",
                    "CreatedByUser",
                    "DocumentCurrency"
                ];

                aFilters.push(new Filter({
                    filters: aSearchFields.map(function (sField) {
                        return new Filter(sField, FilterOperator.Contains, oFilters.search.trim());
                    }),
                    and: false
                }));
            }

            return aFilters;
        },

        _buildSorters: function () {
            var sSortKey = this._uiModel().getProperty("/sortKey");

            if (sSortKey === "createdDesc") {
                return [
                    new Sorter("CreationDate", true),
                    new Sorter("PurchaseOrder", true)
                ];
            }

            if (sSortKey === "poAsc") {
                return [new Sorter("PurchaseOrder", false)];
            }

            if (sSortKey === "poDesc") {
                return [new Sorter("PurchaseOrder", true)];
            }

            return [
                new Sorter("LastChangeDateTime", true),
                new Sorter("PurchaseOrder", true)
            ];
        },

        _applyListState: function () {
            var oBinding = this._tableBinding();

            if (!oBinding) {
                return;
            }

            oBinding.filter(this._buildFilters());
            oBinding.sort(this._buildSorters());
            this._updateVisibleCount();
        },

        _setBulkEditMessage: function (sType, sText, bVisible) {
            this._uiModel().setProperty("/bulkEdit/resultMessageType", sType);
            this._uiModel().setProperty("/bulkEdit/resultMessageText", sText);
            this._uiModel().setProperty("/bulkEdit/resultMessageVisible", bVisible);
        },

        _clearBulkEditSelection: function () {
            var oTable = this._table();

            if (oTable) {
                oTable.removeSelections(true);
            }

            this._uiModel().setProperty("/bulkEdit/selectedCount", 0);
            this._uiModel().setProperty("/bulkEdit/selectedMap", {});
            this._uiModel().setProperty("/bulkEdit/selectedRows", []);
        },

        onSearch: function (oEvent) {
            this._uiModel().setProperty("/filters/search", oEvent.getParameter("newValue") || "");
            this._applyListState();
        },

        onFilterChange: function () {
            this._applyListState();
        },

        onSortChange: function () {
            this._applyListState();
        },

        onClearFilters: function () {
            this._uiModel().setProperty("/filters", {
                search: "",
                companyCode: "",
                supplier: "",
                orderType: ""
            });
            this._uiModel().setProperty("/sortKey", "changedDesc");
            this._applyListState();
        },

        onOpenPurchaseOrder: function (oEvent) {
            this._navigateToPurchaseOrder(oEvent.getSource().getBindingContext().getObject().PurchaseOrder);
        },

        _navigateToPurchaseOrder: function (sPurchaseOrder) {
            if (!sPurchaseOrder) {
                return;
            }

            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: sPurchaseOrder
            });
        },

        onViewPurchaseOrderDetails: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("purchaseOrders") || oEvent.getSource().getBindingContext();
            var oRow = oContext && oContext.getObject();

            if (!oRow || !oRow.PurchaseOrder) {
                return;
            }

            this._navigateToPurchaseOrder(oRow.PurchaseOrder);
        },

        onRefresh: function () {
            var oBinding = this._tableBinding();

            if (oBinding) {
                oBinding.refresh();
                this._applyListState();
            }
        },

        onTableUpdateFinished: function () {
            if (this._uiModel().getProperty("/bulkEdit/enabled")) {
                this._syncTableSelectionFromModel();
            }

            this._updateVisibleCount();
        },

        onToggleBulkEdit: function () {
            var bEnabled = !this._uiModel().getProperty("/bulkEdit/enabled");
            var that = this;

            this._uiModel().setProperty("/bulkEdit/enabled", bEnabled);
            this._uiModel().setProperty("/bulkEdit/tableMode", bEnabled ? "MultiSelect" : "None");
            this._uiModel().setProperty("/bulkEdit/results", []);
            this._setBulkEditMessage("Information", "", false);

            if (!bEnabled) {
                this._clearBulkEditSelection();
                this._resetInlineEditState();
                return;
            }

            this._resetInlineEditState();
            this._updateVisibleCount();
            this._ensureBulkEditMetadata()
                .then(function () {
                    return that._ensureBulkEditSelectOptions();
                })
                .finally(function () {
                    MessageToast.show("Select purchase orders, then open the update screen.");
                    that._updateVisibleCount();
                });
        },

        onPurchaseOrderSelectionChange: function () {
            this._syncBulkSelectionFromTable();
            this._uiModel().setProperty("/bulkEdit/editingActive", false);
            this._setBulkEditMessage(
                "Information",
                this._uiModel().getProperty("/bulkEdit/selectedCount") > 0 ?
                    "The selected purchase orders are ready. Open the update screen when you are ready." :
                    "",
                this._uiModel().getProperty("/bulkEdit/selectedCount") > 0
            );
        },

        onSelectVisiblePurchaseOrders: function () {
            var oTable = this._table();

            oTable.getItems().forEach(function (oItem) {
                oTable.setSelectedItem(oItem, true);
            });
            this._syncBulkSelectionFromTable();
            this._uiModel().setProperty("/bulkEdit/editingActive", false);
            this._setBulkEditMessage("Information", "The filtered purchase orders are ready. Open the update screen when you are ready.", true);
        },

        onClearBulkSelection: function () {
            this.onCloseBulkEditDialog();
            this._clearBulkEditSelection();
            this._uiModel().setProperty("/bulkEdit/editingActive", false);
            this._uiModel().setProperty("/bulkEdit/editorRows", []);
            this._uiModel().setProperty("/bulkEdit/rowDrafts", {});
            this._uiModel().setProperty("/bulkEdit/draftCount", 0);
            this._setBulkEditMessage("Information", "", false);
        },

        onOpenBulkEditDialog: function () {
            var that = this;
            var aSelectedRows = this._uiModel().getProperty("/bulkEdit/selectedRows") || [];
            var sPurchaseOrder;

            if (!this._uiModel().getProperty("/bulkEdit/selectedCount")) {
                this._setBulkEditMessage("Warning", "Select at least one purchase order before opening the editor.", true);
                return;
            }

            this._ensureBulkEditMetadata()
                .then(function () {
                    return that._ensureBulkEditSelectOptions();
                })
                .then(function () {
                    that._uiModel().setProperty("/bulkEdit/editorBusy", true);

                    if (aSelectedRows.length > 1) {
                        return Promise.all(aSelectedRows.map(function (oRow) {
                            return PurchaseOrderUpdateService.loadPurchaseOrderForBulkEdit(
                                that.getOwnerComponent(),
                                oRow.PurchaseOrder
                            );
                        })).then(function (aPurchaseOrders) {
                            that._uiModel().setProperty("/bulkEdit/editorRows", that._buildFullEditorRows(aPurchaseOrders));
                            that._uiModel().setProperty("/bulkEdit/editingActive", true);
                            that._uiModel().setProperty("/bulkEdit/dialogOpen", true);
                            that.byId("bulkEditDialog").open();
                            return null;
                        });
                    }

                    sPurchaseOrder = aSelectedRows[0] && aSelectedRows[0].PurchaseOrder;
                    return PurchaseOrderUpdateService.loadPurchaseOrderForBulkEdit(that.getOwnerComponent(), sPurchaseOrder);
                })
                .then(function (oPurchaseOrder) {
                    if (!oPurchaseOrder) {
                        return;
                    }

                    that._uiModel().setProperty("/bulkEdit/editorRows", [that._applySelectedSectionToRow({
                        PurchaseOrder: oPurchaseOrder.PurchaseOrder,
                        Supplier: oPurchaseOrder.Supplier,
                        CompanyCode: oPurchaseOrder.CompanyCode,
                        PurchaseOrderType: oPurchaseOrder.PurchaseOrderType,
                        PurchasingOrganization: oPurchaseOrder.PurchasingOrganization,
                        PurchasingGroup: oPurchaseOrder.PurchasingGroup,
                        CreatedByUser: oPurchaseOrder.CreatedByUser,
                        LastChangeDateTime: oPurchaseOrder.LastChangeDateTime,
                        sections: that._buildEditorSectionsFromPurchaseOrder(oPurchaseOrder)
                    })]);
                    that._uiModel().setProperty("/bulkEdit/editingActive", true);
                    that._uiModel().setProperty("/bulkEdit/dialogOpen", true);
                    that.byId("bulkEditDialog").open();
                })
                .catch(function (oError) {
                    that._setBulkEditMessage("Error", "We could not open the editor right now. Please try again.", true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/bulkEdit/editorBusy", false);
                });
        },

        onCloseBulkEditDialog: function () {
            var iDraftCount = this._uiModel().getProperty("/bulkEdit/draftCount") || 0;
            var oDialog = this.byId("bulkEditDialog");

            if (iDraftCount && !this._uiModel().getProperty("/bulkEdit/saving")) {
                MessageBox.confirm(
                    "You have " + iDraftCount + " unsaved change" + (iDraftCount > 1 ? "s" : "") + ". Close the editor and discard them?",
                    {
                        actions: [MessageBox.Action.CANCEL, MessageBox.Action.CLOSE],
                        emphasizedAction: MessageBox.Action.CANCEL,
                        onClose: function (sAction) {
                            if (sAction === MessageBox.Action.CLOSE) {
                                this._closeBulkEditDialogImmediately(oDialog);
                            }
                        }.bind(this)
                    }
                );
                return;
            }

            this._closeBulkEditDialogImmediately(oDialog);
        },

        _closeBulkEditDialogImmediately: function (oDialog) {
            this._uiModel().setProperty("/bulkEdit/dialogOpen", false);
            this._uiModel().setProperty("/bulkEdit/editingActive", false);

            if (oDialog && oDialog.isOpen()) {
                oDialog.close();
            }
        },

        onEditorSectionChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("purchaseOrders");
            var sSelectedKey = oEvent.getParameter("key") ||
                (oEvent.getParameter("selectedItem") ? oEvent.getParameter("selectedItem").getKey() : oSource.getSelectedKey());
            var oRow = oContext && oContext.getObject();

            if (!oContext || !oRow) {
                return;
            }

            this._uiModel().setProperty(
                oContext.getPath(),
                this._applySelectedSectionToRow(oRow, sSelectedKey)
            );
        },

        onEditorFieldSearch: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("purchaseOrders");
            var oRow = oContext && oContext.getObject();
            var sQuery = oEvent.getParameter("newValue");

            if (sQuery === undefined) {
                sQuery = oSource.getValue();
            }

            if (!oContext || !oRow) {
                return;
            }

            this._uiModel().setProperty(
                oContext.getPath(),
                this._applySelectedSectionToRow(oRow, oRow.selectedSectionKey, sQuery)
            );
        },

        onInlineTextChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("purchaseOrders");
            var oField = oContext && oContext.getObject();

            if (!oField || !oField.property) {
                return;
            }

            this._uiModel().setProperty(oContext.getPath() + "/value", oSource.getValue());
            this._setRowDraftValue(
                oField.recordId,
                oField.entitySet,
                oField.keys,
                oField.purchaseOrder,
                oField.property,
                oField.edmType,
                oSource.getValue(),
                oField.originalValue
            );
        },

        onInlineSelectChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("purchaseOrders");
            var oField = oContext && oContext.getObject();
            var sValue;

            if (!oField || !oField.property) {
                return;
            }

            sValue = oEvent.getParameter("selectedItem") ? oEvent.getParameter("selectedItem").getKey() : oSource.getSelectedKey();
            this._uiModel().setProperty(oContext.getPath() + "/value", sValue);
            this._setRowDraftValue(
                oField.recordId,
                oField.entitySet,
                oField.keys,
                oField.purchaseOrder,
                oField.property,
                oField.edmType,
                sValue,
                oField.originalValue
            );
        },

        onInlineDateChange: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("purchaseOrders");
            var oField = oContext && oContext.getObject();

            if (!oField || !oField.property) {
                return;
            }

            this._uiModel().setProperty(oContext.getPath() + "/value", oSource.getValue());
            this._setRowDraftValue(
                oField.recordId,
                oField.entitySet,
                oField.keys,
                oField.purchaseOrder,
                oField.property,
                oField.edmType,
                oSource.getValue(),
                oField.originalValue
            );
        },

        onInlineBooleanSelect: function (oEvent) {
            var oSource = oEvent.getSource();
            var oContext = oSource.getBindingContext("purchaseOrders");
            var oField = oContext && oContext.getObject();
            var bSelected;

            if (!oField || !oField.property) {
                return;
            }

            bSelected = !!oEvent.getParameter("selected");
            this._uiModel().setProperty(oContext.getPath() + "/value", bSelected);
            this._setRowDraftValue(
                oField.recordId,
                oField.entitySet,
                oField.keys,
                oField.purchaseOrder,
                oField.property,
                oField.edmType,
                bSelected,
                oField.originalValue
            );
        },

        onApplyBulkEdit: function () {
            var oDrafts = this._uiModel().getProperty("/bulkEdit/rowDrafts") || {};
            var aUpdates = Object.keys(oDrafts).map(function (sRecordId) {
                var oDraft = oDrafts[sRecordId];
                var oChanges = Object.keys(oDraft).reduce(function (oMap, sKey) {
                    if (sKey.indexOf("__") === 0) {
                        return oMap;
                    }

                    oMap[sKey] = oDraft[sKey];
                    return oMap;
                }, {});

                return {
                    purchaseOrder: oDraft.__purchaseOrder,
                    entitySet: oDraft.__entitySet,
                    keys: oDraft.__keys,
                    changes: oChanges
                };
            }).filter(function (oUpdate) {
                return Object.keys(oUpdate.changes).length > 0 && oUpdate.purchaseOrder;
            });
            var that = this;

            aUpdates = this._augmentDependentChanges(aUpdates);

            if (!this._uiModel().getProperty("/bulkEdit/selectedCount")) {
                this._setBulkEditMessage("Warning", "Select one purchase order to modify.", true);
                return;
            }

            if (!aUpdates.length) {
                this._setBulkEditMessage("Warning", "Edit at least one field in the modal before applying changes.", true);
                return;
            }

            this._uiModel().setProperty("/bulkEdit/saving", true);
            this._uiModel().setProperty("/bulkEdit/results", []);
            this._setBulkEditMessage(
                "Information",
                "Saving " + aUpdates.length + " change" + (aUpdates.length > 1 ? "s" : "") + ".",
                true
            );

            PurchaseOrderUpdateService.updateRecords(this.getOwnerComponent(), aUpdates)
                .then(function (oResult) {
                    that._uiModel().setProperty("/bulkEdit/results", that._decorateUpdateResults(oResult.results));

                    if (oResult.errorCount) {
                        that._setBulkEditMessage(
                            "Warning",
                            oResult.successCount + " change" + (oResult.successCount === 1 ? "" : "s") + " saved and " + oResult.errorCount + " need" + (oResult.errorCount === 1 ? "s" : "") + " your attention.",
                            true
                        );
                    } else {
                        that._setBulkEditMessage(
                            "Success",
                            "All changes were saved successfully.",
                            true
                        );
                    }

                    that.onCloseBulkEditDialog();
                    that._uiModel().setProperty("/bulkEdit/editingActive", false);
                    that._uiModel().setProperty("/bulkEdit/rowDrafts", {});
                    that._uiModel().setProperty("/bulkEdit/draftCount", 0);
                    that.onRefresh();
                })
                .catch(function (oError) {
                    that._setBulkEditMessage("Error", that._friendlyErrorMessage(oError.message) || "We could not save the changes right now.", true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/bulkEdit/saving", false);
                });
        },

        onToggleTheme: function () {
            this.getOwnerComponent().toggleThemeMode();
        },

        onNavBack: function () {
            var oHistory = History.getInstance();
            var sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.back();
                return;
            }

            this.getOwnerComponent().getRouter().navTo("upload", {}, true);
        }
    });
});
