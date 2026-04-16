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

        _onRouteMatched: function (oEvent) {
            var sPurchaseOrderId = oEvent.getParameter("arguments").purchaseOrderId;
            var oModel = this.getOwnerComponent().getModel();
            var sPath = "/PurchaseOrder('" + encodeURIComponent(sPurchaseOrderId) + "')";
            var that = this;

            this._uiModel().setProperty("/busy", true);
            this._uiModel().setProperty("/purchaseOrder", {});
            this._uiModel().setProperty("/supplierAddressDisplay", "");
            this._setMessage("Information", "", false);

            oModel.bindContext(sPath, null, {
                "$expand": "_PurchaseOrderItem,_PurchaseOrderNote,_PurchaseOrderPartner,_SupplierAddress"
            }).requestObject()
                .then(function (oPurchaseOrder) {
                    that._uiModel().setProperty("/purchaseOrder", oPurchaseOrder || {});
                    that._uiModel().setProperty("/supplierAddressDisplay", that._buildSupplierAddressText(oPurchaseOrder && oPurchaseOrder._SupplierAddress));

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
