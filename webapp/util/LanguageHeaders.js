sap.ui.define([], function () {
    "use strict";

    function _getUi5Configuration() {
        return typeof sap !== "undefined" && sap.ui && sap.ui.getCore && sap.ui.getCore().getConfiguration &&
            sap.ui.getCore().getConfiguration();
    }

    function _firstTextValue() {
        var iIndex;
        var vValue;

        for (iIndex = 0; iIndex < arguments.length; iIndex++) {
            vValue = arguments[iIndex];

            if (vValue !== undefined && vValue !== null && String(vValue).trim()) {
                return String(vValue).trim();
            }
        }

        return "";
    }

    function getCurrentLanguage() {
        var oConfig = _getUi5Configuration();
        var sLanguageTag = oConfig && oConfig.getLanguageTag && oConfig.getLanguageTag();
        var sLanguage = oConfig && oConfig.getLanguage && oConfig.getLanguage();
        var sBrowserLanguage = typeof navigator !== "undefined" &&
            (navigator.language || navigator.userLanguage || navigator.browserLanguage);

        return _firstTextValue(sLanguageTag, sLanguage, sBrowserLanguage, "en") || "en";
    }

    function getSapLanguageCode() {
        return getCurrentLanguage().toLowerCase().indexOf("fr") === 0 ? "FR" : "EN";
    }

    function getCurrentLanguageHeaders() {
        var sLanguage = getCurrentLanguage();
        var sSapLanguage = getSapLanguageCode();

        // Propagate the UI language to ABAP Cloud so backend messages and
        // downstream SAP S/4HANA OData messages can be localized consistently.
        return {
            "Accept-Language": sLanguage,
            "X-User-Language": sLanguage,
            "SAP-Language": sSapLanguage,
            "X-SAP-Language": sSapLanguage
        };
    }

    function mergeWithCurrentLanguageHeaders(oHeaders) {
        return Object.assign({}, oHeaders || {}, getCurrentLanguageHeaders());
    }

    return {
        getCurrentLanguage: getCurrentLanguage,
        getSapLanguageCode: getSapLanguageCode,
        getCurrentLanguageHeaders: getCurrentLanguageHeaders,
        mergeWithCurrentLanguageHeaders: mergeWithCurrentLanguageHeaders
    };
});
