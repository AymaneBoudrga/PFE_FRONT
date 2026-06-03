sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel",
    "sap/base/i18n/Localization",
    "com/universap/po/purchaseorderpfe/util/LanguageHeaders"
], function (UIComponent, JSONModel, Localization, LanguageHeaders) {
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
        language: "en",
        themeMode: "light"
    };

    var FALLBACK_LANGUAGE = "fr";

    return UIComponent.extend("com.universap.po.purchaseorderpfe.Component", {
        metadata: {
            manifest: "json"
        },

        init: function () {
            // Initialize routing and shared models before any page controller is
            // matched, because route handlers immediately read these models.
            var sLanguage = this._applySystemLanguage();

            UIComponent.prototype.init.apply(this, arguments);
            this._applyODataLanguageHeaders();
            this.setModel(new JSONModel(this.getUploadInitialState()), "upload");
            this.setModel(new JSONModel(this._getHistoryInitialState()), "history");
            this.setModel(new JSONModel(Object.assign({}, UI_INITIAL_STATE, {
                language: sLanguage
            })), "ui");
            this._attachSystemLanguageListener();
            this._attachSystemThemeListener();
            this.applyThemeMode(this._getSystemThemeMode());
            this.getRouter().initialize();
        },

        destroy: function () {
            if (this._systemLanguageChangeHandler) {
                window.removeEventListener("languagechange", this._systemLanguageChangeHandler);
            }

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

        _normalizeApplicationLanguage: function (sRawLanguage) {
            return String(sRawLanguage || "").toLowerCase().split(/[-_]/)[0] === "en" ? "en" : FALLBACK_LANGUAGE;
        },

        _getUrlLanguage: function () {
            var oParams;

            if (!window.location || !window.location.search) {
                return "";
            }

            oParams = new URLSearchParams(window.location.search);
            return oParams.get("sap-language") || oParams.get("sap-ui-language") || "";
        },

        _getConfiguredLanguage: function () {
            var oConfiguration = sap.ui && sap.ui.getCore && sap.ui.getCore().getConfiguration &&
                sap.ui.getCore().getConfiguration();

            return (Localization.getLanguage && Localization.getLanguage()) ||
                (oConfiguration && oConfiguration.getLanguageTag && oConfiguration.getLanguageTag()) ||
                (oConfiguration && oConfiguration.getLanguage && oConfiguration.getLanguage()) ||
                "";
        },

        // Resolve the user's explicit UI5/SAP language setting first, then the
        // browser/OS language. English stays English; every other language uses
        // the French bundle.
        _getSystemLanguage: function () {
            var sUrlLanguage = this._getUrlLanguage();
            var sConfiguredLanguage = this._getConfiguredLanguage();
            var aLanguages;

            if (sUrlLanguage) {
                return this._normalizeApplicationLanguage(sUrlLanguage);
            }

            if (sConfiguredLanguage) {
                return this._normalizeApplicationLanguage(sConfiguredLanguage);
            }

            aLanguages = (navigator.languages && navigator.languages.length ? navigator.languages : [
                navigator.language,
                navigator.userLanguage,
                navigator.browserLanguage
            ]).filter(Boolean);

            return aLanguages.length ? this._normalizeApplicationLanguage(aLanguages[0]) : FALLBACK_LANGUAGE;
        },

        // Apply the resolved language before ResourceModel text bundles are
        // consumed, and mirror it to the document for accessibility/tooling.
        _applySystemLanguage: function () {
            var sLanguage = this._getSystemLanguage();

            Localization.setLanguage(sLanguage);

            if (document.documentElement) {
                document.documentElement.setAttribute("lang", sLanguage);
            }

            return sLanguage;
        },

        // Keep language behavior consistent with theme behavior when the browser
        // exposes live OS language changes.
        _attachSystemLanguageListener: function () {
            var that = this;

            this._systemLanguageChangeHandler = function () {
                var sLanguage = that._applySystemLanguage();
                var oUiModel = that.getModel("ui");

                that._applyODataLanguageHeaders();

                if (oUiModel) {
                    oUiModel.setProperty("/language", sLanguage);
                }
            };
            window.addEventListener("languagechange", this._systemLanguageChangeHandler);
        },

        _applyODataLanguageHeaders: function () {
            var oModel = this.getModel();

            if (oModel && oModel.changeHttpHeaders) {
                oModel.changeHttpHeaders(LanguageHeaders.getCurrentLanguageHeaders());
            }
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
                language: oUiModel.getProperty("/language") || this._getSystemLanguage(),
                themeMode: bDark ? "dark" : "light"
            });
        }
    });
});
