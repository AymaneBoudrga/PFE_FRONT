sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/core/routing/History",
    "com/universap/po/purchaseorderpfe/util/UploadService"
], function (Controller, Filter, FilterOperator, History, UploadService) {
    "use strict";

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
            var oModel = this._model();

            oModel.setData({
                sessions: [],
                selectedSession: null,
                isLoading: true,
                successCount: 0,
                failureCount: 0,
                summaryText: "Loading...",
                successText: "0 successful",
                failureText: "0 failed",
                messageVisible: false,
                messageType: "Information",
                messageText: ""
            });

            UploadService.fetchHistory()
                .then(function (oResult) {
                    oModel.setProperty("/sessions", oResult.sessions);
                    oModel.setProperty("/successCount", oResult.successCount);
                    oModel.setProperty("/failureCount", oResult.failureCount);
                    oModel.setProperty("/summaryText", oResult.sessions.length + " records");
                    oModel.setProperty("/successText", oResult.successCount + " successful");
                    oModel.setProperty("/failureText", oResult.failureCount + " failed");
                    oModel.setProperty("/messageVisible", !oResult.sessions.length);
                    oModel.setProperty("/messageType", "Information");
                    oModel.setProperty("/messageText", "No upload history is available yet. Upload a file to see session results here.");
                })
                .catch(function (oError) {
                    oModel.setProperty("/messageVisible", true);
                    oModel.setProperty("/messageType", "Error");
                    oModel.setProperty("/messageText", oError.message || "Could not load upload history.");
                })
                .finally(function () {
                    oModel.setProperty("/isLoading", false);
                });
        },

        onSearch: function (oEvent) {
            var sValue = (oEvent.getParameter("newValue") || "").trim();
            var oBinding = this.byId("historyTable").getBinding("items");
            var aFields = [
                "timestamp",
                "uploadedBy",
                "fileName",
                "purchaseOrderInput",
                "purchaseOrderResult",
                "action",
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
