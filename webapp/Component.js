sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    var UPLOAD_INITIAL_STATE = {
        importName: "",
        selectedFileName: "",
        fileMetaText: "",
        statusVisible: true,
        statusType: "Information",
        statusText: "Choose a spreadsheet or drag one into the upload area to preview it inline before import.",
        isParsing: false,
        isUploading: false,
        contentState: "empty",
        previewSummary: "",
        previewMode: "",
        previewTabs: [],
        successCount: 0,
        failedCount: 0,
        successRows: [],
        failedRows: []
    };

    var HISTORY_INITIAL_STATE = {
        sessions: [],
        selectedSession: null,
        isLoading: false,
        successCount: 0,
        failureCount: 0,
        summaryText: "0 records",
        successText: "0 successful",
        failureText: "0 failed",
        messageVisible: false,
        messageType: "Information",
        messageText: ""
    };

    return UIComponent.extend("com.universap.po.purchaseorderpfe.Component", {
        metadata: {
            manifest: "json"
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);
            this.setModel(new JSONModel(Object.assign({}, UPLOAD_INITIAL_STATE)), "upload");
            this.setModel(new JSONModel(Object.assign({}, HISTORY_INITIAL_STATE)), "history");
            this.getRouter().initialize();
        },

        getUploadInitialState: function () {
            return Object.assign({}, UPLOAD_INITIAL_STATE);
        }
    });
});
