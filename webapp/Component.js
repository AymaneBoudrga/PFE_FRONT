sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    var THEME_STORAGE_KEY = "universap-po-upload-theme";

    var UPLOAD_INITIAL_STATE = {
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
        validationSummaryText: "",
        validationErrorCount: 0,
        validationWarningCount: 0,
        validationIssues: [],
        totalProcessed: 0,
        totalSuccess: 0,
        totalErrors: 0,
        successRows: [],
        failedRows: [],
        allResults: []
    };

    var HISTORY_INITIAL_STATE = {
        sessions: [],
        selectedSession: null,
        isLoading: false,
        successCount: 0,
        failureCount: 0,
        successText: "0 successful",
        failureText: "0 failed",
        messageVisible: false,
        messageType: "Information",
        messageText: ""
    };

    var UI_INITIAL_STATE = {
        themeMode: "light",
        themeButtonText: "☾ Dark",
        themeButtonTooltip: "Switch to dark mode",
        themeButtonIcon: ""
    };

    return UIComponent.extend("com.universap.po.purchaseorderpfe.Component", {
        metadata: {
            manifest: "json"
        },

        init: function () {
            var sSavedTheme;

            UIComponent.prototype.init.apply(this, arguments);
            this.setModel(new JSONModel(Object.assign({}, UPLOAD_INITIAL_STATE)), "upload");
            this.setModel(new JSONModel(Object.assign({}, HISTORY_INITIAL_STATE)), "history");
            this.setModel(new JSONModel(Object.assign({}, UI_INITIAL_STATE)), "ui");
            sSavedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
            this.applyThemeMode(sSavedTheme === "dark" ? "dark" : "light");
            this.getRouter().initialize();
        },

        getUploadInitialState: function () {
            return Object.assign({}, UPLOAD_INITIAL_STATE);
        },

        applyThemeMode: function (sMode) {
            var bDark = sMode === "dark";
            var oUiModel = this.getModel("ui");
            var oBody = document.body;

            if (oBody) {
                oBody.classList.remove("universap-theme-light", "universap-theme-dark");
                oBody.classList.add(bDark ? "universap-theme-dark" : "universap-theme-light");
            }

            oUiModel.setData({
                themeMode: bDark ? "dark" : "light",
                themeButtonText: bDark ? "☀ Light" : "☾ Dark",
                themeButtonTooltip: bDark ? "Switch to light mode" : "Switch to dark mode",
                themeButtonIcon: ""
            });

            window.localStorage.setItem(THEME_STORAGE_KEY, bDark ? "dark" : "light");
        },

        toggleThemeMode: function () {
            var sCurrent = this.getModel("ui").getProperty("/themeMode");
            this.applyThemeMode(sCurrent === "dark" ? "light" : "dark");
        }
    });
});
