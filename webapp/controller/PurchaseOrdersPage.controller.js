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
    "com/universap/po/purchaseorderpfe/util/PurchaseOrderBulkEditHelper",
    "com/universap/po/purchaseorderpfe/util/PurchaseOrderBulkEditFieldCatalog",
    "com/universap/po/purchaseorderpfe/util/UploadService"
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
    PurchaseOrderBulkEditHelper,
    PurchaseOrderBulkEditFieldCatalog,
    UploadService
) {
    "use strict";

    // Purchase-order workbench controller. It owns the always-visible table
    // filter bar, purchase-order navigation, and the full bulk-edit workflow.
    // Heavy metadata and record-shaping logic stays in the helper modules so
    // this file can focus on UI state transitions.
    return Controller.extend("com.universap.po.purchaseorderpfe.controller.PurchaseOrdersPage", {

        onInit: function () {
            // Local page model:
            // filters: adaptive table filters built from PurchaseOrder_Type fields
            // bulkEdit: transient state for selection, field draft, and save result
            this.getOwnerComponent().getRouter().getRoute("purchaseOrders").attachPatternMatched(this._onRouteMatched, this);
            this.getView().setModel(new JSONModel({
                filters: {
                    searchQuery: "",
                    availableFields: this._purchaseOrderFilterFields(),
                    selectedFieldKeys: [],
                    activeFilters: []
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
                    fieldCatalogByType: {},
                    fieldOptionsByKey: {},
                    availableSections: [],
                    activeSectionKey: "",
                    availableFields: [],
                    activeFieldKey: "",
                    activeField: null,
                    availableRecords: [],
                    selectedRecordIds: [],
                    recordOptionsBusy: false,
                    activeFieldOptions: [],
                    activeFieldOptionsBusy: false,
                    activeValue: "",
                    draftedChanges: [],
                    metadataLoaded: false
                }
            }), "purchaseOrders");
        },

        _uiModel: function () {
            return this.getView().getModel("purchaseOrders");
        },

        // Build the table filter chooser from the generated PO header catalog.
        // PurchaseOrder itself is a key, so it is added manually before catalog
        // fields such as Supplier, CompanyCode, PaymentTerms, dates, and flags.
        _purchaseOrderFilterFields: function () {
            var aHeaderFields = PurchaseOrderBulkEditFieldCatalog.PurchaseOrder_Type || [];
            var oSeen = {
                PurchaseOrder: true
            };
            var aFields = [{
                key: "PurchaseOrder",
                property: "PurchaseOrder",
                label: "Purchase Order",
                type: "text",
                edmType: "Edm.String"
            }];

            aHeaderFields.forEach(function (oField) {
                if (!oField || !oField.property || oSeen[oField.property]) {
                    return;
                }

                oSeen[oField.property] = true;
                aFields.push({
                    key: oField.property,
                    property: oField.property,
                    label: oField.label || oField.property,
                    type: oField.type || "text",
                    edmType: oField.edmType || "Edm.String"
                });
            });

            return aFields.sort(function (oLeft, oRight) {
                if (oLeft.key === "PurchaseOrder") {
                    return -1;
                }

                if (oRight.key === "PurchaseOrder") {
                    return 1;
                }

                return String(oLeft.label).localeCompare(String(oRight.label));
            });
        },

        _filterConfigForKey: function (sFieldKey) {
            return (this._uiModel().getProperty("/filters/availableFields") || []).find(function (oConfig) {
                return oConfig.key === sFieldKey;
            }) || null;
        },

        // ----- Shared UI helpers ---------------------------------------------------------

        _clearBulkEditFeedbackTimer: function () {
            if (this._bulkEditFeedbackTimer) {
                clearTimeout(this._bulkEditFeedbackTimer);
                this._bulkEditFeedbackTimer = null;
            }
        },

        _showTemporaryBulkEditMessage: function (sType, sText, iDuration) {
            // Used after successful saves: show a success message briefly while
            // keeping the bulk editor available for the next change.
            this._clearBulkEditFeedbackTimer();
            this._setBulkEditMessage(sType, sText, true);

            this._bulkEditFeedbackTimer = setTimeout(function () {
                this._setBulkEditMessage("Information", "", false);
                this._uiModel().setProperty("/bulkEdit/results", []);
                this._bulkEditFeedbackTimer = null;
            }.bind(this), iDuration || 3000);
        },

        _table: function () {
            return this.byId("purchaseOrdersTable");
        },

        _tableBinding: function () {
            return this._table().getBinding("items");
        },

        _updateVisibleCount: function () {
            // The table uses growing mode; this count reflects loaded rows that
            // currently pass the active filter bar.
            this._uiModel().setProperty("/bulkEdit/visibleCount", this._table().getItems().length);
        },

        // ----- Bulk-edit metadata and value-help wiring ----------------------------------

        _entityEditConfigs: function () {
            return PurchaseOrderBulkEditHelper.getEntityEditConfigs();
        },

        _fieldOptionsCacheKey: function (sEntitySet, sProperty) {
            return PurchaseOrderBulkEditHelper.fieldOptionsCacheKey(sEntitySet, sProperty);
        },

        _selectFieldRequestsFromCatalog: function (oCatalogByType) {
            return PurchaseOrderBulkEditHelper.selectFieldRequestsFromCatalog(oCatalogByType);
        },

        _ensureBulkEditSelectOptions: function () {
            return Promise.resolve(this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {});
        },

        _ensureOptionsForField: function (oField, sSectionKey) {
            var oSectionConfig = this._bulkEditSectionConfig(sSectionKey);
            var oOptionsByKey = Object.assign({}, this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {});
            var sCacheKey;
            var that = this;

            // Select fields get their dropdown options lazily from the relevant
            // entity set. Free text/date/boolean fields do not call the backend.
            if (!oField || oField.type !== "select" || !oSectionConfig) {
                this._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", false);
                return Promise.resolve([]);
            }

            sCacheKey = this._fieldOptionsCacheKey(oSectionConfig.entitySet, oField.property);

            if (Object.prototype.hasOwnProperty.call(oOptionsByKey, sCacheKey)) {
                return Promise.resolve(oOptionsByKey[sCacheKey] || []);
            }

            this._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", true);

            return PurchaseOrderUpdateService.loadDistinctValuesForEntity(
                this.getOwnerComponent(),
                oSectionConfig.entitySet,
                oField.property
            ).then(function (aOptions) {
                oOptionsByKey[sCacheKey] = aOptions || [];
                that._uiModel().setProperty("/bulkEdit/fieldOptionsByKey", oOptionsByKey);
                return oOptionsByKey[sCacheKey];
            }).catch(function () {
                oOptionsByKey[sCacheKey] = [];
                that._uiModel().setProperty("/bulkEdit/fieldOptionsByKey", oOptionsByKey);
                return [];
            }).finally(function () {
                var sActiveSectionKey = that._uiModel().getProperty("/bulkEdit/activeSectionKey");
                var sActiveFieldKey = that._uiModel().getProperty("/bulkEdit/activeFieldKey");

                if (sActiveSectionKey === sSectionKey && sActiveFieldKey === oField.property) {
                    that._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", false);
                    that._uiModel().setProperty(
                        "/bulkEdit/activeFieldOptions",
                        PurchaseOrderBulkEditHelper.normalizeFieldOptions(
                            oOptionsByKey[sCacheKey] || [],
                            that._uiModel().getProperty("/bulkEdit/activeValue")
                        )
                    );
                }
            });
        },

        _friendlyErrorMessage: function (sMessage) {
            return PurchaseOrderBulkEditHelper.friendlyErrorMessage(sMessage);
        },

        _decorateUpdateResults: function (aResults) {
            return PurchaseOrderBulkEditHelper.decorateUpdateResults(aResults);
        },

        _loadFieldCatalogFromLocalMetadataFile: function () {
            return PurchaseOrderBulkEditHelper.loadFieldCatalogFromLocalMetadataFile();
        },

        _customFieldEdmType: function (sValueType, sFallbackEdmType) {
            if (sValueType === "NUMBER") {
                return "Edm.Decimal";
            }

            if (sValueType === "BOOLEAN") {
                return "Edm.Boolean";
            }

            if (sValueType === "DATE") {
                return "Edm.Date";
            }

            return sFallbackEdmType || "Edm.String";
        },

        _customFieldEditorType: function (sValueType) {
            if (sValueType === "BOOLEAN") {
                return "boolean";
            }

            if (sValueType === "DATE") {
                return "date";
            }

            return "text";
        },

        _mergeCustomFieldsIntoCatalog: function (oCatalogByType, aCustomFields) {
            var oNextCatalog = JSON.parse(JSON.stringify(oCatalogByType || {}));
            var oTargetTypeByEntity = {
                HEADER: "PurchaseOrder_Type",
                ITEM: "PurchaseOrderItem_Type"
            };

            (aCustomFields || []).forEach(function (oField) {
                var sEntityType = oTargetTypeByEntity[oField && oField.entity];
                var aFields;
                var bExists;

                if (!sEntityType || !oField.odataName) {
                    return;
                }

                aFields = oNextCatalog[sEntityType] || [];
                bExists = aFields.some(function (oCatalogField) {
                    return oCatalogField.property === oField.odataName;
                });

                if (!bExists) {
                    aFields.push({
                        property: oField.odataName,
                        label: oField.label || oField.odataName,
                        type: this._customFieldEditorType(oField.valueType),
                        edmType: this._customFieldEdmType(oField.valueType, oField.edmType),
                        maxLength: oField.maxLength || "",
                        nullable: oField.nullable !== false,
                        customField: true
                    });
                }

                oNextCatalog[sEntityType] = aFields.sort(function (oLeft, oRight) {
                    return String(oLeft.label || oLeft.property).localeCompare(String(oRight.label || oRight.property));
                });
            }.bind(this));

            return oNextCatalog;
        },

        _ensureBulkEditMetadata: function () {
            // The generated local field catalog is the source for editable
            // sections and fields. It prevents repeated runtime metadata parsing
            // during bulk-edit activation.
            if (this._uiModel().getProperty("/bulkEdit/metadataLoaded")) {
                return Promise.resolve(this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {});
            }

            return Promise.all([
                this._loadFieldCatalogFromLocalMetadataFile(),
                UploadService.fetchAvailableCustomFields().catch(function () {
                    return [];
                })
            ])
                .then(function (aResults) {
                    var oCatalogByType = this._mergeCustomFieldsIntoCatalog(aResults[0], aResults[1]);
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

        // ----- Bulk-edit section, field, and target-record modeling -----------------------

        _bulkEditHeaderFields: function () {
            return (this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {}).PurchaseOrder_Type || [];
        },

        _bulkEditSections: function () {
            return this._entityEditConfigs().map(function (oConfig) {
                return {
                    key: oConfig.sectionKey,
                    title: oConfig.title,
                    entitySet: oConfig.entitySet,
                    entityType: oConfig.entityType
                };
            });
        },

        _bulkEditSectionConfig: function (sSectionKey) {
            return this._entityEditConfigs().find(function (oConfig) {
                return oConfig.sectionKey === sSectionKey;
            }) || null;
        },

        _bulkEditFieldsForSection: function (sSectionKey) {
            var oSectionConfig = this._bulkEditSectionConfig(sSectionKey);
            var oFieldOptionsByKey = this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {};
            var aFields;

            if (!oSectionConfig) {
                return [];
            }

            aFields = (this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {})[oSectionConfig.entityType] || [];

            return aFields.map(function (oField) {
                return Object.assign({}, oField, {
                    options: oField.type === "select" ?
                        PurchaseOrderBulkEditHelper.normalizeFieldOptions(
                            oFieldOptionsByKey[this._fieldOptionsCacheKey(oSectionConfig.entitySet, oField.property)] || [],
                            ""
                        ) :
                        []
                });
            }.bind(this));
        },

        _sectionNeedsRecordSelection: function (sSectionKey) {
            return !!sSectionKey && sSectionKey !== "header";
        },

        _recordOptionForEditorRecord: function (oRecord) {
            return {
                key: oRecord.recordId,
                text: (oRecord.purchaseOrder ? oRecord.purchaseOrder + " · " : "") + (oRecord.subtitle || oRecord.title || oRecord.recordId),
                additionalText: oRecord.title || ""
            };
        },

        _setAvailableRecordOptions: function (aRecords, bSelectAll) {
            var aOptions = (aRecords || []).map(this._recordOptionForEditorRecord.bind(this)).sort(function (oLeft, oRight) {
                return String(oLeft.text).localeCompare(String(oRight.text), undefined, { numeric: true });
            });

            this._uiModel().setProperty("/bulkEdit/availableRecords", aOptions);
            this._uiModel().setProperty(
                "/bulkEdit/selectedRecordIds",
                bSelectAll === false ? [] : aOptions.map(function (oOption) {
                    return oOption.key;
                })
            );
        },

        _resetBulkEditRecordSelection: function () {
            this._uiModel().setProperty("/bulkEdit/availableRecords", []);
            this._uiModel().setProperty("/bulkEdit/selectedRecordIds", []);
            this._uiModel().setProperty("/bulkEdit/recordOptionsBusy", false);
        },

        _refreshBulkEditRecordOptions: function () {
            // For item/schedule/account/text sections, users choose exact child
            // records to update. This expands selected POs and flattens the
            // active section into target-record options.
            var sSectionKey = this._uiModel().getProperty("/bulkEdit/activeSectionKey");
            var aSelectedRows = this._selectedRows();
            var oCatalogByType = this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {};
            var oFieldOptionsByKey = this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {};
            var that = this;

            if (!this._sectionNeedsRecordSelection(sSectionKey) || !aSelectedRows.length) {
                this._resetBulkEditRecordSelection();
                return Promise.resolve([]);
            }

            this._uiModel().setProperty("/bulkEdit/recordOptionsBusy", true);

            return Promise.all(aSelectedRows.map(function (oRow) {
                return PurchaseOrderUpdateService.loadPurchaseOrderForBulkEdit(that.getOwnerComponent(), oRow.PurchaseOrder)
                    .then(function (oPurchaseOrder) {
                        var oEditorRow = PurchaseOrderBulkEditHelper.buildEditorRow(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey);
                        var oSection = (oEditorRow.sections || []).find(function (oSectionEntry) {
                            return oSectionEntry.key === sSectionKey;
                        });

                        return oSection && oSection.records ? oSection.records : [];
                    })
                    .catch(function () {
                        return [];
                    });
            })).then(function (aRecordGroups) {
                var aRecords = [].concat.apply([], aRecordGroups);

                that._setAvailableRecordOptions(aRecords, true);
                return aRecords;
            }).finally(function () {
                that._uiModel().setProperty("/bulkEdit/recordOptionsBusy", false);
            });
        },

        _recordUpdatesForSection: function (oPurchaseOrder, sSectionKey, aDraftedChanges, aSelectedRecordIds) {
            // Converts one selected PO into record-level PATCH plans. A plan can
            // contain multiple queued values for the same entity record.
            var oCatalogByType = this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {};
            var oFieldOptionsByKey = this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {};
            var oEditorRow = PurchaseOrderBulkEditHelper.buildEditorRow(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey);
            var oSection = (oEditorRow.sections || []).find(function (oSectionEntry) {
                return oSectionEntry.key === sSectionKey;
            });
            var aUpdates = [];
            var oSelectedRecordIdMap = (aSelectedRecordIds || []).reduce(function (oMap, sRecordId) {
                oMap[sRecordId] = true;
                return oMap;
            }, {});
            var bFilterBySelectedRecordIds = this._sectionNeedsRecordSelection(sSectionKey) && Object.keys(oSelectedRecordIdMap).length > 0;

            if (!oSection) {
                return {
                    updates: [],
                    editorRow: oEditorRow,
                    hasMatchingRecords: false
                };
            }

            (oSection.records || []).forEach(function (oRecord) {
                var oChanges = {};

                if (bFilterBySelectedRecordIds && !oSelectedRecordIdMap[oRecord.recordId]) {
                    return;
                }

                (aDraftedChanges || []).forEach(function (oDraft) {
                    var oField = (oRecord.fields || []).find(function (oFieldEntry) {
                        return oFieldEntry.property === oDraft.property;
                    });

                    if (!oField) {
                        return;
                    }

                    oChanges[oDraft.property] = oDraft.value;
                });

                if (!Object.keys(oChanges).length) {
                    return;
                }

                aUpdates.push({
                    purchaseOrder: oRecord.purchaseOrder,
                    entitySet: oRecord.entitySet,
                    keys: ((oRecord.fields || [])[0] && (oRecord.fields || [])[0].keys) || {},
                    changes: oChanges
                });
            });

            return {
                updates: aUpdates,
                editorRow: oEditorRow,
                hasMatchingRecords: aUpdates.length > 0
            };
        },

        // ----- Bulk-edit draft queue -----------------------------------------------------

        _resetBulkEditEditorState: function () {
            this._uiModel().setProperty("/bulkEdit/editorBusy", false);
            this._uiModel().setProperty("/bulkEdit/availableSections", []);
            this._uiModel().setProperty("/bulkEdit/activeSectionKey", "");
            this._uiModel().setProperty("/bulkEdit/availableFields", []);
            this._uiModel().setProperty("/bulkEdit/activeFieldKey", "");
            this._uiModel().setProperty("/bulkEdit/activeField", null);
            this._resetBulkEditRecordSelection();
            this._uiModel().setProperty("/bulkEdit/activeFieldOptions", []);
            this._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", false);
            this._uiModel().setProperty("/bulkEdit/activeValue", "");
            this._uiModel().setProperty("/bulkEdit/draftedChanges", []);
        },

        _prepareBulkEditDialogState: function () {
            this._uiModel().setProperty("/bulkEdit/availableSections", this._bulkEditSections());
            this._uiModel().setProperty("/bulkEdit/availableFields", []);
            this._setBulkEditSectionSelection("");
        },

        _setBulkEditSectionSelection: function (sSectionKey) {
            var aSections = this._uiModel().getProperty("/bulkEdit/availableSections") || [];
            var bSectionExists = aSections.some(function (oSection) {
                return oSection.key === sSectionKey;
            });
            var sResolvedSectionKey = bSectionExists ? sSectionKey : "";

            this._uiModel().setProperty("/bulkEdit/activeSectionKey", sResolvedSectionKey);
            this._uiModel().setProperty("/bulkEdit/availableFields", this._bulkEditFieldsForSection(sResolvedSectionKey));
            this._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", false);
            this._setBulkEditFieldSelection("");

            if (this._sectionNeedsRecordSelection(sResolvedSectionKey)) {
                this._refreshBulkEditRecordOptions();
            }
        },

        _draftedChanges: function () {
            return this._uiModel().getProperty("/bulkEdit/draftedChanges") || [];
        },

        _formatDraftValueForDisplay: function (vValue, sType) {
            if (vValue === undefined || vValue === null || vValue === "") {
                return "Blank";
            }

            if (sType === "boolean") {
                return vValue ? "True" : "False";
            }

            return String(vValue);
        },

        _currentUserText: function () {
            try {
                if (sap.ushell && sap.ushell.Container && sap.ushell.Container.getUser) {
                    return sap.ushell.Container.getUser().getFullName() ||
                        sap.ushell.Container.getUser().getId() ||
                        "Current user";
                }
            } catch (oError) {
                // Fall through to browser/user-agent fallback below.
            }

            return "Current user";
        },

        _recordIdFromUpdate: function (oUpdate) {
            return (oUpdate.entitySet || "") + "::" + Object.keys(oUpdate.keys || {}).map(function (sKey) {
                return sKey + "=" + oUpdate.keys[sKey];
            }).join("|");
        },

        _editorRecordLookup: function (aEditorRows) {
            var oLookup = {};

            (aEditorRows || []).forEach(function (oEditorRow) {
                (oEditorRow.sections || []).forEach(function (oSection) {
                    (oSection.records || []).forEach(function (oRecord) {
                        oLookup[oRecord.recordId] = {
                            section: oSection,
                            record: oRecord,
                            fieldsByProperty: (oRecord.fields || []).reduce(function (oMap, oField) {
                                oMap[oField.property] = oField;
                                return oMap;
                            }, {})
                        };
                    });
                });
            });

            return oLookup;
        },

        _attachBulkEditChangeEntries: function (aUpdates, aEditorRows, sUser) {
            var oRecordLookup = this._editorRecordLookup(aEditorRows);

            return (aUpdates || []).map(function (oUpdate) {
                var sRecordId = this._recordIdFromUpdate(oUpdate);
                var oRecordInfo = oRecordLookup[sRecordId] || {};
                var oFieldsByProperty = oRecordInfo.fieldsByProperty || {};
                var oRecord = oRecordInfo.record || {};
                var sEntity = oRecordInfo.section && oRecordInfo.section.title || oUpdate.entitySet;
                var sItem = (oUpdate.keys || {}).PurchaseOrderItem || "";
                var aChangeEntries = Object.keys(oUpdate.changes || {}).map(function (sProperty) {
                    var oField = oFieldsByProperty[sProperty] || {};

                    return {
                        field: sProperty,
                        label: oField.label || sProperty,
                        oldValue: oField.value,
                        newValue: oUpdate.changes[sProperty],
                        entity: sEntity,
                        item: sItem,
                        sourceItem: sItem,
                        user: sUser,
                        purchaseOrder: oUpdate.purchaseOrder || (oUpdate.keys || {}).PurchaseOrder || "",
                        recordLabel: oRecord.subtitle || oRecord.title || ""
                    };
                });

                return Object.assign({}, oUpdate, {
                    changeEntries: aChangeEntries
                });
            }.bind(this));
        },

        _buildBulkEditHistoryRecord: function (oResult, aDraftedChanges, sSectionTitle, sUser) {
            var aSuccessfulResults = (oResult.results || []).filter(function (oEntry) {
                return oEntry.success;
            });
            var aChangeEntries = [].concat.apply([], aSuccessfulResults.map(function (oEntry) {
                return oEntry.changeEntries || [];
            }));
            var aPurchaseOrders = Array.from(new Set(aSuccessfulResults.map(function (oEntry) {
                return oEntry.purchaseOrder;
            }).filter(Boolean)));
            var oNow = new Date();
            var sSessionId = "bulk-" + oNow.getTime();
            var sFields = (aDraftedChanges || []).map(function (oDraft) {
                return oDraft.label || oDraft.property;
            }).join(", ");
            var sPoText = aPurchaseOrders.join(", ");

            if (!aChangeEntries.length) {
                return null;
            }

            return {
                sessionId: sSessionId,
                resultNo: "1",
                timestamp: oNow.toISOString(),
                timestampRaw: oNow.toISOString(),
                timestampSort: oNow.getTime(),
                uploadedBy: sUser,
                fileName: "Bulk modification",
                totalProcessed: aSuccessfulResults.length,
                totalSuccess: aSuccessfulResults.length,
                totalErrors: oResult.errorCount || 0,
                purchaseOrderInput: sPoText,
                purchaseOrderResult: sPoText,
                action: "BULK_UPDATE",
                success: !(oResult.errorCount > 0),
                message: sUser + " changed " + aPurchaseOrders.length + " purchase order" + (aPurchaseOrders.length === 1 ? "" : "s") +
                    " in " + sSectionTitle + ": " + sFields + ".",
                changeEntries: aChangeEntries
            };
        },

        _upsertDraftedChange: function (oSelectedField, vValue) {
            // One property appears only once in the queue. Editing and pressing +
            // again replaces the previous value instead of producing duplicates.
            var aDraftedChanges = this._draftedChanges().slice();
            var sSectionKey = this._uiModel().getProperty("/bulkEdit/activeSectionKey");
            var oSectionConfig = this._bulkEditSectionConfig(sSectionKey);
            var oDraft = {
                sectionKey: sSectionKey,
                sectionTitle: oSectionConfig && oSectionConfig.title || "",
                entitySet: oSectionConfig && oSectionConfig.entitySet || "",
                property: oSelectedField.property,
                label: oSelectedField.label,
                type: oSelectedField.type,
                edmType: oSelectedField.edmType,
                value: vValue,
                valueText: this._formatDraftValueForDisplay(vValue, oSelectedField.type)
            };
            var iExistingIndex = aDraftedChanges.findIndex(function (oEntry) {
                return oEntry.sectionKey === oDraft.sectionKey && oEntry.property === oSelectedField.property;
            });

            if (iExistingIndex > -1) {
                aDraftedChanges[iExistingIndex] = oDraft;
            } else {
                aDraftedChanges.push(oDraft);
            }

            this._uiModel().setProperty("/bulkEdit/draftedChanges", aDraftedChanges);
        },

        onAddBulkEditField: function () {
            var oSelectedField = this._uiModel().getProperty("/bulkEdit/activeField");
            var vValue;

            if (!oSelectedField || !oSelectedField.property) {
                this._setBulkEditMessage("Warning", "Select a field first.", true);
                return;
            }

            vValue = this._normalizeDraftValueByType(
                this._uiModel().getProperty("/bulkEdit/activeValue"),
                oSelectedField.edmType
            );

            this._upsertDraftedChange(oSelectedField, vValue);
            this._setBulkEditMessage("Information", oSelectedField.label + " queued.", true);
            this._setBulkEditFieldSelection("");
        },

        onRemoveBulkEditDraft: function (oEvent) {
            var oDraft = oEvent.getSource().getBindingContext("purchaseOrders").getObject();
            var aDraftedChanges = this._draftedChanges().filter(function (oEntry) {
                return !(oEntry.sectionKey === oDraft.sectionKey && oEntry.property === oDraft.property);
            });

            this._uiModel().setProperty("/bulkEdit/draftedChanges", aDraftedChanges);
            this._setBulkEditMessage(
                aDraftedChanges.length ? "Information" : "Warning",
                aDraftedChanges.length ? "Change removed from the list." : "Add at least one field to apply changes.",
                true
            );
        },

        onEditBulkEditDraft: function (oEvent) {
            // Rehydrate a queued field back into the editor. This is useful after
            // a backend error because the user can correct the value in place.
            var oDraft = oEvent.getSource().getBindingContext("purchaseOrders").getObject();

            if (oDraft.sectionKey && oDraft.sectionKey !== this._uiModel().getProperty("/bulkEdit/activeSectionKey")) {
                this._setBulkEditSectionSelection(oDraft.sectionKey);
            }

            var aFields = this._uiModel().getProperty("/bulkEdit/availableFields") || [];
            var bFieldExists = aFields.some(function (oField) {
                return oField.property === oDraft.property;
            });

            if (!bFieldExists) {
                this._setBulkEditMessage("Warning", "Switch to the matching section first.", true);
                return;
            }

            this._setBulkEditFieldSelection(oDraft.property);
            this._uiModel().setProperty("/bulkEdit/activeValue", oDraft.value);
            this._setBulkEditMessage("Information", oDraft.label + " loaded for editing.", true);
        },

        _setBulkEditFieldSelection: function (sFieldKey) {
            // Selecting a field resets the value control. Select fields then
            // trigger lazy value-help loading for their section/entity set.
            var aFields = this._uiModel().getProperty("/bulkEdit/availableFields") || [];
            var oSelectedField = aFields.find(function (oField) {
                return oField.property === sFieldKey;
            }) || null;
            var vInitialValue = "";
            var sSectionKey = this._uiModel().getProperty("/bulkEdit/activeSectionKey");

            if (oSelectedField && oSelectedField.type === "boolean") {
                vInitialValue = false;
            }

            this._uiModel().setProperty("/bulkEdit/activeFieldKey", oSelectedField ? oSelectedField.property : "");
            this._uiModel().setProperty("/bulkEdit/activeField", oSelectedField);
            this._uiModel().setProperty("/bulkEdit/activeFieldOptions", oSelectedField ? (oSelectedField.options || []) : []);
            this._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", false);
            this._uiModel().setProperty("/bulkEdit/activeValue", vInitialValue);

            if (oSelectedField && oSelectedField.type === "select") {
                this._ensureOptionsForField(oSelectedField, sSectionKey);
            }
        },

        // ----- Selection persistence across filtering/growing table updates ---------------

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

        _setSelectedMapFromTable: function (oTable) {
            // Remove currently visible rows from the saved map, then add back the
            // rows that are selected now. Hidden filtered rows stay untouched.
            var oSelectedMap = Object.assign({}, this._selectedMap());
            var aVisibleRows;

            if (!oTable) {
                return oSelectedMap;
            }

            aVisibleRows = oTable.getItems().map(function (oItem) {
                var oContext = oItem.getBindingContext();

                return oContext && oContext.getObject();
            }).filter(Boolean);

            aVisibleRows.forEach(function (oRow) {
                if (!oRow.PurchaseOrder) {
                    return;
                }

                delete oSelectedMap[oRow.PurchaseOrder];
            });

            oTable.getSelectedContexts().forEach(function (oContext) {
                var oRow = oContext.getObject();

                if (oRow && oRow.PurchaseOrder) {
                    oSelectedMap[oRow.PurchaseOrder] = true;
                }
            });

            return oSelectedMap;
        },

        _setSelectedRowsFromTable: function (oSelectedMap, oTable) {
            // selectedRows stores row objects for save preparation. It preserves
            // rows selected before a filter change even when those rows are not
            // currently rendered by the growing table.
            var oRowsByPurchaseOrder = this._selectedRows().reduce(function (oMap, oRow) {
                if (oRow && oRow.PurchaseOrder && oSelectedMap[oRow.PurchaseOrder]) {
                    oMap[oRow.PurchaseOrder] = oRow;
                }

                return oMap;
            }, {});

            if (!oTable) {
                return Object.keys(oRowsByPurchaseOrder).map(function (sPurchaseOrder) {
                    return oRowsByPurchaseOrder[sPurchaseOrder];
                });
            }

            oTable.getItems().forEach(function (oItem) {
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

        _syncBulkSelectionFromTable: function (oTable) {
            var oSelectedMap = this._setSelectedMapFromTable(oTable);
            var aSelectedRows = this._setSelectedRowsFromTable(oSelectedMap, oTable);

            this._setBulkSelectionState(oSelectedMap, aSelectedRows);
        },

        _syncTableSelectionFromModel: function (oTable) {
            var oSelectedMap = this._selectedMap();

            if (!oTable) {
                return;
            }

            oTable.getItems().forEach(function (oItem) {
                var oContext = oItem.getBindingContext();
                var oRow = oContext && oContext.getObject();
                var bShouldBeSelected = !!(oRow && oRow.PurchaseOrder && oSelectedMap[oRow.PurchaseOrder]);

                oTable.setSelectedItem(oItem, bShouldBeSelected);
            }.bind(this));
        },

        // ----- Bulk-edit activation and value coercion ------------------------------------

        _resetInlineEditState: function () {
            this._uiModel().setProperty("/bulkEdit/editingActive", false);
            this._uiModel().setProperty("/bulkEdit/dialogOpen", false);
            this._uiModel().setProperty("/bulkEdit/selectedMap", {});
            this._uiModel().setProperty("/bulkEdit/selectedRows", []);
            this._resetBulkEditEditorState();
        },

        _activateBulkEditInline: function () {
            var that = this;

            this._uiModel().setProperty("/bulkEdit/editorBusy", true);

            return this._ensureBulkEditMetadata()
                .then(function () {
                    that._prepareBulkEditDialogState();
                    that._uiModel().setProperty("/bulkEdit/editingActive", true);
                    that._uiModel().setProperty("/bulkEdit/dialogOpen", false);
                })
                .catch(function () {
                    that._setBulkEditMessage("Error", "We could not prepare bulk edit right now. Please try again.", true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/bulkEdit/editorBusy", false);
                    that._updateVisibleCount();
                });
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
            // Coerce user-entered strings into OData-compatible primitive values
            // before they are put into PATCH request bodies.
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

        // ----- Table filtering, sorting, and navigation ----------------------------------

        _onRouteMatched: function () {
            this._applyListState();
            this.onRefresh();
        },

        _buildFilters: function () {
            // Active filters are generated by the MultiComboBox above the table.
            // String text fields use Contains; dates, booleans, numeric fields,
            // and select-like fields use exact matching.
            var aFilters = [];
            var sSearchQuery = String(this._uiModel().getProperty("/filters/searchQuery") || "").trim();

            if (sSearchQuery) {
                aFilters.push(new Filter({
                    filters: [
                        new Filter("PurchaseOrder", FilterOperator.Contains, sSearchQuery),
                        new Filter("Supplier", FilterOperator.Contains, sSearchQuery),
                        new Filter("CompanyCode", FilterOperator.Contains, sSearchQuery),
                        new Filter("PurchasingOrganization", FilterOperator.Contains, sSearchQuery),
                        new Filter("PurchasingGroup", FilterOperator.Contains, sSearchQuery),
                        new Filter("CreatedByUser", FilterOperator.Contains, sSearchQuery)
                    ],
                    and: false
                }));
            }

            (this._uiModel().getProperty("/filters/activeFilters") || []).forEach(function (oActiveFilter) {
                var sValue = String(oActiveFilter.value || "").trim();
                var vFilterValue;

                if (!oActiveFilter.property || !sValue) {
                    return;
                }

                if (oActiveFilter.edmType === "Edm.Boolean") {
                    vFilterValue = String(sValue).toLowerCase() === "true" || sValue === "1";
                } else if ([
                    "Edm.Byte",
                    "Edm.SByte",
                    "Edm.Int16",
                    "Edm.Int32",
                    "Edm.Int64",
                    "Edm.Decimal",
                    "Edm.Double",
                    "Edm.Single"
                ].indexOf(oActiveFilter.edmType) > -1) {
                    vFilterValue = Number(sValue);
                } else {
                    vFilterValue = sValue;
                }

                aFilters.push(new Filter(
                    oActiveFilter.property,
                    oActiveFilter.type === "text" && oActiveFilter.edmType === "Edm.String" ? FilterOperator.Contains : FilterOperator.EQ,
                    vFilterValue
                ));
            });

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

        _applyListStateToTable: function (oTable) {
            var oBinding = oTable && oTable.getBinding("items");

            if (!oBinding) {
                return;
            }

            oBinding.filter(this._buildFilters());
            oBinding.sort(this._buildSorters());
        },

        _applyListState: function () {
            this._applyListStateToTable(this._table());
            this._updateVisibleCount();
        },

        _setBulkEditMessage: function (sType, sText, bVisible) {
            this._uiModel().setProperty("/bulkEdit/resultMessageType", sType);
            this._uiModel().setProperty("/bulkEdit/resultMessageText", sText);
            this._uiModel().setProperty("/bulkEdit/resultMessageVisible", bVisible);
        },

        _clearBulkEditSelection: function () {
            var oTable = this._table();

            this._clearBulkEditFeedbackTimer();

            if (oTable) {
                oTable.removeSelections(true);
            }

            this._uiModel().setProperty("/bulkEdit/selectedCount", 0);
            this._uiModel().setProperty("/bulkEdit/selectedMap", {});
            this._uiModel().setProperty("/bulkEdit/selectedRows", []);
        },

        onFilterFieldsSelectionChange: function (oEvent) {
            // The filter chooser controls which input fields appear above the
            // table. Existing values are kept while a field remains selected.
            var aSelectedKeys = oEvent.getParameter("selectedItems") ?
                oEvent.getParameter("selectedItems").map(function (oItem) {
                    return oItem.getKey();
                }) :
                oEvent.getSource().getSelectedKeys();
            var aCurrentFilters = this._uiModel().getProperty("/filters/activeFilters") || [];
            var oCurrentByKey = aCurrentFilters.reduce(function (oMap, oFilter) {
                oMap[oFilter.key] = oFilter;
                return oMap;
            }, {});
            var aActiveFilters = (aSelectedKeys || []).map(function (sKey) {
                var oConfig = this._filterConfigForKey(sKey);
                var oCurrent = oCurrentByKey[sKey] || {};

                if (!oConfig) {
                    return null;
                }

                return {
                    key: oConfig.key,
                    property: oConfig.property,
                    label: oConfig.label,
                    type: oConfig.type,
                    edmType: oConfig.edmType,
                    value: oCurrent.value || ""
                };
            }.bind(this)).filter(function (oFilter) {
                return !!oFilter.key;
            });

            this._uiModel().setProperty("/filters/selectedFieldKeys", aSelectedKeys || []);
            this._uiModel().setProperty("/filters/activeFilters", aActiveFilters);
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onTableFilterValueChange: function () {
            // Filter live because bulk target records and Select Filtered Rows
            // depend on the table's current filtered result set.
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onPurchaseOrderSearch: function (oEvent) {
            this._uiModel().setProperty("/filters/searchQuery", oEvent.getParameter("newValue") || oEvent.getParameter("query") || "");
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onSortChange: function () {
            this._applyListState();
        },

        onClearFilters: function () {
            this._uiModel().setProperty("/filters", {
                searchQuery: "",
                availableFields: this._purchaseOrderFilterFields(),
                selectedFieldKeys: [],
                activeFilters: []
            });
            this._applyListState();
            this._refreshBulkEditRecordOptions();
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
                this._syncTableSelectionFromModel(this._table());
            }

            this._updateVisibleCount();
        },

        onToggleBulkEdit: function () {
            // Bulk edit turns the table into MultiSelect mode and prepares the
            // section/field catalog. Closing bulk edit clears drafts and
            // selections but intentionally keeps table filters intact.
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
            this._activateBulkEditInline()
                .finally(function () {
                    MessageToast.show("Bulk edit active.");
                    that._updateVisibleCount();
                });
        },

        onPurchaseOrderSelectionChange: function () {
            this._syncBulkSelectionFromTable(this._table());
            this._refreshBulkEditRecordOptions();
            this._setBulkEditMessage(
                "Information",
                this._uiModel().getProperty("/bulkEdit/selectedCount") > 0 ?
                    "Purchase orders selected." :
                    "",
                this._uiModel().getProperty("/bulkEdit/selectedCount") > 0
            );
        },

        onSelectVisiblePurchaseOrders: function () {
            var oTable = this._table();

            oTable.getItems().forEach(function (oItem) {
                oTable.setSelectedItem(oItem, true);
            });
            this._syncBulkSelectionFromTable(oTable);
            this._refreshBulkEditRecordOptions();
            this._setBulkEditMessage("Information", "The filtered purchase orders are ready. Finish the section, field, and value, then save the change.", true);
        },

        onClearBulkSelection: function () {
            this._clearBulkEditSelection();
            this._refreshBulkEditRecordOptions();
            this._setBulkEditMessage("Information", "", false);
        },

        onOpenBulkEditDialog: function () {
            return this._activateBulkEditInline();
        },

        onCloseBulkEditDialog: function () {
            var sActiveFieldKey = this._uiModel().getProperty("/bulkEdit/activeFieldKey");
            var aDraftedChanges = this._draftedChanges();

            if ((sActiveFieldKey || aDraftedChanges.length) && !this._uiModel().getProperty("/bulkEdit/saving")) {
                MessageBox.confirm(
                    "Discard the prepared bulk change?",
                    {
                        actions: [MessageBox.Action.CANCEL, MessageBox.Action.CLOSE],
                        emphasizedAction: MessageBox.Action.CANCEL,
                        onClose: function (sAction) {
                            if (sAction === MessageBox.Action.CLOSE) {
                                this._closeBulkEditDialogImmediately();
                            }
                        }.bind(this)
                    }
                );
                return;
            }

            this._closeBulkEditDialogImmediately();
        },

        _closeBulkEditDialogImmediately: function () {
            this._uiModel().setProperty("/bulkEdit/dialogOpen", false);
            this._uiModel().setProperty("/bulkEdit/editingActive", false);
            this._resetBulkEditEditorState();
        },

        _resetBulkEditForNextChange: function () {
            // Successful save keeps the bulk editor open and reloads sections so
            // the next change can be prepared immediately.
            this._uiModel().setProperty("/bulkEdit/dialogOpen", false);
            this._uiModel().setProperty("/bulkEdit/editingActive", true);
            this._uiModel().setProperty("/bulkEdit/editorBusy", false);
            this._uiModel().setProperty("/bulkEdit/results", []);
            this._uiModel().setProperty("/bulkEdit/draftedChanges", []);
            this._uiModel().setProperty("/bulkEdit/activeFieldOptions", []);
            this._uiModel().setProperty("/bulkEdit/activeFieldOptionsBusy", false);
            this._uiModel().setProperty("/bulkEdit/activeValue", "");
            this._prepareBulkEditDialogState();
        },

        onBulkEditSectionChange: function (oEvent) {
            var sSectionKey = oEvent.getParameter("selectedItem") ?
                oEvent.getParameter("selectedItem").getKey() :
                oEvent.getSource().getSelectedKey() || oEvent.getSource().getValue();

            this._setBulkEditSectionSelection(sSectionKey);
        },

        onBulkEditFieldChange: function (oEvent) {
            var sFieldKey = oEvent.getParameter("selectedItem") ?
                oEvent.getParameter("selectedItem").getKey() :
                oEvent.getSource().getSelectedKey() || oEvent.getSource().getValue();

            this._setBulkEditFieldSelection(sFieldKey);
        },

        onBulkEditRecordSelectionChange: function (oEvent) {
            var aKeys;
            var oSource = oEvent.getSource();

            if (oEvent.getParameter("selectedItems")) {
                aKeys = oEvent.getParameter("selectedItems").map(function (oItem) {
                    return oItem.getKey();
                });
            } else if (oSource && oSource.getSelectedKeys) {
                aKeys = oSource.getSelectedKeys();
            } else {
                aKeys = [];
            }

            this._uiModel().setProperty("/bulkEdit/selectedRecordIds", aKeys);
        },

        onBulkEditTextChange: function (oEvent) {
            this._uiModel().setProperty("/bulkEdit/activeValue", oEvent.getSource().getValue());
        },

        onBulkEditSelectChange: function (oEvent) {
            var sValue = oEvent.getParameter("selectedItem") ?
                oEvent.getParameter("selectedItem").getKey() :
                oEvent.getSource().getSelectedKey() || oEvent.getSource().getValue();

            this._uiModel().setProperty("/bulkEdit/activeValue", sValue);
        },

        onBulkEditDateChange: function (oEvent) {
            this._uiModel().setProperty("/bulkEdit/activeValue", oEvent.getSource().getValue());
        },

        onBulkEditBooleanSelect: function (oEvent) {
            this._uiModel().setProperty("/bulkEdit/activeValue", !!oEvent.getParameter("selected"));
        },

        _bulkEditDraftGroupsForSave: function (aDraftedChanges, sFallbackSectionKey) {
            var oGroupsBySection = {};
            var aGroups;

            (aDraftedChanges || []).forEach(function (oDraft) {
                var sSectionKey = oDraft.sectionKey || sFallbackSectionKey;
                var oSectionConfig = this._bulkEditSectionConfig(sSectionKey);

                if (!oSectionConfig) {
                    return;
                }

                if (!oGroupsBySection[sSectionKey]) {
                    oGroupsBySection[sSectionKey] = {
                        sectionKey: sSectionKey,
                        sectionConfig: oSectionConfig,
                        draftedChanges: []
                    };
                }

                oGroupsBySection[sSectionKey].draftedChanges.push(Object.assign({}, oDraft, {
                    sectionKey: sSectionKey,
                    sectionTitle: oSectionConfig.title,
                    entitySet: oSectionConfig.entitySet
                }));
            }.bind(this));

            aGroups = Object.keys(oGroupsBySection).map(function (sKey) {
                return oGroupsBySection[sKey];
            });

            return aGroups.sort(function (oLeft, oRight) {
                if (oLeft.sectionKey === "header") {
                    return -1;
                }

                if (oRight.sectionKey === "header") {
                    return 1;
                }

                return oLeft.sectionConfig.title.localeCompare(oRight.sectionConfig.title);
            });
        },

        onApplyBulkEdit: function () {
            // Save sequence:
            // 1. validate selection, section, target records, and queued fields
            // 2. load each selected PO with expanded child sections
            // 3. build one PATCH plan per matching target record
            // 4. add/validate dependent fields such as OrderPriceUnit
            // 5. send the plans through PurchaseOrderUpdateService
            var sActiveSectionKey = this._uiModel().getProperty("/bulkEdit/activeSectionKey");
            var aDraftedChanges = this._draftedChanges();
            var aDraftGroups = this._bulkEditDraftGroupsForSave(aDraftedChanges, sActiveSectionKey);
            var aSelectedRows = this._uiModel().getProperty("/bulkEdit/selectedRows") || [];
            var aSelectedRecordIds = this._uiModel().getProperty("/bulkEdit/selectedRecordIds") || [];
            var aUpdates;
            var aMissingSectionResults = [];
            var aAuditDraftedChanges = aDraftedChanges.slice();
            var sAuditUser = this._currentUserText();
            var that = this;

            if (!this._uiModel().getProperty("/bulkEdit/selectedCount")) {
                this._setBulkEditMessage("Warning", "Select at least one purchase order to modify.", true);
                return;
            }

            if (!aDraftedChanges.length) {
                this._setBulkEditMessage("Warning", "Add at least one field with the + button before saving.", true);
                return;
            }

            if (!aDraftGroups.length) {
                this._setBulkEditMessage("Warning", "Select a section and queue a field.", true);
                return;
            }

            if (aDraftGroups.some(function (oGroup) {
                return this._sectionNeedsRecordSelection(oGroup.sectionKey);
            }.bind(this)) && !aSelectedRecordIds.length) {
                this._setBulkEditMessage("Warning", "Select at least one target record.", true);
                return;
            }

            this._uiModel().setProperty("/bulkEdit/saving", true);
            this._uiModel().setProperty("/bulkEdit/results", []);
            this._setBulkEditMessage(
                "Information",
                "Preparing " + aDraftedChanges.length + " field change" + (aDraftedChanges.length > 1 ? "s" : "") + " for " + aSelectedRows.length + " purchase order" + (aSelectedRows.length > 1 ? "s" : "") + ".",
                true
            );

            Promise.all(aSelectedRows.map(function (oRow) {
                return PurchaseOrderUpdateService.loadPurchaseOrderForBulkEdit(that.getOwnerComponent(), oRow.PurchaseOrder)
                    .then(function (oPurchaseOrder) {
                        return {
                            purchaseOrder: oRow.PurchaseOrder,
                            preparedBySection: aDraftGroups.map(function (oGroup) {
                                return Object.assign({
                                    sectionKey: oGroup.sectionKey,
                                    sectionConfig: oGroup.sectionConfig
                                }, that._recordUpdatesForSection(
                                    oPurchaseOrder,
                                    oGroup.sectionKey,
                                    oGroup.draftedChanges,
                                    aSelectedRecordIds
                                ));
                            })
                        };
                    })
                    .catch(function (oError) {
                        return {
                            error: oError,
                            purchaseOrder: oRow.PurchaseOrder
                        };
                    });
            }))
                .then(function (aPreparedResults) {
                    var aEditorRows = [];
                    var aDependencyIssues;

                    aUpdates = [];
                    aPreparedResults.forEach(function (oPreparedResult) {
                        var aPreparedBySection;

                        if (oPreparedResult && oPreparedResult.error) {
                            aDraftGroups.forEach(function (oGroup) {
                                aMissingSectionResults.push({
                                    purchaseOrder: oPreparedResult.purchaseOrder,
                                    entitySet: oGroup.sectionConfig.entitySet,
                                    recordLabel: "PurchaseOrder=" + oPreparedResult.purchaseOrder,
                                    success: false,
                                    message: that._friendlyErrorMessage(oPreparedResult.error.message) || "Could not load purchase-order details."
                                });
                            });
                            return;
                        }

                        aPreparedBySection = oPreparedResult && oPreparedResult.preparedBySection || [];

                        aPreparedBySection.forEach(function (oPreparedSection) {
                            var oSectionConfig = oPreparedSection.sectionConfig;

                            if (oPreparedSection.editorRow) {
                                aEditorRows.push(oPreparedSection.editorRow);
                            }

                            if (oPreparedSection.updates && oPreparedSection.updates.length) {
                                aUpdates = aUpdates.concat(oPreparedSection.updates);
                                return;
                            }

                            if (oPreparedSection.hasMatchingRecords === false) {
                                aMissingSectionResults.push({
                                    purchaseOrder: oPreparedSection.editorRow && oPreparedSection.editorRow.PurchaseOrder || "",
                                    entitySet: oSectionConfig.entitySet,
                                    recordLabel: "PurchaseOrder=" + (oPreparedSection.editorRow && oPreparedSection.editorRow.PurchaseOrder || ""),
                                    success: false,
                                    message: "No " + oSectionConfig.title.toLowerCase() + " records were found for this purchase order."
                                });
                            }
                        });
                    });

                    // Some SAP fields must travel together. The helper can add
                    // known dependent values from the loaded PO or stop the save
                    // with actionable row-level messages.
                    aUpdates = PurchaseOrderBulkEditHelper.augmentDependentChanges(aUpdates, aEditorRows);
                    aDependencyIssues = PurchaseOrderBulkEditHelper.findDependentChangeIssues(aUpdates, aEditorRows);

                    if (aDependencyIssues.length) {
                        that._uiModel().setProperty("/bulkEdit/draftedChanges", aAuditDraftedChanges);
                        that._uiModel().setProperty(
                            "/bulkEdit/results",
                            that._decorateUpdateResults(aDependencyIssues.concat(aMissingSectionResults))
                        );
                        that._setBulkEditMessage(
                            "Warning",
                            "Some queued changes need more required fields before they can be saved.",
                            true
                        );
                        return null;
                    }

                    if (!aUpdates.length) {
                        that._uiModel().setProperty("/bulkEdit/draftedChanges", aAuditDraftedChanges);
                        that._uiModel().setProperty("/bulkEdit/results", that._decorateUpdateResults(aMissingSectionResults));
                        that._setBulkEditMessage("Warning", "No matching records were found for the selected section.", true);
                        return null;
                    }

                    aUpdates = that._attachBulkEditChangeEntries(aUpdates, aEditorRows, sAuditUser);

                    that._setBulkEditMessage(
                        "Information",
                        "Applying " + aDraftedChanges.length + " field change" + (aDraftedChanges.length > 1 ? "s" : "") + " across " + aUpdates.length + " record" + (aUpdates.length > 1 ? "s" : "") + ".",
                        true
                    );

                    return PurchaseOrderUpdateService.updateRecords(that.getOwnerComponent(), aUpdates)
                        .then(function (oResult) {
                            oResult.results = (oResult.results || []).concat(aMissingSectionResults);
                            oResult.successCount = (oResult.results || []).filter(function (oEntry) {
                                return oEntry.success;
                            }).length;
                            oResult.errorCount = (oResult.results || []).filter(function (oEntry) {
                                return !oEntry.success;
                            }).length;
                            oResult.total = (oResult.results || []).length;
                            return oResult;
                        });
                })
                .then(function (oResult) {
                    var oHistoryRecord;

                    if (!oResult) {
                        return;
                    }

                    that._uiModel().setProperty("/bulkEdit/results", that._decorateUpdateResults(oResult.results));

                    oHistoryRecord = that._buildBulkEditHistoryRecord(
                        oResult,
                        aAuditDraftedChanges,
                        aDraftGroups.map(function (oGroup) {
                            return oGroup.sectionConfig.title;
                        }).join(", "),
                        sAuditUser
                    );

                    if (oHistoryRecord) {
                        UploadService.appendBulkEditHistory(oHistoryRecord);
                    }

                    if (oResult.errorCount) {
                        that._uiModel().setProperty("/bulkEdit/draftedChanges", aAuditDraftedChanges);
                        that._setBulkEditMessage(
                            "Warning",
                            oResult.successCount + " change" + (oResult.successCount === 1 ? "" : "s") + " saved and " + oResult.errorCount + " need" + (oResult.errorCount === 1 ? "s" : "") + " your attention.",
                            true
                        );
                    } else {
                        that._clearBulkEditSelection();
                        that._resetBulkEditForNextChange();
                        that._showTemporaryBulkEditMessage("Success", "All changes were saved successfully.", 3500);
                        that.onRefresh();
                    }
                })
                .catch(function (oError) {
                    that._clearBulkEditFeedbackTimer();
                    that._uiModel().setProperty("/bulkEdit/draftedChanges", aAuditDraftedChanges);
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
