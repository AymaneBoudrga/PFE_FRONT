sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel"
], function (Controller, History, JSONModel) {
    "use strict";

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
                partnerCount: 0,
                noteCount: 0,
                totalOrderQuantity: "0",
                purchaseOrder: {}
            }), "purchaseOrderDetail");
        },

        _uiModel: function () {
            return this.getView().getModel("purchaseOrderDetail");
        },

        _setMessage: function (sType, sText, bVisible) {
            this._uiModel().setProperty("/messageType", sType);
            this._uiModel().setProperty("/messageText", sText);
            this._uiModel().setProperty("/messageVisible", bVisible);
        },

        _buildSupplierAddressText: function (oAddress) {
            if (!oAddress) {
                return "No supplier address returned.";
            }

            return [
                oAddress.StreetName,
                oAddress.CityName,
                oAddress.PostalCode,
                oAddress.Country
            ].filter(Boolean).join(", ") || "No supplier address returned.";
        },

        _countCollection: function (aItems) {
            return Array.isArray(aItems) ? aItems.length : 0;
        },

        _sumOrderQuantity: function (aItems) {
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

        _applySummaryMetrics: function (oPurchaseOrder) {
            var aItems = oPurchaseOrder && oPurchaseOrder._PurchaseOrderItem;
            var aPartners = oPurchaseOrder && oPurchaseOrder._PurchaseOrderPartner;
            var aNotes = oPurchaseOrder && oPurchaseOrder._PurchaseOrderNote;

            this._uiModel().setProperty("/itemCount", this._countCollection(aItems));
            this._uiModel().setProperty("/partnerCount", this._countCollection(aPartners));
            this._uiModel().setProperty("/noteCount", this._countCollection(aNotes));
            this._uiModel().setProperty("/totalOrderQuantity", this._sumOrderQuantity(aItems));
        },

        _onRouteMatched: function (oEvent) {
            var sPurchaseOrderId = oEvent.getParameter("arguments").purchaseOrderId;
            var oModel = this.getOwnerComponent().getModel();
            var sEscapedPurchaseOrderId = String(sPurchaseOrderId || "").replace(/'/g, "''");
            var sPath = "/PurchaseOrder(PurchaseOrder='" + sEscapedPurchaseOrderId + "')";
            var that = this;

            this._uiModel().setProperty("/busy", true);
            this._uiModel().setProperty("/purchaseOrder", {});
            this._uiModel().setProperty("/supplierAddressDisplay", "");
            this._applySummaryMetrics(null);
            this._setMessage("Information", "", false);

            oModel.bindContext(sPath, null, {
                "$expand": "_PurchaseOrderItem,_PurchaseOrderNote,_PurchaseOrderPartner,_SupplierAddress"
            }).requestObject()
                .then(function (oPurchaseOrder) {
                    that._uiModel().setProperty("/purchaseOrder", oPurchaseOrder || {});
                    that._uiModel().setProperty("/supplierAddressDisplay", that._buildSupplierAddressText(oPurchaseOrder && oPurchaseOrder._SupplierAddress));
                    that._applySummaryMetrics(oPurchaseOrder);

                    if (!oPurchaseOrder || !oPurchaseOrder.PurchaseOrder) {
                        that._setMessage("Information", "No purchase-order details were returned for this number.", true);
                    }
                })
                .catch(function (oError) {
                    that._setMessage("Error", oError.message || "Could not load the purchase-order details.", true);
                })
                .finally(function () {
                    that._uiModel().setProperty("/busy", false);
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

            this.getOwnerComponent().getRouter().navTo("purchaseOrders", {}, true);
        }
    });
});
