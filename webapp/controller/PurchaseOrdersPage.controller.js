sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/model/Sorter",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel"
], function (Controller, Filter, FilterOperator, Sorter, History, JSONModel) {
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
                summaryText: "Latest updated first"
            }), "purchaseOrders");
        },

        _uiModel: function () {
            return this.getView().getModel("purchaseOrders");
        },

        _tableBinding: function () {
            return this.byId("purchaseOrdersTable").getBinding("items");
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

        _updateSummaryText: function () {
            var sSortKey = this._uiModel().getProperty("/sortKey");
            var mSortText = {
                changedDesc: "Latest updated first",
                createdDesc: "Latest created first",
                poDesc: "Highest PO first",
                poAsc: "Lowest PO first"
            };

            this._uiModel().setProperty("/summaryText", mSortText[sSortKey] || "Latest updated first");
        },

        _applyListState: function () {
            var oBinding = this._tableBinding();

            if (!oBinding) {
                return;
            }

            oBinding.filter(this._buildFilters());
            oBinding.sort(this._buildSorters());
            this._updateSummaryText();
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
            this._uiModel().setData({
                filters: {
                    search: "",
                    companyCode: "",
                    supplier: "",
                    orderType: ""
                },
                sortKey: "changedDesc",
                summaryText: "Latest updated first"
            });
            this._applyListState();
        },

        onOpenPurchaseOrder: function (oEvent) {
            var oPurchaseOrder = oEvent.getSource().getBindingContext().getObject();

            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: oPurchaseOrder.PurchaseOrder
            });
        },

        onRefresh: function () {
            var oBinding = this._tableBinding();

            if (oBinding) {
                oBinding.refresh();
                this._applyListState();
            }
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
