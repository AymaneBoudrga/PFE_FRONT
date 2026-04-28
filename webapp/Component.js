sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    // Component-level state is kept in named JSON models so every page can share
    // upload results, history selections, and the light/dark theme without
    // passing data through route parameters.
    var THEME_STORAGE_KEY = "universap-po-upload-theme";

    // UploadPage resets to this object whenever the user cancels or chooses a
    // new file. It includes preview data and backend processing results.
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
        availableCustomFields: [],
        customFieldsLoading: false,
        customFieldsError: "",
        selectedCustomFields: [],
        customFieldTargetOptions: [],
        customFieldPanelVisible: true,
        customFieldCountText: "No custom fields added.",
        totalProcessed: 0,
        totalSuccess: 0,
        totalErrors: 0,
        successRows: [],
        failedRows: [],
        allResults: []
    };

    // HistoryPage and HistoryDetailPage share this model. rawSessions keeps the
    // original backend rows so the detail page can rebuild a full session even
    // after the list view applies client-side search filters.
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

    // UI model is intentionally small: it only stores values that are rendered
    // by several pages, currently the persisted visual theme state.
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

            // Initialize routing and shared models before any page controller is
            // matched, because route handlers immediately read these models.
            UIComponent.prototype.init.apply(this, arguments);
            this.setModel(new JSONModel(Object.assign({}, UPLOAD_INITIAL_STATE)), "upload");
            this.setModel(new JSONModel(Object.assign({}, HISTORY_INITIAL_STATE)), "history");
            this.setModel(new JSONModel(Object.assign({}, UI_INITIAL_STATE)), "ui");
            sSavedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
            this.applyThemeMode(sSavedTheme === "dark" ? "dark" : "light");
            this.getRouter().initialize();
        },

        getUploadInitialState: function () {
            // Return a copy so controllers can reset the upload model without
            // mutating the constant used for future resets.
            return Object.assign({}, UPLOAD_INITIAL_STATE);
        },

        applyThemeMode: function (sMode) {
            var bDark = sMode === "dark";
            var oUiModel = this.getModel("ui");
            var oBody = document.body;

            // The CSS theme classes are defined in webapp/css/style.css and are
            // applied to body rather than individual controls so every view
            // updates immediately.
            if (oBody) {
                oBody.classList.remove("universap-theme-light", "universap-theme-dark");
                oBody.classList.add(bDark ? "universap-theme-dark" : "universap-theme-light");
            }

            sap.ui.getCore().applyTheme(bDark ? "sap_horizon_dark" : "sap_horizon");

            oUiModel.setData({
                themeMode: bDark ? "dark" : "light",
                themeButtonText: bDark ? "☀ Light" : "☾ Dark",
                themeButtonTooltip: bDark ? "Switch to light mode" : "Switch to dark mode",
                themeButtonIcon: ""
            });

            window.localStorage.setItem(THEME_STORAGE_KEY, bDark ? "dark" : "light");
        },

        toggleThemeMode: function () {
            // Header buttons call this on every page; the actual persistence and
            // model update stay in applyThemeMode.
            var sCurrent = this.getModel("ui").getProperty("/themeMode");
            this.applyThemeMode(sCurrent === "dark" ? "light" : "dark");
        }
    });
});
