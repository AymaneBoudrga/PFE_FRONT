sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel"
], function (UIComponent, JSONModel) {
    "use strict";

    // Component-level state is kept in named JSON models so every page can share
    // upload results, history selections, and the system-driven visual theme
    // without passing data through route parameters.

    // UploadPage resets to this object whenever the user cancels or chooses a
    // new file. It includes preview data and backend processing results.
    var UPLOAD_INITIAL_STATE = {
        selectedFileName: "",
        fileMetaText: "",
        statusVisible: true,
        statusType: "Information",
        statusText: "",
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
        customFieldCountText: "",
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
        successText: "",
        failureText: "",
        messageVisible: false,
        messageType: "Information",
        messageText: ""
    };

    // UI model is intentionally small and stores only shared visual state.
    var UI_INITIAL_STATE = {
        themeMode: "light"
    };

    return UIComponent.extend("com.universap.po.purchaseorderpfe.Component", {
        metadata: {
            manifest: "json"
        },

        init: function () {
            // Initialize routing and shared models before any page controller is
            // matched, because route handlers immediately read these models.
            UIComponent.prototype.init.apply(this, arguments);
            this.setModel(new JSONModel(this.getUploadInitialState()), "upload");
            this.setModel(new JSONModel(this._getHistoryInitialState()), "history");
            this.setModel(new JSONModel(Object.assign({}, UI_INITIAL_STATE)), "ui");
            this._attachSystemThemeListener();
            this.applyThemeMode(this._getSystemThemeMode());
            this.getRouter().initialize();
        },

        destroy: function () {
            if (this._systemThemeMediaQuery && this._systemThemeChangeHandler) {
                if (this._systemThemeMediaQuery.removeEventListener) {
                    this._systemThemeMediaQuery.removeEventListener("change", this._systemThemeChangeHandler);
                } else if (this._systemThemeMediaQuery.removeListener) {
                    this._systemThemeMediaQuery.removeListener(this._systemThemeChangeHandler);
                }
            }

            UIComponent.prototype.destroy.apply(this, arguments);
        },

        getUploadInitialState: function () {
            // Return a copy so controllers can reset the upload model without
            // mutating the constant used for future resets.
            return Object.assign({}, UPLOAD_INITIAL_STATE, {
                statusText: this.getText("uploadInitialStatus"),
                customFieldCountText: this.getText("customFieldsNoneAdded")
            });
        },

        _getHistoryInitialState: function () {
            return Object.assign({}, HISTORY_INITIAL_STATE, {
                successText: this.getText("historySuccessCount", [0]),
                failureText: this.getText("historyFailureCount", [0])
            });
        },

        getText: function (sKey, aArgs) {
            var oI18nModel = this.getModel("i18n");
            var oBundle = oI18nModel && oI18nModel.getResourceBundle();

            return oBundle ? oBundle.getText(sKey, aArgs) : sKey;
        },

        _getSystemThemeMode: function () {
            return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        },

        _attachSystemThemeListener: function () {
            var that = this;

            if (!window.matchMedia) {
                return;
            }

            this._systemThemeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
            this._systemThemeChangeHandler = function (oEvent) {
                that.applyThemeMode(oEvent.matches ? "dark" : "light");
            };

            if (this._systemThemeMediaQuery.addEventListener) {
                this._systemThemeMediaQuery.addEventListener("change", this._systemThemeChangeHandler);
            } else if (this._systemThemeMediaQuery.addListener) {
                this._systemThemeMediaQuery.addListener(this._systemThemeChangeHandler);
            }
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
                themeMode: bDark ? "dark" : "light"
            });
        }
    });
});
