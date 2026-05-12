sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel",
    "com/universap/po/purchaseorderpfe/util/UploadService"
], function (Controller, History, JSONModel, UploadService) {
    "use strict";

    var HEADER_DISPLAYED_FIELDS = {
        PurchaseOrder: true,
        PurchaseOrderType: true,
        PurchaseOrderDate: true,
        CreationDate: true,
        LastChangeDateTime: true,
        CreatedByUser: true,
        CompanyCode: true,
        PurchasingOrganization: true,
        PurchasingGroup: true,
        PaymentTerms: true,
        DocumentCurrency: true,
        Supplier: true,
        SupplierPhoneNumber: true,
        SupplierRespSalesPersonName: true,
        IncotermsClassification: true,
        IncotermsLocation1: true,
        IncotermsLocation2: true
    };

    var ITEM_DISPLAYED_FIELDS = {
        PurchaseOrder: true,
        PurchaseOrderItem: true,
        PurchaseOrderItemText: true,
        Material: true,
        OrderQuantity: true,
        NetPriceAmount: true,
        Plant: true,
        MaterialGroup: true,
        OrderPriceUnit: true
    };
    var DETAIL_SECTIONS = [
        { key: "header", textKey: "detailSectionHeader" },
        { key: "items", textKey: "detailSectionItems" },
        { key: "scheduleLines", textKey: "detailSectionScheduleLines" },
        { key: "accountAssignments", textKey: "detailSectionAccountAssignments" },
        { key: "poNotes", textKey: "detailSectionHeaderTexts" },
        { key: "itemNotes", textKey: "detailSectionItemTexts" }
    ];

    var TECHNICAL_OR_NAV_FIELDS = {
        "@odata.context": true,
        "@odata.etag": true,
        "@odata.metadataEtag": true
    };
    var ADDITIONAL_FIELD_LABEL_KEYS = {
        BaseUnit: "detailFieldBaseUnit",
        CashDiscount1Days: "detailFieldCashDiscount1Days",
        CashDiscount1Percent: "detailFieldCashDiscount1Percent",
        CashDiscount2Days: "detailFieldCashDiscount2Days",
        CashDiscount2Percent: "detailFieldCashDiscount2Percent",
        CompanyCode: "colCompanyCode",
        DocumentCurrency: "colDocumentCurrency",
        ExchangeRate: "detailFieldExchangeRate",
        ExchangeRateIsFixed: "detailFieldExchangeRateIsFixed",
        EffectiveAmount: "detailFieldEffectiveAmount",
        GoodsReceiptIsExpected: "detailFieldGoodsReceiptIsExpected",
        GrossAmount: "detailFieldGrossAmount",
        IncotermsTransferLocation: "detailFieldIncotermsTransferLocation",
        ItemNumberIntervalForSubItems: "detailFieldItemNumberIntervalForSubItems",
        Language: "colLanguage",
        InvoiceIsExpected: "detailFieldInvoiceIsExpected",
        ManufacturerMaterial: "detailFieldManufacturerMaterial",
        MaterialType: "detailFieldMaterialType",
        NetAmount: "detailFieldNetAmount",
        PricingDocument: "detailFieldPricingDocument",
        PricingProcedure: "detailFieldPricingProcedure",
        PurchasingDocumentOrigin: "detailFieldPurchasingDocumentOrigin",
        PurchasingProcessingStatus: "detailFieldPurchasingProcessingStatus",
        PurchaseOrderQuantityUnit: "colUnit",
        StorageLocation: "colStorageLocation",
        TaxCode: "colTaxCode",
        Batch: "colBatch",
        PurchasingItemIsFreeOfCharge: "detailFieldFreeOfCharge",
        GoodsReceiptIsNonValuated: "detailFieldGoodsReceiptIsNonValuated",
        InvoiceIsGoodsReceiptBased: "detailFieldInvoiceIsGoodsReceiptBased",
        IsCompletelyDelivered: "detailFieldCompletelyDelivered",
        IsFinallyInvoiced: "detailFieldFinallyInvoiced",
        IsReturnsItem: "detailFieldReturnsItem"
    };

    // Detail controller for a single purchase order. It loads one PO by route
    // parameter, derives display metrics, and keeps a filtered/sorted item list
    // separate from the raw OData response.
    return Controller.extend("com.universap.po.purchaseorderpfe.controller.PurchaseOrderDetailPage", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("purchaseOrderDetail").attachPatternMatched(this._onRouteMatched, this);
            this.getView().setModel(new JSONModel({
                busy: false,
                messageVisible: false,
                messageType: "Information",
                messageText: "",
                supplierAddressDisplay: "",
                itemCount: 0,
                filteredItemCount: 0,
                partnerCount: 0,
                noteCount: 0,
                totalOrderQuantity: "0",
                itemSearch: "",
                itemAdditionalFieldSearch: "",
                itemAdditionalFieldFilters: {
                    item: "",
                    field: "",
                    itemOptions: [],
                    fieldOptions: []
                },
                activeSectionKey: "header",
                sections: this._detailSections(),
                items: [],
                scheduleLines: [],
                accountAssignments: [],
                itemNotes: [],
                headerAdditionalFields: [],
                allItemAdditionalFields: [],
                itemAdditionalFields: [],
                purchaseOrder: {}
            }), "purchaseOrderDetail");
        },

        _uiModel: function () {
            return this.getView().getModel("purchaseOrderDetail");
        },

        _text: function (sKey, aArgs) {
            return this.getOwnerComponent().getText(sKey, aArgs);
        },

        _detailSections: function () {
            return DETAIL_SECTIONS.map(function (oSection) {
                return {
                    key: oSection.key,
                    text: this._text(oSection.textKey)
                };
            }.bind(this));
        },

        _setMessage: function (sType, sText, bVisible) {
            this._uiModel().setProperty("/messageType", sType);
            this._uiModel().setProperty("/messageText", sText);
            this._uiModel().setProperty("/messageVisible", bVisible);
        },

        _buildSupplierAddressText: function (oAddress) {
            // Supplier addresses are optional in the expand response; build the
            // compact multi-line text only from fields that actually exist.
            if (!oAddress) {
                return this._text("detailNoSupplierAddress");
            }

            return [
                oAddress.StreetName,
                oAddress.CityName,
                oAddress.PostalCode,
                oAddress.Country
            ].filter(Boolean).join(", ") || this._text("detailNoSupplierAddress");
        },

        formatFilledCount: function (iCount) {
            return this._text("detailFilledCount", [this._countCollection(iCount)]);
        },

        formatFilteredFilledCount: function (iVisible, iTotal) {
            iVisible = this._countCollection(iVisible);
            iTotal = this._countCollection(iTotal);
            return Number(iVisible) === Number(iTotal) ?
                this._text("detailFilledCount", [iTotal || 0]) :
                this._text("detailFilteredFilledCount", [iVisible || 0, iTotal || 0]);
        },

        formatItemStatusText: function (sItem) {
            return this._text("detailItemStatus", [sItem || ""]);
        },

        formatItemCount: function (iVisible, iTotal) {
            return Number(iVisible) === Number(iTotal) ?
                this._text("detailItemCount", [iTotal || 0]) :
                this._text("detailFilteredItemCount", [iVisible || 0, iTotal || 0]);
        },

        formatScheduleLineCount: function (iCount) {
            return this._text("detailScheduleLineCount", [this._countCollection(iCount)]);
        },

        formatAssignmentCount: function (iCount) {
            return this._text("detailAssignmentCount", [this._countCollection(iCount)]);
        },

        formatItemTextCount: function (iCount) {
            return this._text("detailItemTextCount", [this._countCollection(iCount)]);
        },

        _countCollection: function (aItems) {
            return Array.isArray(aItems) ? aItems.length : 0;
        },

        _normalizePurchaseOrderItems: function (aItems) {
            // Item numbers are strings such as 00010/00020. Numeric localeCompare
            // keeps that business order without converting the identifiers.
            if (!Array.isArray(aItems)) {
                return [];
            }

            return aItems.slice().sort(function (oLeft, oRight) {
                return String(oLeft && oLeft.PurchaseOrderItem || "").localeCompare(
                    String(oRight && oRight.PurchaseOrderItem || ""),
                    undefined,
                    { numeric: true }
                );
            });
        },

        // Converts nested item navigation collections into flat arrays for the
        // section tables while preserving the parent item number for context.
        _flattenItemChildCollection: function (aItems, sNavigationName, aSortFields) {
            var aRows = [];

            (aItems || []).forEach(function (oItem) {
                (oItem[sNavigationName] || []).forEach(function (oRecord) {
                    aRows.push(Object.assign({
                        PurchaseOrder: oRecord.PurchaseOrder || oItem.PurchaseOrder,
                        PurchaseOrderItem: oRecord.PurchaseOrderItem || oItem.PurchaseOrderItem
                    }, oRecord));
                });
            });

            return aRows.sort(function (oLeft, oRight) {
                return (aSortFields || []).reduce(function (iResult, sField) {
                    if (iResult !== 0) {
                        return iResult;
                    }

                    return String(oLeft && oLeft[sField] || "").localeCompare(
                        String(oRight && oRight[sField] || ""),
                        undefined,
                        { numeric: true }
                    );
                }, 0);
            });
        },

        _flattenScheduleLines: function (aItems) {
            return this._flattenItemChildCollection(aItems, "_PurchaseOrderScheduleLineTP", ["PurchaseOrderItem", "ScheduleLine"]);
        },

        _flattenAccountAssignments: function (aItems) {
            return this._flattenItemChildCollection(aItems, "_PurOrdAccountAssignment", ["PurchaseOrderItem", "AccountAssignmentNumber"]);
        },

        _flattenItemNotes: function (aItems) {
            return this._flattenItemChildCollection(aItems, "_PurchaseOrderItemNote", ["PurchaseOrderItem", "TextObjectType", "Language"]);
        },

        _isFilledAdditionalValue: function (sKey, vValue) {
            var sValue;

            if (!sKey || sKey.charAt(0) === "_" || sKey.indexOf("@odata.") === 0 || TECHNICAL_OR_NAV_FIELDS[sKey]) {
                return false;
            }

            if (vValue === undefined || vValue === null || vValue === "") {
                return false;
            }

            if (typeof vValue === "boolean") {
                return vValue;
            }

            if (typeof vValue === "number") {
                return vValue !== 0;
            }

            if (typeof vValue !== "string") {
                return false;
            }

            sValue = vValue.trim();

            if (!sValue || sValue.toLowerCase() === "false") {
                return false;
            }

            if (/^[+-]?\d+(?:\.\d+)?$/.test(sValue) && Number(sValue) === 0) {
                return false;
            }

            return true;
        },

        _customFieldLabelsByEntity: function (aCustomFields) {
            return (aCustomFields || []).reduce(function (oMap, oField) {
                if (oField && oField.entity && oField.odataName) {
                    oMap[oField.entity + "::" + oField.odataName] = oField.label || oField.odataName;
                }
                return oMap;
            }, Object.create(null));
        },

        _labelForAdditionalField: function (sEntity, sProperty, oCustomLabels) {
            var sCustomLabel = oCustomLabels[sEntity + "::" + sProperty];
            var sLabelKey = ADDITIONAL_FIELD_LABEL_KEYS[sProperty];

            if (sCustomLabel) {
                return sCustomLabel;
            }

            if (sLabelKey) {
                return this._text(sLabelKey);
            }

            return String(sProperty || "")
                .replace(/_/g, " ")
                .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
                .replace(/\s+/g, " ")
                .trim() || sProperty;
        },

        _formatAdditionalValue: function (vValue) {
            if (typeof vValue === "boolean") {
                return this._text(vValue ? "booleanTrue" : "booleanFalse");
            }

            return String(vValue);
        },

        _buildHeaderAdditionalFields: function (oPurchaseOrder, oCustomLabels) {
            return Object.keys(oPurchaseOrder || {}).filter(function (sKey) {
                return !HEADER_DISPLAYED_FIELDS[sKey] && this._isFilledAdditionalValue(sKey, oPurchaseOrder[sKey]);
            }.bind(this)).sort(function (sLeft, sRight) {
                return this._labelForAdditionalField("HEADER", sLeft, oCustomLabels).localeCompare(
                    this._labelForAdditionalField("HEADER", sRight, oCustomLabels)
                );
            }.bind(this)).map(function (sKey) {
                return {
                    property: sKey,
                    label: this._labelForAdditionalField("HEADER", sKey, oCustomLabels),
                    value: this._formatAdditionalValue(oPurchaseOrder[sKey])
                };
            }.bind(this));
        },

        _buildItemAdditionalFields: function (aItems, oCustomLabels) {
            var aRows = [];

            (aItems || []).forEach(function (oItem) {
                Object.keys(oItem || {}).filter(function (sKey) {
                    return !ITEM_DISPLAYED_FIELDS[sKey] && this._isFilledAdditionalValue(sKey, oItem[sKey]);
                }.bind(this)).sort(function (sLeft, sRight) {
                    return this._labelForAdditionalField("ITEM", sLeft, oCustomLabels).localeCompare(
                        this._labelForAdditionalField("ITEM", sRight, oCustomLabels)
                    );
                }.bind(this)).forEach(function (sKey) {
                    aRows.push({
                        item: oItem.PurchaseOrderItem || "",
                        property: sKey,
                        label: this._labelForAdditionalField("ITEM", sKey, oCustomLabels),
                        value: this._formatAdditionalValue(oItem[sKey])
                    });
                }.bind(this));
            }.bind(this));

            return aRows;
        },

        _itemMatchesSearch: function (oItem, sQuery) {
            var sNeedle = String(sQuery || "").trim().toLowerCase();

            if (!sNeedle) {
                return true;
            }

            return [
                oItem && oItem.PurchaseOrderItem,
                oItem && oItem.PurchaseOrderItemText,
                oItem && oItem.Material,
                oItem && oItem.Plant,
                oItem && oItem.MaterialGroup
            ].some(function (vValue) {
                return String(vValue === undefined || vValue === null ? "" : vValue)
                    .toLowerCase()
                    .indexOf(sNeedle) > -1;
            });
        },

        _buildDistinctAdditionalFieldOptions: function (aRows, sProperty, sAllText, sTextProperty) {
            var oSeen = Object.create(null);
            var aOptions = [{
                key: "",
                text: sAllText
            }];

            (aRows || []).forEach(function (oRow) {
                var sValue = String(oRow && oRow[sProperty] || "").trim();
                var sText = String(oRow && oRow[sTextProperty || sProperty] || sValue).trim();

                if (sValue && !oSeen[sValue]) {
                    oSeen[sValue] = true;
                    aOptions.push({
                        key: sValue,
                        text: sText || sValue
                    });
                }
            });

            return aOptions.sort(function (oLeft, oRight) {
                if (!oLeft.key) {
                    return -1;
                }

                if (!oRight.key) {
                    return 1;
                }

                return oLeft.text.localeCompare(oRight.text, undefined, { numeric: true });
            });
        },

        _applyItemAdditionalFieldFilterOptions: function (aRows) {
            this._uiModel().setProperty(
                "/itemAdditionalFieldFilters/itemOptions",
                this._buildDistinctAdditionalFieldOptions(aRows, "item", this._text("detailAllItems"))
            );
            this._uiModel().setProperty(
                "/itemAdditionalFieldFilters/fieldOptions",
                this._buildDistinctAdditionalFieldOptions(aRows, "property", this._text("detailAllFields"), "label")
            );
        },

        _additionalFieldMatchesSearch: function (oRow, sQuery) {
            var sNeedle = String(sQuery || "").trim().toLowerCase();

            if (!sNeedle) {
                return true;
            }

            return [
                oRow && oRow.item,
                oRow && oRow.label,
                oRow && oRow.property,
                oRow && oRow.value
            ].some(function (vValue) {
                return String(vValue === undefined || vValue === null ? "" : vValue)
                    .toLowerCase()
                    .indexOf(sNeedle) > -1;
            });
        },

        _additionalFieldMatchesSelectedFilters: function (oRow, oFilters) {
            if (oFilters.item && String(oRow && oRow.item || "") !== oFilters.item) {
                return false;
            }

            if (oFilters.field && String(oRow && oRow.property || "") !== oFilters.field) {
                return false;
            }

            return true;
        },

        _applyItemAdditionalFieldFilters: function () {
            var aRows = this._uiModel().getProperty("/allItemAdditionalFields") || [];
            var sQuery = this._uiModel().getProperty("/itemAdditionalFieldSearch");
            var oFilters = this._uiModel().getProperty("/itemAdditionalFieldFilters") || {};
            var aFilteredRows = aRows.filter(function (oRow) {
                return this._additionalFieldMatchesSearch(oRow, sQuery) &&
                    this._additionalFieldMatchesSelectedFilters(oRow, oFilters);
            }.bind(this));

            this._uiModel().setProperty("/itemAdditionalFields", aFilteredRows);
        },

        _applyItemFilter: function () {
            // The view binds to /items instead of the nested OData array so item
            // search does not mutate the loaded purchase-order object.
            var aItems = this._normalizePurchaseOrderItems(this._uiModel().getProperty("/purchaseOrder/_PurchaseOrderItem"));
            var sQuery = this._uiModel().getProperty("/itemSearch");
            var aFilteredItems = aItems.filter(function (oItem) {
                return this._itemMatchesSearch(oItem, sQuery);
            }.bind(this));

            this._uiModel().setProperty("/items", aFilteredItems);
            this._uiModel().setProperty("/filteredItemCount", aFilteredItems.length);
        },

        // Splits non-standard/custom fields into header and item display rows so
        // the detail page can show extension data without changing the XML view.
        _applyAdditionalFields: function (oPurchaseOrder, aCustomFields) {
            var aItems = this._normalizePurchaseOrderItems(oPurchaseOrder && oPurchaseOrder._PurchaseOrderItem);
            var oCustomLabels = this._customFieldLabelsByEntity(aCustomFields);
            var aItemAdditionalFields = this._buildItemAdditionalFields(aItems, oCustomLabels);

            this._uiModel().setProperty("/headerAdditionalFields", this._buildHeaderAdditionalFields(oPurchaseOrder || {}, oCustomLabels));
            this._uiModel().setProperty("/allItemAdditionalFields", aItemAdditionalFields);
            this._applyItemAdditionalFieldFilterOptions(aItemAdditionalFields);
            this._applyItemAdditionalFieldFilters();
        },

        _sumOrderQuantity: function (aItems) {
            // OrderQuantity arrives as strings in some services; Number coercion
            // lets the summary tolerate both numeric and string values.
            var fTotal;

            if (!Array.isArray(aItems)) {
                return "0";
            }

            fTotal = aItems.reduce(function (fSum, oItem) {
                var fValue = Number(oItem && oItem.OrderQuantity);

                return Number.isFinite(fValue) ? fSum + fValue : fSum;
            }, 0);

            return String(fTotal);
        },

        // Derives all counters and display-only arrays after one expanded PO has
        // loaded. Search/filter operations then work against the JSON model.
        _applySummaryMetrics: function (oPurchaseOrder) {
            var aItems = this._normalizePurchaseOrderItems(oPurchaseOrder && oPurchaseOrder._PurchaseOrderItem);
            var aPartners = oPurchaseOrder && oPurchaseOrder._PurchaseOrderPartner;
            var aNotes = oPurchaseOrder && oPurchaseOrder._PurchaseOrderNote;
            var aScheduleLines = this._flattenScheduleLines(aItems);
            var aAccountAssignments = this._flattenAccountAssignments(aItems);
            var aItemNotes = this._flattenItemNotes(aItems);

            this._uiModel().setProperty("/itemCount", this._countCollection(aItems));
            this._uiModel().setProperty("/filteredItemCount", this._countCollection(aItems));
            this._uiModel().setProperty("/partnerCount", this._countCollection(aPartners));
            this._uiModel().setProperty("/noteCount", this._countCollection(aNotes));
            this._uiModel().setProperty("/scheduleLines", aScheduleLines);
            this._uiModel().setProperty("/accountAssignments", aAccountAssignments);
            this._uiModel().setProperty("/itemNotes", aItemNotes);
            this._uiModel().setProperty("/totalOrderQuantity", this._sumOrderQuantity(aItems));
        },

        // Route entry point for purchase-order detail. Loads the expanded OData
        // record and custom-field metadata in parallel, then prepares view state.
        _onRouteMatched: function (oEvent) {
            // Route argument is the PO key. The expand mirrors the visible tabs:
            // items, notes, partners, and supplier address.
            var sPurchaseOrderId = oEvent.getParameter("arguments").purchaseOrderId;
            var oModel = this.getOwnerComponent().getModel();
            var sEscapedPurchaseOrderId = String(sPurchaseOrderId || "").replace(/'/g, "''");
            var sPath = "/PurchaseOrder(PurchaseOrder='" + sEscapedPurchaseOrderId + "')";
            var that = this;

            this._uiModel().setProperty("/busy", true);
            this._uiModel().setProperty("/purchaseOrder", {});
            this._uiModel().setProperty("/supplierAddressDisplay", "");
            this._uiModel().setProperty("/itemSearch", "");
            this._uiModel().setProperty("/itemAdditionalFieldSearch", "");
            this._uiModel().setProperty("/itemAdditionalFieldFilters/item", "");
            this._uiModel().setProperty("/itemAdditionalFieldFilters/field", "");
            this._uiModel().setProperty("/itemAdditionalFieldFilters/itemOptions", []);
            this._uiModel().setProperty("/itemAdditionalFieldFilters/fieldOptions", []);
            this._uiModel().setProperty("/activeSectionKey", "header");
            this._uiModel().setProperty("/items", []);
            this._uiModel().setProperty("/scheduleLines", []);
            this._uiModel().setProperty("/accountAssignments", []);
            this._uiModel().setProperty("/itemNotes", []);
            this._uiModel().setProperty("/headerAdditionalFields", []);
            this._uiModel().setProperty("/allItemAdditionalFields", []);
            this._uiModel().setProperty("/itemAdditionalFields", []);
            this._applySummaryMetrics(null);
            this._setMessage("Information", "", false);

            Promise.all([
                oModel.bindContext(sPath, null, {
                    "$expand": "_PurchaseOrderItem($expand=_PurchaseOrderScheduleLineTP,_PurOrdAccountAssignment,_PurchaseOrderItemNote),_PurchaseOrderNote,_PurchaseOrderPartner,_SupplierAddress"
                }).requestObject(),
                UploadService.fetchAvailableCustomFields().catch(function () {
                    return [];
                })
            ])
                .then(function (aResults) {
                    var oResolvedPurchaseOrder = aResults[0] || {};
                    var aCustomFields = aResults[1] || [];

                    oResolvedPurchaseOrder._PurchaseOrderItem = that._normalizePurchaseOrderItems(oResolvedPurchaseOrder._PurchaseOrderItem);

                    that._uiModel().setProperty("/purchaseOrder", oResolvedPurchaseOrder);
                    that._uiModel().setProperty("/supplierAddressDisplay", that._buildSupplierAddressText(oResolvedPurchaseOrder._SupplierAddress));
                    that._applySummaryMetrics(oResolvedPurchaseOrder);
                    that._applyAdditionalFields(oResolvedPurchaseOrder, aCustomFields);
                    that._applyItemFilter();

                    if (!oResolvedPurchaseOrder.PurchaseOrder) {
                        that._setMessage("Information", that._text("detailNoPurchaseOrderDetails"), true);
                    }
                })
                .catch(function (oError) {
                    that._setMessage("Error", oError.message || that._text("detailLoadError"), true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/busy", false);
                });
        },

        onItemSearch: function (oEvent) {
            this._uiModel().setProperty("/itemSearch", oEvent.getParameter("newValue") || "");
            this._applyItemFilter();
        },

        onItemAdditionalFieldSearch: function (oEvent) {
            this._uiModel().setProperty("/itemAdditionalFieldSearch", oEvent.getParameter("newValue") || oEvent.getParameter("query") || "");
            this._applyItemAdditionalFieldFilters();
        },

        onItemAdditionalFieldFilterChange: function () {
            this._applyItemAdditionalFieldFilters();
        },

        onClearItemAdditionalFieldFilters: function () {
            this._uiModel().setProperty("/itemAdditionalFieldSearch", "");
            this._uiModel().setProperty("/itemAdditionalFieldFilters/item", "");
            this._uiModel().setProperty("/itemAdditionalFieldFilters/field", "");
            this._applyItemAdditionalFieldFilters();
        },

        onDetailSectionChange: function (oEvent) {
            this._uiModel().setProperty("/activeSectionKey", oEvent.getSource().getSelectedKey() || "header");
        },

        onNavBack: function () {
            var oHistory = History.getInstance();
            var sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.back();
                return;
            }

            this.getOwnerComponent().getRouter().navTo("purchaseOrders", {}, true);
        }
    });
});
