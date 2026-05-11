sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "com/universap/po/purchaseorderpfe/util/HistoryFormatter"
], function (Controller, History, HistoryFormatter) {
    "use strict";

    // Shows one upload-history session. The route carries a synthetic sessionKey;
    // the controller finds the source row and lets HistoryFormatter reconstruct
    // all related result/change entries for the same backend session/result.
    return Controller.extend("com.universap.po.purchaseorderpfe.controller.HistoryDetailPage", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("historyDetail").attachPatternMatched(this._onRouteMatched, this);
        },

        _model: function () {
            return this.getOwnerComponent().getModel("history");
        },

        _text: function (sKey, aArgs) {
            return this.getOwnerComponent().getText(sKey, aArgs);
        },

        formatFieldChangesCaptured: function (iCount) {
            return this._text("historyFieldChangesCaptured", [iCount || 0]);
        },

        _releaseFocusBeforeNavigation: function () {
            var oActiveElement = document.activeElement;
            var oViewDomRef = this.getView() && this.getView().getDomRef();

            if (oActiveElement && oViewDomRef && oViewDomRef.contains(oActiveElement) && oActiveElement.blur) {
                oActiveElement.blur();
            }
        },

        _onRouteMatched: function (oEvent) {
            // rawSessions is preferred because the list can be searched/filtered
            // while detail still needs the complete set of backend rows.
            var sSessionKey = oEvent.getParameter("arguments").sessionKey;
            var aRawSessions = this._model().getProperty("/rawSessions") || this._model().getProperty("/sessions") || [];
            var oCurrentSelectedSession = this._model().getProperty("/selectedSession");
            var oSourceSession = aRawSessions.find(function (oSession) {
                return oSession.sessionKey === sSessionKey;
            }) || (oCurrentSelectedSession && oCurrentSelectedSession.sessionKey === sSessionKey ? oCurrentSelectedSession : null);
            var oSelectedSession = null;

            if (oSourceSession) {
                oSelectedSession = HistoryFormatter.buildSessionHistory(
                    aRawSessions,
                    oSourceSession.sessionId,
                    oSourceSession.resultNo
                ) || HistoryFormatter.normalizeHistoryRecord(oSourceSession);

                if ((!oSelectedSession.changeEntries || !oSelectedSession.changeEntries.length) &&
                    oSourceSession.changeEntries &&
                    oSourceSession.changeEntries.length) {
                    oSelectedSession.changeEntries = oSourceSession.changeEntries;
                    oSelectedSession.changeCount = oSourceSession.changeEntries.length;
                    oSelectedSession.changeSummary = this._text("historyFieldChangesCaptured", [oSourceSession.changeEntries.length]);
                }
            }

            this._model().setProperty("/selectedSession", oSelectedSession);
        },

        onShowPurchaseOrders: function () {
            this._releaseFocusBeforeNavigation();
            this.getOwnerComponent().getRouter().navTo("purchaseOrders");
        },

        onOpenPurchaseOrder: function () {
            // Use the backend-created PO when available; otherwise fall back to
            // the uploaded PO input for update/error sessions.
            var oSelectedSession = this._model().getProperty("/selectedSession");
            var sPurchaseOrderId = oSelectedSession && (oSelectedSession.purchaseOrderResult || oSelectedSession.purchaseOrderInput);

            if (!sPurchaseOrderId) {
                return;
            }

            this._releaseFocusBeforeNavigation();
            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: sPurchaseOrderId
            });
        },

        onNavBack: function () {
            var oHistory = History.getInstance();
            var sPreviousHash = oHistory.getPreviousHash();

            this._releaseFocusBeforeNavigation();

            if (sPreviousHash !== undefined) {
                window.history.back();
                return;
            }

            this.getOwnerComponent().getRouter().navTo("history", {}, true);
        }
    });
});
