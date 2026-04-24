sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/routing/History",
    "com/universap/po/purchaseorderpfe/util/UploadService"
], function (Controller, Filter, FilterOperator, History, UploadService) {
    "use strict";

    // Lists previous upload backend results. The controller stores both raw
    // sessions and filtered sessions because HistoryDetailPage needs the raw
    // backend records to rebuild grouped change details.
    return Controller.extend("com.universap.po.purchaseorderpfe.controller.HistoryPage", {

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("history").attachPatternMatched(this._onRouteMatched, this);
        },

        _model: function () {
            return this.getOwnerComponent().getModel("history");
        },

        _onRouteMatched: function () {
            this._loadHistory();
        },

        _loadHistory: function () {
            // UploadService.fetchHistory normalizes backend rows into session
            // summaries; this method only maps those summaries into the shared
            // history model used by the list and detail routes.
            var oModel = this._model();

            oModel.setData({
                rawSessions: [],
                sessions: [],
                selectedSession: null,
                isLoading: true,
                successCount: 0,
                failureCount: 0,
                successText: "0 successful",
                failureText: "0 failed",
                messageVisible: false,
                messageType: "Information",
                messageText: ""
            });

            UploadService.fetchHistory()
                .then(function (oResult) {
                    oModel.setProperty("/rawSessions", oResult.sessions);
                    oModel.setProperty("/sessions", oResult.sessions);
                    oModel.setProperty("/successCount", oResult.successCount);
                    oModel.setProperty("/failureCount", oResult.failureCount);
                    oModel.setProperty("/successText", oResult.successCount + " successful");
                    oModel.setProperty("/failureText", oResult.failureCount + " failed");
                    oModel.setProperty("/messageVisible", !oResult.sessions.length);
                    oModel.setProperty("/messageType", "Information");
                    oModel.setProperty("/messageText", "No change history is available yet. Upload a file or save a bulk modification to see results here.");
                })
                .catch(function (oError) {
                    oModel.setProperty("/messageVisible", true);
                    oModel.setProperty("/messageType", "Error");
                    oModel.setProperty("/messageText", oError.message || "Could not load change history.");
                })
                .finally(function () {
                    oModel.setProperty("/isLoading", false);
                });
        },

        onSearch: function (oEvent) {
            // Search is client-side across the displayed session columns so users
            // can quickly locate a run by file, user, PO, action, or message.
            var sValue = (oEvent.getParameter("newValue") || "").trim();
            var oBinding = this.byId("historyTable").getBinding("items");
            var aFields = [
                "timestamp",
                "uploadedBy",
                "fileName",
                "purchaseOrderInput",
                "purchaseOrderResult",
                "action",
                "changeSummary",
                "message"
            ];

            if (!sValue) {
                oBinding.filter([]);
                return;
            }

            oBinding.filter(new Filter({
                filters: aFields.map(function (sField) {
                    return new Filter(sField, FilterOperator.Contains, sValue);
                }),
                and: false
            }));
        },

        onOpenSession: function (oEvent) {
            var oSession = oEvent.getSource().getBindingContext("history").getObject();

            this._model().setProperty("/selectedSession", oSession);
            this.getOwnerComponent().getRouter().navTo("historyDetail", {
                sessionKey: oSession.sessionKey
            });
        },

        onToggleTheme: function () {
            this.getOwnerComponent().toggleThemeMode();
        },

        onShowPurchaseOrders: function () {
            this.getOwnerComponent().getRouter().navTo("purchaseOrders");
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
