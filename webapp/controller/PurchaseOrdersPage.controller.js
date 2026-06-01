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
                    selectedFieldKeys: [
                        "PurchaseOrder",
                        "Supplier",
                        "CompanyCode",
                        "PurchasingGroup",
                        "Plant",
                        "PurchaseOrderDate",
                        "PurchasingOrganization",
                        "PurchaseOrderType",
                        "CreatedByUser"
                    ],
                    activeFilters: this._initialActiveFilters(),
                    fixed: {
                        editingStatus: "",
                        supplier: "",
                        purchaseOrder: "",
                        purchasingGroup: "",
                        companyCode: "",
                        status: "",
                        material: "",
                        plant: "",
                        purchaseOrderDate: ""
                    }
                },
                sortKey: "changedDesc",
                pagination: {
                    rows: [],
                    pageIndex: 0,
                    pageNumber: 1,
                    pageSize: 20,
                    startRow: 0,
                    endRow: 0,
                    totalCount: 0,
                    hasPrevious: false,
                    hasNext: false,
                    loading: false
                },
                exportSelection: {
                    enabled: false,
                    exporting: false
                },
                bulkEdit: {
                    enabled: false,
                    editingActive: false,
                    dialogOpen: false,
                    tableMode: "None",
                    selectedCount: 0,
                    visibleCount: 0,
                    selectionLoading: false,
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
                    needsTargetRecords: false,
                    targetRecordInputVisible: false,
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

        _text: function (sKey, aArgs) {
            return this.getOwnerComponent().getText(sKey, aArgs);
        },

        formatBulkEditActiveFieldHint: function (oField) {
            return oField && oField.label ? this._text("bulkEditActiveFieldHint", [oField.label]) : "";
        },

        formatBulkEditQueuedCount: function (aChanges) {
            return this._text("bulkEditQueuedCount", [Array.isArray(aChanges) ? aChanges.length : 0]);
        },

        formatBulkEditGuidance: function (aChanges, bNeedsTargetRecords, oField, sSectionKey) {
            if (Array.isArray(aChanges) && aChanges.length > 0) {
                return this._text(bNeedsTargetRecords ? "bulkEditQueuedTargetRecords" : "bulkEditQueuedPurchaseOrders");
            }

            if (oField && oField.label) {
                return this._text("bulkEditAddFieldToQueue", [oField.label]);
            }

            if (sSectionKey) {
                return this._text(bNeedsTargetRecords ? "bulkEditSelectFieldAndTarget" : "bulkEditSelectFieldFirst");
            }

            return this._text("bulkEditSelectSection");
        },

        formatBulkEditResultStateText: function (bSuccess) {
            return this._text(bSuccess ? "bulkEditSaved" : "bulkEditNeedsReview");
        },

        _sectionTitle: function (sSectionKey, sFallbackTitle) {
            var oKeys = {
                header: "detailSectionHeader",
                items: "detailSectionItems",
                scheduleLines: "detailSectionScheduleLines",
                accountAssignments: "detailSectionAccountAssignments",
                poNotes: "detailSectionHeaderTexts",
                itemNotes: "detailSectionItemTexts"
            };

            return oKeys[sSectionKey] ? this._text(oKeys[sSectionKey]) : sFallbackTitle;
        },

        _fieldLabel: function (sProperty, sFallbackLabel) {
            var oKeys = {
                PurchaseOrder: "filterFieldPurchaseOrder",
                Supplier: "colSupplier",
                CompanyCode: "colCompanyCode",
                PurchasingGroup: "colPurchasingGroup",
                Plant: "colPlant",
                PurchaseOrderDate: "colPoDate",
                PurchasingOrganization: "colPurchasingOrganization",
                PurchaseOrderType: "colPoType",
                CreatedByUser: "colCreatedBy",
                PaymentTerms: "colPaymentTerms",
                IncotermsClassification: "colIncoterms",
                IncotermsLocation1: "colIncotermsLocation1",
                IncotermsLocation2: "colIncotermsLocation2",
                DocumentCurrency: "colDocumentCurrency",
                Material: "colMaterial",
                MaterialGroup: "colMaterialGroup",
                CreationDate: "colCreationDate",
                LastChangeDateTime: "colLastChanged"
            };
            var oFrenchLabels = {
                CashDiscount1Days: "Jours escompte 1",
                CashDiscount1Percent: "Pourcentage escompte 1",
                CashDiscount2Days: "Jours escompte 2",
                CashDiscount2Percent: "Pourcentage escompte 2",
                CorrespncExternalReference: "Référence externe de correspondance",
                CorrespncInternalReference: "Référence interne de correspondance",
                CreatedByUser: "Créé par",
                Customer: "Client",
                DownPaymentAmount: "Montant de l'acompte",
                DownPaymentDueDate: "Date d'échéance de l'acompte",
                DownPaymentPercentageOfTotAmt: "Pourcentage d'acompte",
                DownPaymentType: "Type d'acompte",
                ExchangeRate: "Taux de change",
                ExchangeRateIsFixed: "Taux de change fixe",
                IncotermsTransferLocation: "Lieu de transfert Incoterms",
                IncotermsVersion: "Version Incoterms",
                InvoicingParty: "Partie facturante",
                IsIntrastatReportingExcluded: "Exclu de la déclaration Intrastat",
                IsIntrastatReportingRelevant: "Pertinent pour la déclaration Intrastat",
                ItemNumberIntervalForSubItems: "Intervalle de numérotation des sous-postes",
                Language: "Langue",
                ManualSupplierAddressID: "ID adresse fournisseur manuelle",
                MsgOnGoodsReceiptIsRequested: "Message demandé à la réception marchandises",
                NetPaymentDays: "Jours net",
                PricingDocument: "Document de détermination du prix",
                PricingProcedure: "Procédure de prix",
                PurchaseContract: "Contrat d'achat",
                PurchaseOrderDeletionCode: "Code de suppression de commande",
                PurchaseOrderSubtype: "Sous-type de commande",
                PurchasingCollectiveNumber: "Numéro collectif d'achat",
                PurchasingCompletenessStatus: "Statut de complétude achat",
                PurchasingDocumentOrigin: "Origine du document d'achat",
                PurchasingDocumentProcessCode: "Code processus du document d'achat",
                PurchasingProcessingStatus: "Statut de traitement achat",
                PurchasingReleaseStrategy: "Stratégie de lancement achat",
                PurgAggrgdProdCmplncSuplrSts: "Statut fournisseur conformité produit agrégé",
                PurgAggrgdProdMarketabilitySts: "Statut commercialisation produit agrégé",
                PurgAggrgdSftyDataSheetStatus: "Statut fiche de sécurité agrégé",
                PurgProdCmplncTotDngrsGoodsSts: "Statut marchandises dangereuses conformité produit",
                PurgReasonForDocCancellation: "Motif d'annulation du document d'achat",
                PurgReleaseSequenceStatus: "Statut de séquence de lancement achat",
                QuotationSubmissionDate: "Date de soumission de l'offre",
                ReleaseCode: "Code de lancement",
                ReleaseIsNotCompleted: "Lancement non terminé",
                SupplierAddressID: "ID adresse fournisseur",
                SupplierPhoneNumber: "Téléphone fournisseur",
                SupplierQuotationExternalID: "ID externe de l'offre fournisseur",
                SupplierRespSalesPersonName: "Commercial responsable fournisseur",
                SupplyingPlant: "Division livrante",
                SupplyingSupplier: "Fournisseur livreur",
                TaxReturnCountry: "Pays de déclaration fiscale",
                ValidityEndDate: "Date de fin de validité",
                ValidityStartDate: "Date de début de validité",
                VATRegistrationCountry: "Pays d'immatriculation TVA"
            };
            var sLanguage = String(sap.ui.getCore().getConfiguration().getLanguage && sap.ui.getCore().getConfiguration().getLanguage() || "").toLowerCase();

            if (oKeys[sProperty]) {
                return this._text(oKeys[sProperty]);
            }

            if (sLanguage.indexOf("fr") === 0 && oFrenchLabels[sProperty]) {
                return oFrenchLabels[sProperty];
            }

            return sFallbackLabel || sProperty;
        },

        _initialActiveFilters: function () {
            return [
                { key: "PurchaseOrder", property: "PurchaseOrder", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "Supplier", property: "Supplier", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "CompanyCode", property: "CompanyCode", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "PurchasingGroup", property: "PurchasingGroup", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "Plant", property: "Plant", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "PurchaseOrderDate", property: "PurchaseOrderDate", type: "date", edmType: "Edm.Date", value: "", valueFrom: "", valueTo: "" },
                { key: "PurchasingOrganization", property: "PurchasingOrganization", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "PurchaseOrderType", property: "PurchaseOrderType", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" },
                { key: "CreatedByUser", property: "CreatedByUser", type: "text", edmType: "Edm.String", value: "", valueFrom: "", valueTo: "" }
            ].map(function (oFilter) {
                return Object.assign({}, oFilter, {
                    label: this._fieldLabel(oFilter.property),
                    isNumeric: this._isNumericEdmType(oFilter.edmType)
                });
            }.bind(this));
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
                label: this._fieldLabel("PurchaseOrder"),
                type: "text",
                edmType: "Edm.String",
                isNumeric: false
            }, {
                key: "Plant",
                property: "Plant",
                label: this._fieldLabel("Plant"),
                type: "text",
                edmType: "Edm.String",
                isNumeric: false
            }];

            aHeaderFields.forEach(function (oField) {
                if (!oField || !oField.property || oSeen[oField.property]) {
                    return;
                }

                oSeen[oField.property] = true;
                aFields.push({
                    key: oField.property,
                    property: oField.property,
                    label: this._fieldLabel(oField.property, oField.label || oField.property),
                    type: oField.type || "text",
                    edmType: oField.edmType || "Edm.String",
                    isNumeric: this._isNumericEdmType(oField.edmType || "Edm.String")
                });
            }.bind(this));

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

        _tableRowContext: function (oItem) {
            return oItem && (oItem.getBindingContext("purchaseOrders") || oItem.getBindingContext());
        },

        _tableRowObject: function (oItem) {
            var oContext = this._tableRowContext(oItem);

            return oContext && oContext.getObject && oContext.getObject();
        },

        _updateVisibleCount: function () {
            var iTotalCount = this._uiModel().getProperty("/pagination/totalCount");
            var iRenderedCount = this._table().getItems().length;

            this._uiModel().setProperty(
                "/bulkEdit/visibleCount",
                typeof iTotalCount === "number" && iTotalCount > 0 ? iTotalCount : iRenderedCount
            );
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
                        throw new Error(this._text("bulkEditNoFieldsAvailable"));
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
                    title: this._sectionTitle(oConfig.sectionKey, oConfig.title),
                    entitySet: oConfig.entitySet,
                    entityType: oConfig.entityType
                };
            }.bind(this));
        },

        _bulkEditSectionConfig: function (sSectionKey) {
            var oConfig = this._entityEditConfigs().find(function (oCandidate) {
                return oCandidate.sectionKey === sSectionKey;
            }) || null;

            return oConfig ? Object.assign({}, oConfig, {
                title: this._sectionTitle(oConfig.sectionKey, oConfig.title)
            }) : null;
        },

        _bulkEditFieldsForSection: function (sSectionKey) {
    var oSectionConfig = this._bulkEditSectionConfig(sSectionKey);
    var oFieldOptionsByKey = this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {};
    var aFields;

    // Fields that are never modifiable in SAP PO
    var oLockedHeaderFields = {
        PurchaseOrder: true,
        Supplier: true,
        PurchaseOrderType: true,
        CompanyCode: true,
        PurchasingOrganization: true,
        CreationDate: true,
        CreatedByUser: true,
        DocumentCurrency: true,
        PurchaseOrderDate: true
    };

    var oLockedItemFields = {
        PurchaseOrder: true,
        PurchaseOrderItem: true,
        AccountAssignmentCategory: true,
        Plant: true,
        ItemCategory: true
    };

    if (!oSectionConfig) {
        return [];
    }

    aFields = (this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {})[oSectionConfig.entityType] || [];

    // Filter out locked fields depending on section
    aFields = aFields.filter(function (oField) {
        if (sSectionKey === "header" || sSectionKey === "poNotes") {
            return !oLockedHeaderFields[oField.property];
        }
        if (sSectionKey === "items" || sSectionKey === "itemNotes" ||
            sSectionKey === "scheduleLines" || sSectionKey === "accountAssignments") {
            return !oLockedItemFields[oField.property];
        }
        return true;
    });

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
            return ["items", "scheduleLines", "accountAssignments", "itemNotes"].indexOf(sSectionKey) > -1;
        },

        _setBulkEditTargetRecordState: function () {
            var sSectionKey = this._uiModel().getProperty("/bulkEdit/activeSectionKey");
            var bNeedsRecordSelection = this._sectionNeedsRecordSelection(sSectionKey);

            this._uiModel().setProperty("/bulkEdit/needsTargetRecords", bNeedsRecordSelection);
            this._uiModel().setProperty("/bulkEdit/targetRecordInputVisible", bNeedsRecordSelection);
        },

        _recordOptionForEditorRecord: function (oRecord) {
            return {
                key: oRecord.recordId,
                text: (oRecord.purchaseOrder ? oRecord.purchaseOrder + " · " : "") + (oRecord.subtitle || oRecord.title || oRecord.recordId),
                additionalText: oRecord.title || ""
            };
        },

        _itemTargetRecordId: function (oRecord) {
            var oKeys = ((oRecord && oRecord.fields || [])[0] && (oRecord.fields || [])[0].keys) || {};

            if (!oKeys.PurchaseOrder || !oKeys.PurchaseOrderItem) {
                return oRecord && oRecord.recordId || "";
            }

            return "PurchaseOrderItem::PurchaseOrder=" + oKeys.PurchaseOrder + "|PurchaseOrderItem=" + oKeys.PurchaseOrderItem;
        },

        _targetRecordsForSection: function (oEditorRow, sSectionKey) {
            var sTargetSectionKey = sSectionKey === "itemNotes" ? "items" : sSectionKey;
            var oSection = (oEditorRow.sections || []).find(function (oSectionEntry) {
                return oSectionEntry.key === sTargetSectionKey;
            });

            return oSection && oSection.records ? oSection.records : [];
        },

        _draftValueByProperty: function (aDraftedChanges) {
            return (aDraftedChanges || []).reduce(function (oMap, oDraft) {
                oMap[oDraft.property] = oDraft.value;
                return oMap;
            }, {});
        },

        _fieldValueFromRecord: function (oRecord, sProperty) {
            var oField = (oRecord && oRecord.fields || []).find(function (oFieldEntry) {
                return oFieldEntry.property === sProperty;
            });

            return oField ? oField.value : "";
        },

        _keysFromEditorRecord: function (oRecord) {
            return ((oRecord && oRecord.fields || [])[0] && (oRecord.fields || [])[0].keys) || {};
        },

        _itemKeyFromKeys: function (oKeys) {
            return (oKeys.PurchaseOrder || "") + "::" + (oKeys.PurchaseOrderItem || "");
        },

        _targetRecordsForDraftSection: function (oEditorRow, sSectionKey) {
            var aChildRecords;
            var oItemsWithChildren;

            if (sSectionKey === "poNotes") {
                return this._targetRecordsForSection(oEditorRow, "header");
            }

            if (sSectionKey === "itemNotes") {
                return this._targetRecordsForSection(oEditorRow, "items");
            }

            if (sSectionKey === "scheduleLines" || sSectionKey === "accountAssignments") {
                aChildRecords = this._targetRecordsForSection(oEditorRow, sSectionKey);
                oItemsWithChildren = aChildRecords.reduce(function (oMap, oRecord) {
                    oMap[this._itemKeyFromKeys(this._keysFromEditorRecord(oRecord))] = true;
                    return oMap;
                }.bind(this), {});

                return aChildRecords.concat(this._targetRecordsForSection(oEditorRow, "items").filter(function (oItemRecord) {
                    return !oItemsWithChildren[this._itemKeyFromKeys(this._keysFromEditorRecord(oItemRecord))];
                }.bind(this)));
            }

            return this._targetRecordsForSection(oEditorRow, sSectionKey);
        },

        _uniqueRecordsById: function (aRecords) {
            var oSeen = {};

            return (aRecords || []).filter(function (oRecord) {
                if (!oRecord || !oRecord.recordId || oSeen[oRecord.recordId]) {
                    return false;
                }

                oSeen[oRecord.recordId] = true;
                return true;
            });
        },

        _noteRecordForTarget: function (oEditorRow, sSectionKey, oTargetKeys) {
            var oNoteSection = (oEditorRow.sections || []).find(function (oSectionEntry) {
                return oSectionEntry.key === sSectionKey;
            });

            return ((oNoteSection && oNoteSection.records) || []).find(function (oNoteRecord) {
                var oNoteKeys = ((oNoteRecord.fields || [])[0] && (oNoteRecord.fields || [])[0].keys) || {};

                if (sSectionKey === "poNotes") {
                    return oNoteKeys.PurchaseOrder === oTargetKeys.PurchaseOrder;
                }

                return oNoteKeys.PurchaseOrder === oTargetKeys.PurchaseOrder &&
                    oNoteKeys.PurchaseOrderItem === oTargetKeys.PurchaseOrderItem;
            }) || null;
        },

        // Header/item text edits still use the upload endpoint because that
        // endpoint already understands text-object keys and change-flag payloads.
        _recordUpdatesForUploadBackedSection: function (oPurchaseOrder, sSectionKey, aDraftedChanges, aSelectedRecordIds, oCatalogByType, oFieldOptionsByKey) {
            var oEditorRow = PurchaseOrderBulkEditHelper.buildEditorRow(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey);
            var aTargetRecords = this._uniqueRecordsById(this._targetRecordsForDraftSection(oEditorRow, sSectionKey));
            var oSelectedRecordIdMap = (aSelectedRecordIds || []).reduce(function (oMap, sRecordId) {
                oMap[sRecordId] = true;
                return oMap;
            }, {});
            var oDraftValues = this._draftValueByProperty(aDraftedChanges);
            var aUpdates = [];

            aTargetRecords.forEach(function (oTargetRecord) {
                var oTargetKeys = this._keysFromEditorRecord(oTargetRecord);
                var oExistingNote = this._noteRecordForTarget(oEditorRow, sSectionKey, oTargetKeys);
                var oChanges = {};
                var oKeys = Object.assign({}, oTargetKeys);
                var sParentItemRecordId = sSectionKey === "itemNotes" || sSectionKey === "scheduleLines" || sSectionKey === "accountAssignments" ?
                    this._itemTargetRecordId(oTargetRecord) :
                    oTargetRecord.recordId;
                var bTargetSelected = !!(oSelectedRecordIdMap[oTargetRecord.recordId] || oSelectedRecordIdMap[sParentItemRecordId]);

                if (this._sectionNeedsRecordSelection(sSectionKey) && !bTargetSelected) {
                    return;
                }

                (aDraftedChanges || []).forEach(function (oDraft) {
                    if (sSectionKey === "poNotes" || sSectionKey === "itemNotes") {
                        if (oDraft.property === "TextObjectType" || oDraft.property === "Language") {
                            oKeys[oDraft.property] = oDraft.value;
                            return;
                        }
                    }

                    oChanges[oDraft.property] = oDraft.value;
                });

                if ((sSectionKey === "poNotes" || sSectionKey === "itemNotes") && !Object.prototype.hasOwnProperty.call(oChanges, "PlainLongText")) {
                    oChanges.PlainLongText = this._fieldValueFromRecord(oExistingNote, "PlainLongText");
                }

                if (sSectionKey === "poNotes" || sSectionKey === "itemNotes") {
                    oKeys.TextObjectType = oKeys.TextObjectType || this._fieldValueFromRecord(oExistingNote, "TextObjectType") || (sSectionKey === "poNotes" ? "F01" : "F02");
                    oKeys.Language = oKeys.Language || this._fieldValueFromRecord(oExistingNote, "Language") || "EN";
                }

                if (!Object.keys(oChanges).length) {
                    return;
                }

                aUpdates.push({
                    purchaseOrder: oKeys.PurchaseOrder,
                    entitySet: this._bulkEditSectionConfig(sSectionKey).entitySet,
                    keys: oKeys,
                    changes: oChanges,
                    userChanges: Object.assign({}, oChanges),
                    originalRow: this._uploadRowFromEditorRecord(oTargetRecord),
                    useUploadService: true
                });
            }.bind(this));

            return {
                updates: aUpdates,
                editorRow: oEditorRow,
                hasMatchingRecords: aUpdates.length > 0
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
            this._setBulkEditTargetRecordState();
        },

        _resetBulkEditRecordSelection: function () {
            this._uiModel().setProperty("/bulkEdit/availableRecords", []);
            this._uiModel().setProperty("/bulkEdit/selectedRecordIds", []);
            this._uiModel().setProperty("/bulkEdit/recordOptionsBusy", false);
            this._setBulkEditTargetRecordState();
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

                        return that._uniqueRecordsById(that._targetRecordsForDraftSection(oEditorRow, sSectionKey));
                    })
                    .catch(function () {
                        return [];
                    });
            })).then(function (aRecordGroups) {
                var aRecords = [].concat.apply([], aRecordGroups);

                if (that._uiModel().getProperty("/bulkEdit/activeSectionKey") !== sSectionKey) {
                    return [];
                }

                that._setAvailableRecordOptions(aRecords, true);
                return aRecords;
            }).finally(function () {
                that._uiModel().setProperty("/bulkEdit/recordOptionsBusy", false);
            });
        },

        // Converts one loaded PO plus queued draft changes into record-level
        // updates for the currently selected bulk-edit section.
        _recordUpdatesForSection: function (oPurchaseOrder, sSectionKey, aDraftedChanges, aSelectedRecordIds) {
            // Converts one selected PO into record-level PATCH plans. A plan can
            // contain multiple queued values for the same entity record.
            var oCatalogByType = this._uiModel().getProperty("/bulkEdit/fieldCatalogByType") || {};
            var oFieldOptionsByKey = this._uiModel().getProperty("/bulkEdit/fieldOptionsByKey") || {};
            var oSectionConfig = this._bulkEditSectionConfig(sSectionKey);
            var oCatalogFieldMap = ((oCatalogByType || {})[oSectionConfig && oSectionConfig.entityType] || []).reduce(function (oMap, oField) {
                oMap[oField.property] = oField;
                return oMap;
            }, {});
            var oEditorRow = PurchaseOrderBulkEditHelper.buildEditorRow(oPurchaseOrder, oCatalogByType, oFieldOptionsByKey);
            var oSection = (oEditorRow.sections || []).find(function (oSectionEntry) {
                return oSectionEntry.key === sSectionKey;
            });
            var aUpdates = [];
            var oSelectedRecordIdMap = (aSelectedRecordIds || []).reduce(function (oMap, sRecordId) {
                oMap[sRecordId] = true;
                return oMap;
            }, {});
            var bFilterBySelectedRecordIds = this._sectionNeedsRecordSelection(sSectionKey);

            if (["header", "items", "scheduleLines", "accountAssignments", "poNotes", "itemNotes"].indexOf(sSectionKey) > -1) {
                return this._recordUpdatesForUploadBackedSection(oPurchaseOrder, sSectionKey, aDraftedChanges, aSelectedRecordIds, oCatalogByType, oFieldOptionsByKey);
            }

            if (!oSection) {
                return {
                    updates: [],
                    editorRow: oEditorRow,
                    hasMatchingRecords: false
                };
            }

            (oSection.records || []).forEach(function (oRecord) {
                var oChanges = {};
                var sTargetRecordId = sSectionKey === "itemNotes" ? this._itemTargetRecordId(oRecord) : oRecord.recordId;

                if (bFilterBySelectedRecordIds && !oSelectedRecordIdMap[sTargetRecordId]) {
                    return;
                }

                (aDraftedChanges || []).forEach(function (oDraft) {
                    var oField = (oRecord.fields || []).find(function (oFieldEntry) {
                        return oFieldEntry.property === oDraft.property;
                    }) || oCatalogFieldMap[oDraft.property];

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
                    changes: oChanges,
                    userChanges: Object.assign({}, oChanges)
                });
            }.bind(this));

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
            } else {
                this._resetBulkEditRecordSelection();
            }
        },

        _draftedChanges: function () {
            return this._uiModel().getProperty("/bulkEdit/draftedChanges") || [];
        },

        _formatDraftValueForDisplay: function (vValue, sType) {
            if (vValue === undefined || vValue === null || vValue === "") {
                return this._text("bulkEditBlankValue");
            }

            if (sType === "boolean") {
                return this._text(vValue ? "booleanTrue" : "booleanFalse");
            }

            return String(vValue);
        },

        _currentUserText: function () {
            try {
                if (sap.ushell && sap.ushell.Container && sap.ushell.Container.getUser) {
                    return sap.ushell.Container.getUser().getFullName() ||
                        sap.ushell.Container.getUser().getId() ||
                        this._text("currentUser");
                }
            } catch (oError) {
                // Fall through to browser/user-agent fallback below.
            }

            return this._text("currentUser");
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
                var oAuditedChanges = oUpdate.userChanges || oUpdate.changes || {};
                var aChangeEntries = Object.keys(oAuditedChanges).map(function (sProperty) {
                    var oField = oFieldsByProperty[sProperty] || {};

                    return {
                        field: sProperty,
                        label: oField.label || sProperty,
                        oldValue: oField.value,
                        newValue: oAuditedChanges[sProperty],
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

        _snakeCasePayloadKey: function (sProperty) {
            return String(sProperty || "")
                .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
                .replace(/[^A-Za-z0-9]+/g, "_")
                .replace(/^_+|_+$/g, "")
                .toLowerCase();
        },

        _canonicalUploadPayloadKey: function (sProperty) {
            var sKey = this._snakeCasePayloadKey(sProperty);
            var oAliases = {
                item_number: "purchase_order_item",
                quantity: "order_quantity",
                uo_m: "purchase_order_quantity_unit",
                uom: "purchase_order_quantity_unit",
                net_price: "net_price_amount",
                price: "net_price_amount",
                price_unit: "net_price_quantity",
                net_price_unit: "net_price_quantity",
                order_price_unit: "order_price_unit",
                supplier_resp_sales_person_name: "supp_resp_sales_person_name",
                vatregistration_country: "vat_registration_country",
                purchasing_document_deletion_code: "purch_doc_deletion_code",
                purchasing_item_is_free_of_charge: "purch_item_is_free_of_charge",
                down_payment_pct_of_tot_amt: "down_payment_percentage_of_tot_amt",
                overdeliv_tolrtd_lmt_ratio_pct: "overdeliv_tolrtd_lmt_ratio_in_pct",
                overdlv_tolrtd_lmt_ratio_pct: "overdeliv_tolrtd_lmt_ratio_in_pct",
                underdeliv_tolrtd_lmt_ratio_pct: "underdeliv_tolrtd_lmt_ratio_in_pct",
                underdlv_tolrtd_lmt_ratio_pct: "underdeliv_tolrtd_lmt_ratio_in_pct",
                underdlv_tolrtd_lmt_ratio_in_pct: "underdeliv_tolrtd_lmt_ratio_in_pct",
                multiple_acct_assgmt_distribution: "multi_acct_assgmt_distribution"
            };

            return oAliases[sKey] || sKey;
        },

        _uploadRowFromEditorRecord: function (oRecord) {
            return (oRecord.fields || []).reduce(function (oRow, oField) {
                oRow[this._canonicalUploadPayloadKey(oField.property)] = oField.value;
                return oRow;
            }.bind(this), {});
        },

        _applyChangesToUploadRow: function (oRow, oChanges) {
            Object.keys(oChanges || {}).forEach(function (sProperty) {
                oRow[this._canonicalUploadPayloadKey(sProperty)] = oChanges[sProperty];
            }.bind(this));

            return oRow;
        },

        _ensureUploadHeaderRow: function (oPayload, oHeaderSeen, oKeys, iIndex) {
            if (!oKeys.PurchaseOrder || oHeaderSeen[oKeys.PurchaseOrder]) {
                return;
            }

            oHeaderSeen[oKeys.PurchaseOrder] = true;
            oPayload.headers.push({
                purchase_order: oKeys.PurchaseOrder,
                source_sheet: "Bulk Edit",
                source_line: String(iIndex + 1),
                source_item: ""
            });
        },

        _ensureUploadItemRow: function (oPayload, oItemSeen, oKeys, iIndex) {
            var sItemKey = oKeys.PurchaseOrder + "::" + oKeys.PurchaseOrderItem;

            if (!oKeys.PurchaseOrder || !oKeys.PurchaseOrderItem || oItemSeen[sItemKey]) {
                return;
            }

            oItemSeen[sItemKey] = true;
            oPayload.items.push({
                purchase_order: oKeys.PurchaseOrder,
                purchase_order_item: oKeys.PurchaseOrderItem,
                source_sheet: "Bulk Edit",
                source_line: String(iIndex + 1),
                source_item: oKeys.PurchaseOrderItem
            });
        },

        _uploadRowForBulkUpdate: function (oPayload, oUpdate, iIndex, oSeen) {
            var oKeys = oUpdate.keys || {};
            var oBase = Object.assign({}, oUpdate.originalRow || {}, {
                purchase_order: oKeys.PurchaseOrder,
                source_sheet: "Bulk Edit",
                source_line: String(iIndex + 1),
                source_item: oKeys.PurchaseOrderItem || ""
            });

            oBase.__originalRow = Object.assign({}, oUpdate.originalRow || {}, {
                purchase_order: oKeys.PurchaseOrder,
                purchase_order_item: oKeys.PurchaseOrderItem || "",
                source_sheet: "Bulk Edit",
                source_line: String(iIndex + 1),
                source_item: oKeys.PurchaseOrderItem || ""
            });

            if (oUpdate.entitySet === "PurchaseOrder") {
                oPayload.headers.push(this._applyChangesToUploadRow(oBase, oUpdate.changes));
                return;
            }

            if (oUpdate.entitySet === "PurchaseOrderItem") {
                this._ensureUploadHeaderRow(oPayload, oSeen.headers, oKeys, iIndex);
                oPayload.items.push(this._applyChangesToUploadRow(Object.assign(oBase, {
                    purchase_order_item: oKeys.PurchaseOrderItem
                }), oUpdate.changes));
                return;
            }

            if (oUpdate.entitySet === "PurchaseOrderScheduleLine") {
                this._ensureUploadHeaderRow(oPayload, oSeen.headers, oKeys, iIndex);
                this._ensureUploadItemRow(oPayload, oSeen.items, oKeys, iIndex);
                oPayload.schedule_lines.push(this._applyChangesToUploadRow(Object.assign(oBase, {
                    purchase_order_item: oKeys.PurchaseOrderItem,
                    schedule_line: oKeys.ScheduleLine || "0001"
                }), oUpdate.changes));
                return;
            }

            if (oUpdate.entitySet === "PurchaseOrderAccountAssignment") {
                this._ensureUploadHeaderRow(oPayload, oSeen.headers, oKeys, iIndex);
                this._ensureUploadItemRow(oPayload, oSeen.items, oKeys, iIndex);
                oPayload.account_assign.push(this._applyChangesToUploadRow(Object.assign(oBase, {
                    purchase_order_item: oKeys.PurchaseOrderItem,
                    account_assignment_number: oKeys.AccountAssignmentNumber || "01"
                }), oUpdate.changes));
                return;
            }

            if (oUpdate.entitySet === "PurchaseOrderNote") {
                this._ensureUploadHeaderRow(oPayload, oSeen.headers, oKeys, iIndex);
                oPayload.po_notes.push(this._applyChangesToUploadRow(Object.assign(oBase, {
                    text_object_type: oKeys.TextObjectType || "F01",
                    language: oKeys.Language || "EN",
                    TextObjectType: oKeys.TextObjectType || "F01",
                    Language: oKeys.Language || "EN"
                }), oUpdate.changes));
                return;
            }

            if (oUpdate.entitySet === "PurchaseOrderItemNote") {
                this._ensureUploadHeaderRow(oPayload, oSeen.headers, oKeys, iIndex);
                this._ensureUploadItemRow(oPayload, oSeen.items, oKeys, iIndex);
                oPayload.item_notes.push(this._applyChangesToUploadRow(Object.assign(oBase, {
                    purchase_order_item: oKeys.PurchaseOrderItem,
                    text_object_type: oKeys.TextObjectType || "F02",
                    language: oKeys.Language || "EN",
                    TextObjectType: oKeys.TextObjectType || "F02",
                    Language: oKeys.Language || "EN"
                }), oUpdate.changes));
            }
        },

        // Converts upload-backed bulk-edit updates into the flat section arrays
        // expected by UploadService.uploadPurchaseOrders().
        _uploadBulkEditUpdates: function (aUpdates) {
            var oPayload = {
                headers: [],
                items: [],
                schedule_lines: [],
                account_assign: [],
                po_notes: [],
                item_notes: []
            };
            var oSeen = {
                headers: {},
                items: {}
            };

            (aUpdates || []).forEach(function (oUpdate, iIndex) {
                if (!oUpdate.useUploadService) {
                    return;
                }

                this._uploadRowForBulkUpdate(oPayload, oUpdate, iIndex, oSeen);
            }.bind(this));

            return UploadService.uploadPurchaseOrders(oPayload, "Bulk edit").then(function (oUploadResult) {
                var aUploadResults = oUploadResult.results || [];
                var oFirstError = aUploadResults.find(function (oEntry) {
                    return !oEntry.success;
                }) || aUploadResults[0] || {};
                var iErrorCount = oUploadResult.totalErrors || (oUploadResult.results || []).filter(function (oEntry) {
                    return !oEntry.success;
                }).length;
                var bSuccess = !(iErrorCount > 0);

                return (aUpdates || []).map(function (oUpdate) {
                    var sPurchaseOrder = oUpdate.purchaseOrder || (oUpdate.keys || {}).PurchaseOrder || "";
                    var oMatchingResult = aUploadResults.find(function (oEntry) {
                        return (oEntry.poInput || oEntry.purchaseOrderInput || "") === sPurchaseOrder;
                    }) || oFirstError;
                    var sMessage = oMatchingResult.userMessage || oMatchingResult.message || "";

                    return {
                        purchaseOrder: sPurchaseOrder,
                        entitySet: oUpdate.entitySet,
                        recordLabel: Object.keys(oUpdate.keys || {}).map(function (sKey) {
                            return sKey + "=" + oUpdate.keys[sKey];
                        }).join(", "),
                        success: bSuccess,
                        message: bSuccess ? "Updated successfully." : (sMessage || "Could not save bulk edit value."),
                        changeEntries: bSuccess ? (oUpdate.changeEntries || []) : []
                    };
                });
            }).catch(function (oError) {
                return (aUpdates || []).map(function (oUpdate) {
                    return {
                        purchaseOrder: oUpdate.purchaseOrder || (oUpdate.keys || {}).PurchaseOrder || "",
                        entitySet: oUpdate.entitySet,
                        recordLabel: Object.keys(oUpdate.keys || {}).map(function (sKey) {
                            return sKey + "=" + oUpdate.keys[sKey];
                        }).join(", "),
                        success: false,
                        message: oError.message || "Could not save bulk edit value."
                    };
                });
            });
        },

        // Dispatches bulk-edit updates to the correct backend: OData PATCH for
        // normal entities and the upload endpoint for text sections.
        _saveBulkEditUpdates: function (aUpdates) {
            var aPatchUpdates = (aUpdates || []).filter(function (oUpdate) {
                return !oUpdate.useUploadService;
            });
            var aUploadUpdates = (aUpdates || []).filter(function (oUpdate) {
                return !!oUpdate.useUploadService;
            });
            var aRequests = [];

            if (aPatchUpdates.length) {
                aRequests.push(PurchaseOrderUpdateService.updateRecords(this.getOwnerComponent(), aPatchUpdates).then(function (oResult) {
                    return oResult.results || [];
                }));
            }

            if (aUploadUpdates.length) {
                aRequests.push(this._uploadBulkEditUpdates(aUploadUpdates));
            }

            return Promise.all(aRequests).then(function (aResultGroups) {
                var aResults = [].concat.apply([], aResultGroups);

                return {
                    total: aResults.length,
                    successCount: aResults.filter(function (oEntry) {
                        return oEntry.success;
                    }).length,
                    errorCount: aResults.filter(function (oEntry) {
                        return !oEntry.success;
                    }).length,
                    results: aResults
                };
            });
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
                this._setBulkEditMessage("Warning", this._text("bulkEditSelectFieldFirst"), true);
                return;
            }

            vValue = this._normalizeDraftValueByType(
                this._uiModel().getProperty("/bulkEdit/activeValue"),
                oSelectedField.edmType
            );

            this._upsertDraftedChange(oSelectedField, vValue);
            this._setBulkEditMessage("Information", this._text("bulkEditFieldQueued", [oSelectedField.label]), true);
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
                aDraftedChanges.length ? this._text("bulkEditChangeRemoved") : this._text("bulkEditAddFieldToApply"),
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
                this._setBulkEditMessage("Warning", this._text("bulkEditSwitchSection"), true);
                return;
            }

            this._setBulkEditFieldSelection(oDraft.property);
            this._uiModel().setProperty("/bulkEdit/activeValue", oDraft.value);
            this._setBulkEditMessage("Information", this._text("bulkEditFieldLoaded", [oDraft.label]), true);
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

            aVisibleRows = oTable.getItems().map(this._tableRowObject.bind(this)).filter(Boolean);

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
                var oRow = this._tableRowObject(oItem);

                if (!oRow || !oRow.PurchaseOrder) {
                    return;
                }

                if (oSelectedMap[oRow.PurchaseOrder]) {
                    oRowsByPurchaseOrder[oRow.PurchaseOrder] = Object.assign({}, oRow);
                } else {
                    delete oRowsByPurchaseOrder[oRow.PurchaseOrder];
                }
            }.bind(this));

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
                var oRow = this._tableRowObject(oItem);
                var bShouldBeSelected = !!(oRow && oRow.PurchaseOrder && oSelectedMap[oRow.PurchaseOrder]);

                oTable.setSelectedItem(oItem, bShouldBeSelected);
            }.bind(this));
        },

        _contextObject: function (oContext) {
            if (!oContext) {
                return Promise.resolve(null);
            }

            if (oContext.requestObject) {
                return oContext.requestObject().catch(function () {
                    return null;
                });
            }

            return Promise.resolve(oContext.getObject && oContext.getObject() || null);
        },

        _rowsFromContexts: function (aContexts) {
            return Promise.all((aContexts || []).map(this._contextObject.bind(this))).then(function (aRows) {
                return (aRows || []).filter(function (oRow) {
                    return !!(oRow && oRow.PurchaseOrder);
                });
            });
        },

        _loadedTableRows: function () {
            return Promise.resolve(this._table().getItems().map(this._tableRowObject.bind(this)).filter(Boolean));
        },

        // Growing tables only render part of the result set. Bulk "select
        // filtered" asks the binding for all currently filtered contexts.
        _requestAllFilteredRows: function () {
            var oBinding = this._purchaseOrderListBinding || this._createPurchaseOrderListBinding();
            var iPageSize = 100;
            var aContexts = [];
            var that = this;

            if (!oBinding || !oBinding.requestContexts) {
                return this._loadedTableRows();
            }

            function requestNext(iStart) {
                return oBinding.requestContexts(iStart, iPageSize).then(function (aChunk) {
                    var iKnownLength;

                    aChunk = aChunk || [];
                    aContexts = aContexts.concat(aChunk);

                    if (aChunk.length < iPageSize) {
                        return aContexts;
                    }

                    iKnownLength = oBinding.getLength && oBinding.getLength();
                    if (oBinding.isLengthFinal && oBinding.isLengthFinal() && typeof iKnownLength === "number" && iStart + aChunk.length >= iKnownLength) {
                        return aContexts;
                    }

                    return requestNext(iStart + aChunk.length);
                });
            }

            return requestNext(0).then(function (aAllContexts) {
                return that._rowsFromContexts(aAllContexts);
            });
        },

        _purchaseOrderContextPath: function (sPurchaseOrder) {
            return "/PurchaseOrder(PurchaseOrder='" + String(sPurchaseOrder || "").replace(/'/g, "''") + "')";
        },

        _requestPurchaseOrderExportDetails: function (oRow) {
            var sPurchaseOrder = oRow && oRow.PurchaseOrder;
            var oModel = this.getOwnerComponent().getModel();

            if (!sPurchaseOrder || !oModel || !oModel.bindContext) {
                return Promise.resolve(oRow);
            }

            return oModel.bindContext(this._purchaseOrderContextPath(sPurchaseOrder), null, {
                "$expand": "_PurchaseOrderItem($expand=_PurchaseOrderScheduleLineTP,_PurOrdAccountAssignment,_PurchaseOrderItemNote),_PurchaseOrderNote,_SupplierAddress"
            }).requestObject().catch(function () {
                return oRow;
            });
        },

        _selectedRowsForTemplateExport: function () {
            var aSelectedRows = this._selectedRows();

            return Promise.all(aSelectedRows.map(this._requestPurchaseOrderExportDetails.bind(this))).then(function (aRows) {
                return (aRows || []).filter(function (oRow) {
                    return !!(oRow && oRow.PurchaseOrder);
                });
            });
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
                    that._setBulkEditMessage("Error", that._text("bulkEditPrepareError"), true);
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
        },

        // Builds server-side OData filters from quick search, fixed filters,
        // and adaptive filter chips. DateTimeOffset values are expanded to a
        // full UTC day range so date pickers behave as users expect.
        _buildFilters: function () {
            var aFilters = [];
            var sSearchQuery = String(this._uiModel().getProperty("/filters/searchQuery") || "").trim();
            var oFixed = this._uiModel().getProperty("/filters/fixed") || {};
            var oDateFilter;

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

            if (oFixed.purchaseOrder) {
                aFilters.push(new Filter("PurchaseOrder", FilterOperator.Contains, oFixed.purchaseOrder));
            }

            if (oFixed.supplier) {
                aFilters.push(new Filter("Supplier", FilterOperator.Contains, oFixed.supplier));
            }

            if (oFixed.companyCode) {
                aFilters.push(new Filter("CompanyCode", FilterOperator.EQ, oFixed.companyCode));
            }

            if (oFixed.purchasingGroup) {
                aFilters.push(new Filter("PurchasingGroup", FilterOperator.EQ, oFixed.purchasingGroup));
            }

            if (oFixed.plant) {
                aFilters.push(new Filter("Plant", FilterOperator.EQ, oFixed.plant));
            }

            if (oFixed.status) {
                aFilters.push(new Filter("PurchasingProcessingStatus", FilterOperator.EQ, oFixed.status));
            }

            if (oFixed.purchaseOrderDate) {
                oDateFilter = this._dateTimeOffsetDayFilter("PurchaseOrderDate", oFixed.purchaseOrderDate);

                if (oDateFilter) {
                    aFilters.push(oDateFilter);
                }
            }

            (this._uiModel().getProperty("/filters/activeFilters") || []).forEach(function (oActiveFilter) {
                var sValue = this._normalizedFilterValue(oActiveFilter.value);
                var vFilterValue = this._typedFilterValue(oActiveFilter, sValue);
                var sFromValue;
                var sToValue;
                var vFromValue;
                var vToValue;
                var vSwapValue;
                var aRangeFilters;
                var oDateTimeFilter;

                if (!oActiveFilter.property) {
                    return;
                }

                if (oActiveFilter.isNumeric || this._isNumericEdmType(oActiveFilter.edmType)) {
                    sFromValue = this._normalizedFilterValue(oActiveFilter.valueFrom);
                    sToValue = this._normalizedFilterValue(oActiveFilter.valueTo);

                    if (!sFromValue && !sToValue) {
                        return;
                    }

                    vFromValue = sFromValue ? this._typedFilterValue(oActiveFilter, sFromValue) : null;
                    vToValue = sToValue ? this._typedFilterValue(oActiveFilter, sToValue) : null;

                    if ((sFromValue && vFromValue === null) || (sToValue && vToValue === null)) {
                        return;
                    }

                    if (sFromValue && sToValue && vFromValue > vToValue) {
                        vSwapValue = vFromValue;
                        vFromValue = vToValue;
                        vToValue = vSwapValue;
                    }

                    aRangeFilters = [];

                    if (sFromValue) {
                        aRangeFilters.push(new Filter(oActiveFilter.property, FilterOperator.GE, vFromValue));
                    }

                    if (sToValue) {
                        aRangeFilters.push(new Filter(oActiveFilter.property, FilterOperator.LE, vToValue));
                    }

                    if (aRangeFilters.length === 1) {
                        aFilters.push(aRangeFilters[0]);
                    } else if (aRangeFilters.length > 1) {
                        aFilters.push(new Filter({
                            filters: aRangeFilters,
                            and: true
                        }));
                    }

                    return;
                }

                if (!sValue) {
                    return;
                }

                if (vFilterValue === null) {
                    return;
                }

                if (oActiveFilter.edmType === "Edm.DateTimeOffset") {
                    oDateTimeFilter = this._dateTimeOffsetDayFilter(oActiveFilter.property, vFilterValue);

                    if (oDateTimeFilter) {
                        aFilters.push(oDateTimeFilter);
                    }

                    return;
                }

                aFilters.push(new Filter(
                    oActiveFilter.property,
                    oActiveFilter.edmType === "Edm.String" ? FilterOperator.Contains : FilterOperator.EQ,
                    vFilterValue
                ));
            }.bind(this));

            return aFilters;
        },

        _isDateFilter: function (oActiveFilter) {
            return oActiveFilter && (oActiveFilter.edmType === "Edm.Date" || oActiveFilter.edmType === "Edm.DateTimeOffset" || oActiveFilter.type === "date");
        },

        _isNumericEdmType: function (sEdmType) {
            return [
                "Edm.Byte",
                "Edm.SByte",
                "Edm.Int16",
                "Edm.Int32",
                "Edm.Int64",
                "Edm.Decimal",
                "Edm.Double",
                "Edm.Single"
            ].indexOf(sEdmType) > -1;
        },

        _normalizedFilterValue: function (vValue) {
            return String(vValue === undefined || vValue === null ? "" : vValue).trim();
        },

        _typedFilterValue: function (oActiveFilter, sValue) {
            var sLowerValue = String(sValue || "").toLowerCase();
            var fNumber;

            if (oActiveFilter.edmType === "Edm.Boolean") {
                if (["true", "1", "yes", "y"].indexOf(sLowerValue) > -1) {
                    return true;
                }

                if (["false", "0", "no", "n"].indexOf(sLowerValue) > -1) {
                    return false;
                }

                return null;
            }

            if (this._isNumericEdmType(oActiveFilter.edmType)) {
                fNumber = Number(sValue);
                return Number.isFinite(fNumber) ? fNumber : null;
            }

            return sValue;
        },

        _dateTimeOffsetDayFilter: function (sProperty, sDateValue) {
            var oDate = new Date(sDateValue + "T00:00:00Z");
            var sNextDate;

            if (!sProperty || Number.isNaN(oDate.getTime())) {
                return null;
            }

            oDate.setUTCDate(oDate.getUTCDate() + 1);
            sNextDate = oDate.toISOString().slice(0, 10);

            return new Filter({
                filters: [
                    new Filter(sProperty, FilterOperator.GE, sDateValue + "T00:00:00Z"),
                    new Filter(sProperty, FilterOperator.LT, sNextDate + "T00:00:00Z")
                ],
                and: true
            });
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

        _createPurchaseOrderListBinding: function () {
            var oModel = this.getOwnerComponent().getModel();

            if (this._purchaseOrderListBinding && this._purchaseOrderListBinding.destroy) {
                this._purchaseOrderListBinding.destroy();
            }

            this._purchaseOrderListBinding = oModel.bindList(
                "/PurchaseOrder",
                null,
                this._buildSorters(),
                this._buildFilters()
            );

            return this._purchaseOrderListBinding;
        },

        _setPaginationState: function (oState) {
            var oPagination = Object.assign({}, this._uiModel().getProperty("/pagination") || {}, oState || {});

            this._uiModel().setProperty("/pagination", oPagination);
            this._updateVisibleCount();
        },

        _loadPurchaseOrderPage: function (iPageIndex) {
            var oBinding = this._createPurchaseOrderListBinding();
            var iPageSize = Number(this._uiModel().getProperty("/pagination/pageSize")) || 20;
            var iNextPageIndex = Math.max(0, Number(iPageIndex) || 0);
            var iStart = iNextPageIndex * iPageSize;
            var iRequestId = (this._purchaseOrderPageRequestId || 0) + 1;
            var that = this;

            this._purchaseOrderPageRequestId = iRequestId;
            this._setPaginationState({
                loading: true,
                pageIndex: iNextPageIndex,
                pageNumber: iNextPageIndex + 1
            });

            return oBinding.requestContexts(iStart, iPageSize + 1)
                .then(function (aContexts) {
                    var aPageContexts;
                    var bHasNext;
                    var iKnownLength;
                    var bLengthFinal;

                    if (that._purchaseOrderPageRequestId !== iRequestId) {
                        return null;
                    }

                    aContexts = aContexts || [];

                    if (!aContexts.length && iNextPageIndex > 0) {
                        return that._loadPurchaseOrderPage(iNextPageIndex - 1);
                    }

                    bHasNext = aContexts.length > iPageSize;
                    aPageContexts = aContexts.slice(0, iPageSize);
                    iKnownLength = oBinding.getLength && oBinding.getLength();
                    bLengthFinal = oBinding.isLengthFinal && oBinding.isLengthFinal();

                    return that._rowsFromContexts(aPageContexts).then(function (aRows) {
                        var iEnd = iStart + aRows.length;
                        var iTotal = bLengthFinal && typeof iKnownLength === "number" ?
                            iKnownLength :
                            iEnd + (bHasNext ? 1 : 0);

                        that._setPaginationState({
                            rows: aRows,
                            pageIndex: iNextPageIndex,
                            pageNumber: iNextPageIndex + 1,
                            pageSize: iPageSize,
                            startRow: aRows.length ? iStart + 1 : 0,
                            endRow: iEnd,
                            totalCount: iTotal,
                            hasPrevious: iNextPageIndex > 0,
                            hasNext: bHasNext,
                            loading: false
                        });
                        that._syncTableSelectionFromModel(that._table());
                        return aRows;
                    });
                })
                .catch(function () {
                    if (that._purchaseOrderPageRequestId === iRequestId) {
                        that._setPaginationState({
                            rows: [],
                            startRow: 0,
                            endRow: 0,
                            totalCount: 0,
                            hasPrevious: iNextPageIndex > 0,
                            hasNext: false,
                            loading: false
                        });
                        MessageToast.show(that._text("purchaseOrdersLoadError"));
                    }

                    return [];
                });
        },

        _applyListState: function () {
            return this._loadPurchaseOrderPage(0);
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
                    isNumeric: oConfig.isNumeric || this._isNumericEdmType(oConfig.edmType),
                    value: oCurrent.value || "",
                    valueFrom: oCurrent.valueFrom || "",
                    valueTo: oCurrent.valueTo || ""
                };
            }.bind(this)).filter(function (oFilter) {
                return !!oFilter.key;
            });

            this._uiModel().setProperty("/filters/selectedFieldKeys", aSelectedKeys || []);
            this._uiModel().setProperty("/filters/activeFilters", aActiveFilters);
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onTableFilterValueChange: function (oEvent) {
            // Filter live because bulk target records and Select Filtered Rows
            // depend on the table's current filtered result set.
            var oContext = oEvent && oEvent.getSource().getBindingContext("purchaseOrders");

            if (oContext) {
                this._uiModel().setProperty(
                    oContext.getPath() + "/value",
                    oEvent.getParameter("newValue") !== undefined ? oEvent.getParameter("newValue") : oEvent.getSource().getValue()
                );
            }

            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onTableFilterRangeValueChange: function (oEvent) {
            var oSource = oEvent && oEvent.getSource();
            var oContext = oSource && oSource.getBindingContext("purchaseOrders");
            var sRangeKey = oSource && oSource.data("rangeKey");

            if (oContext && sRangeKey) {
                this._uiModel().setProperty(
                    oContext.getPath() + "/" + sRangeKey,
                    oEvent.getParameter("newValue") !== undefined ? oEvent.getParameter("newValue") : oSource.getValue()
                );
            }

            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onPurchaseOrderSearch: function (oEvent) {
            this._uiModel().setProperty("/filters/searchQuery", oEvent.getParameter("newValue") || oEvent.getParameter("query") || "");
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onFixedFilterChange: function () {
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onSortChange: function () {
            this._applyListState();
        },

        onClearFilters: function () {
            var oFilters = this._uiModel().getProperty("/filters") || {};
            var oFixedFilters = oFilters.fixed || {};
            var oClearedFixedFilters = Object.keys(oFixedFilters).reduce(function (oCleared, sKey) {
                oCleared[sKey] = "";
                return oCleared;
            }, {});
            var aClearedActiveFilters = (oFilters.activeFilters || []).map(function (oFilter) {
                return Object.assign({}, oFilter, {
                    value: "",
                    valueFrom: "",
                    valueTo: ""
                });
            });

            this._uiModel().setProperty("/filters/searchQuery", "");
            this._uiModel().setProperty("/filters/fixed", oClearedFixedFilters);
            this._uiModel().setProperty("/filters/activeFilters", aClearedActiveFilters);
            this._applyListState();
            this._refreshBulkEditRecordOptions();
        },

        onOpenPurchaseOrder: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("purchaseOrders") || oEvent.getSource().getBindingContext();
            var oRow = oContext && oContext.getObject();

            this._navigateToPurchaseOrder(oRow && oRow.PurchaseOrder);
        },

        _navigateToPurchaseOrder: function (sPurchaseOrder) {
            if (!sPurchaseOrder) {
                return;
            }

            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: sPurchaseOrder
            });
        },

        onOpenAdaptFiltersDialog: function (oEvent) {
    var oPopover = this.byId("adaptFiltersPopover");
    oPopover.openBy(oEvent.getSource());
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
            return this._loadPurchaseOrderPage(this._uiModel().getProperty("/pagination/pageIndex") || 0);
        },

        onFirstPurchaseOrdersPage: function () {
            return this._loadPurchaseOrderPage(0);
        },

        onPreviousPurchaseOrdersPage: function () {
            return this._loadPurchaseOrderPage((this._uiModel().getProperty("/pagination/pageIndex") || 0) - 1);
        },

        onNextPurchaseOrdersPage: function () {
            return this._loadPurchaseOrderPage((this._uiModel().getProperty("/pagination/pageIndex") || 0) + 1);
        },

        onPurchaseOrdersPageSizeChange: function (oEvent) {
            var iPageSize = Number(oEvent.getParameter("selectedItem") && oEvent.getParameter("selectedItem").getKey() || oEvent.getSource().getSelectedKey()) || 20;

            this._uiModel().setProperty("/pagination/pageSize", iPageSize);
            return this._loadPurchaseOrderPage(0);
        },

        onTableUpdateFinished: function () {
            if (this._uiModel().getProperty("/bulkEdit/enabled") || this._uiModel().getProperty("/exportSelection/enabled")) {
                this._syncTableSelectionFromModel(this._table());
            }

            this._updateVisibleCount();
        },

        onToggleExportSelection: function () {
            var bEnabled = !this._uiModel().getProperty("/exportSelection/enabled");

            this._uiModel().setProperty("/exportSelection/enabled", bEnabled);

            if (!bEnabled) {
                this._clearBulkEditSelection();
                this._setBulkEditMessage("Information", "", false);
                return;
            }

            this._syncTableSelectionFromModel(this._table());
            this._updateVisibleCount();
            MessageToast.show(this._text("exportSelectionActiveToast"));
        },

        onExportSelectedPurchaseOrdersToTemplate: function () {
            var iSelectedCount = this._uiModel().getProperty("/bulkEdit/selectedCount");
            var that = this;

            if (!iSelectedCount) {
                MessageToast.show(this._text("exportSelectionNone"));
                return Promise.resolve();
            }

            this._uiModel().setProperty("/exportSelection/exporting", true);

            return this._selectedRowsForTemplateExport()
                .then(function (aPurchaseOrders) {
                    if (!aPurchaseOrders.length) {
                        MessageToast.show(that._text("exportSelectionNone"));
                        return null;
                    }

                    return UploadService.exportPurchaseOrdersAsTemplate(
                        aPurchaseOrders,
                        "Selected_Purchase_Orders_Template.xlsx",
                        sap.ui.getCore().getConfiguration().getLanguage()
                    ).then(function () {
                        MessageToast.show(that._text("exportSelectionStarted", [aPurchaseOrders.length]));
                    });
                })
                .catch(function (oError) {
                    MessageBox.error(oError && oError.message || that._text("exportSelectionError"));
                })
                .finally(function () {
                    that._uiModel().setProperty("/exportSelection/exporting", false);
                });
        },

        onToggleBulkEdit: function () {
            // Bulk edit turns the table into MultiSelect mode and prepares the
            // section/field catalog. Closing bulk edit clears drafts and
            // selections but intentionally keeps table filters intact.
            var bEnabled = !this._uiModel().getProperty("/bulkEdit/enabled");
            var that = this;

            this._uiModel().setProperty("/exportSelection/enabled", false);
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
                    MessageToast.show(that._text("bulkEditActiveToast"));
                    that._updateVisibleCount();
                });
        },

        onPurchaseOrderSelectionChange: function () {
            this._syncBulkSelectionFromTable(this._table());
            this._refreshBulkEditRecordOptions();
            this._setBulkEditMessage(
                "Information",
                this._uiModel().getProperty("/bulkEdit/selectedCount") > 0 ?
                    this._text("bulkEditSelectedOrders", [this._uiModel().getProperty("/bulkEdit/selectedCount")]) :
                    "",
                this._uiModel().getProperty("/bulkEdit/selectedCount") > 0
            );
        },

        onSelectVisiblePurchaseOrders: function () {
            var oTable = this._table();
            var that = this;

            this._uiModel().setProperty("/bulkEdit/selectionLoading", true);
            this._setBulkEditMessage("Information", this._text("bulkEditLoadingAll"), true);

            return this._requestAllFilteredRows()
                .then(function (aRows) {
                    var oSelectedMap = {};
                    var aSelectedRows = [];

                    (aRows || []).forEach(function (oRow) {
                        if (!oRow || !oRow.PurchaseOrder || oSelectedMap[oRow.PurchaseOrder]) {
                            return;
                        }

                        oSelectedMap[oRow.PurchaseOrder] = true;
                        aSelectedRows.push(Object.assign({}, oRow));
                    });

                    that._setBulkSelectionState(oSelectedMap, aSelectedRows);
                    that._syncTableSelectionFromModel(oTable);
                    that._refreshBulkEditRecordOptions();
                    that._updateVisibleCount();
                    that._setBulkEditMessage(
                        "Information",
                        that._text("bulkEditFilteredReady", [aSelectedRows.length]),
                        true
                    );
                })
                .catch(function () {
                    that._setBulkEditMessage("Error", that._text("bulkEditLoadAllError"), true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/bulkEdit/selectionLoading", false);
                });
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
                    this._text("bulkEditDiscardPrepared"),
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

        // Main save orchestrator for bulk edit: validate drafts, load selected
        // POs, build update plans, add dependencies, save, decorate results,
        // append history, and decide whether drafts can be cleared.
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
                this._setBulkEditMessage("Warning", this._text("bulkEditSelectOnePo"), true);
                return;
            }

            if (!aDraftedChanges.length) {
                this._setBulkEditMessage("Warning", this._text("bulkEditAddFieldBeforeSave"), true);
                return;
            }

            if (!aDraftGroups.length) {
                this._setBulkEditMessage("Warning", this._text("bulkEditSelectSectionAndField"), true);
                return;
            }

            if (aDraftGroups.some(function (oGroup) {
                return this._sectionNeedsRecordSelection(oGroup.sectionKey);
            }.bind(this)) && (this._uiModel().getProperty("/bulkEdit/availableRecords") || []).length > 0 && !aSelectedRecordIds.length) {
                this._setBulkEditMessage("Warning", this._text("bulkEditSelectTargetRecord"), true);
                return;
            }

            this._uiModel().setProperty("/bulkEdit/saving", true);
            this._uiModel().setProperty("/bulkEdit/results", []);
            this._setBulkEditMessage(
                "Information",
                this._text("bulkEditPreparing", [aDraftedChanges.length, aSelectedRows.length]),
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
                                    message: that._friendlyErrorMessage(oPreparedResult.error.message) || that._text("bulkEditCouldNotLoadDetails")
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
                                    message: that._text("bulkEditNoRecordsForPo", [oSectionConfig.title.toLowerCase()])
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
                            that._text("bulkEditNeedRequiredFields"),
                            true
                        );
                        return null;
                    }

                    if (!aUpdates.length) {
                        that._uiModel().setProperty("/bulkEdit/draftedChanges", aAuditDraftedChanges);
                        that._uiModel().setProperty("/bulkEdit/results", that._decorateUpdateResults(aMissingSectionResults));
                        that._setBulkEditMessage("Warning", that._text("bulkEditNoMatchingRecords"), true);
                        return null;
                    }

                    aUpdates = that._attachBulkEditChangeEntries(aUpdates, aEditorRows, sAuditUser);

                    that._setBulkEditMessage(
                        "Information",
                        that._text("bulkEditApplying", [aDraftedChanges.length, aUpdates.length]),
                        true
                    );

                    return that._saveBulkEditUpdates(aUpdates)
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
                        that._showTemporaryBulkEditMessage("Success", that._text("bulkEditAllSaved"), 3500);
                        MessageBox.success(that._text("bulkEditSavedReminder"), {
                            title: that._text("bulkEditSavedReminderTitle")
                        });
                        that.onRefresh();
                    }
                })
                .catch(function (oError) {
                    that._clearBulkEditFeedbackTimer();
                    that._uiModel().setProperty("/bulkEdit/draftedChanges", aAuditDraftedChanges);
                    that._setBulkEditMessage("Error", that._friendlyErrorMessage(oError.message) || that._text("bulkEditSaveError"), true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/bulkEdit/saving", false);
                });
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
