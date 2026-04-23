sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "com/universap/po/purchaseorderpfe/util/HistoryFormatter"
], function (Controller, History, HistoryFormatter) {
    "use strict";

    return Controller.extend("com.universap.po.purchaseorderpfe.controller.HistoryDetailPage", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("historyDetail").attachPatternMatched(this._onRouteMatched, this);
        },

        _model: function () {
            return this.getOwnerComponent().getModel("history");
        },

        _onRouteMatched: function (oEvent) {
            var sSessionKey = oEvent.getParameter("arguments").sessionKey;
            var aRawSessions = this._model().getProperty("/rawSessions") || this._model().getProperty("/sessions") || [];
            var oSourceSession = aRawSessions.find(function (oSession) {
                return oSession.sessionKey === sSessionKey;
            }) || null;
            var oSelectedSession = null;

            if (oSourceSession) {
                oSelectedSession = HistoryFormatter.buildSessionHistory(
                    aRawSessions,
                    oSourceSession.sessionId,
                    oSourceSession.resultNo
                );
            }

            this._model().setProperty("/selectedSession", oSelectedSession);
        },

        onToggleTheme: function () {
            this.getOwnerComponent().toggleThemeMode();
        },

        onShowPurchaseOrders: function () {
            this.getOwnerComponent().getRouter().navTo("purchaseOrders");
        },

        onOpenPurchaseOrder: function () {
            var oSelectedSession = this._model().getProperty("/selectedSession");
            var sPurchaseOrderId = oSelectedSession && (oSelectedSession.purchaseOrderResult || oSelectedSession.purchaseOrderInput);

            if (!sPurchaseOrderId) {
                return;
            }

            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: sPurchaseOrderId
            });
        },

        onNavBack: function () {
            var oHistory = History.getInstance();
            var sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.back();
                return;
            }

            this.getOwnerComponent().getRouter().navTo("history", {}, true);
        }
    });
});
