sap.ui.define([], function () {
    "use strict";

    var MAX_PREVIEW_ROWS = 50;
    var MAX_PREVIEW_COLUMNS = 6;

    function _pickColumns(aRows) {
        return Object.keys(aRows[0] || {}).filter(function (sKey) {
            return sKey !== "__source";
        }).slice(0, MAX_PREVIEW_COLUMNS);
    }

    function _buildRowModel(aColumns, oRow) {
        var oPreviewRow = {};

        aColumns.forEach(function (sColumn, iIndex) {
            oPreviewRow["col" + (iIndex + 1)] = oRow[sColumn] || "";
            oPreviewRow["col" + (iIndex + 1) + "Visible"] = true;
        });

        return oPreviewRow;
    }

    function _buildTabModel(oConfig) {
        var aColumns = _pickColumns(oConfig.rows);
        var oTab = {
            key: oConfig.key,
            title: oConfig.title,
            icon: oConfig.icon,
            count: oConfig.rows.length,
            tableHint: "Showing up to " + Math.min(oConfig.rows.length, MAX_PREVIEW_ROWS) + " rows and the first " + aColumns.length + " columns.",
            col1Visible: false,
            col2Visible: false,
            col3Visible: false,
            col4Visible: false,
            col5Visible: false,
            col6Visible: false,
            col1Label: "",
            col2Label: "",
            col3Label: "",
            col4Label: "",
            col5Label: "",
            col6Label: "",
            rows: []
        };

        aColumns.forEach(function (sColumn, iIndex) {
            oTab["col" + (iIndex + 1) + "Visible"] = true;
            oTab["col" + (iIndex + 1) + "Label"] = sColumn;
        });

        oTab.rows = oConfig.rows.slice(0, MAX_PREVIEW_ROWS).map(function (oRow) {
            return _buildRowModel(aColumns, oRow);
        });

        return oTab;
    }

    function buildGenericPreview(sLabel, aRows) {
        return {
            mode: "generic",
            title: sLabel,
            summary: "Showing the first " + Math.min(aRows.length, MAX_PREVIEW_ROWS) + " of " + aRows.length + " rows.",
            tabs: [
                _buildTabModel({
                    key: "generic",
                    title: sLabel,
                    icon: "sap-icon://table-view",
                    rows: aRows
                })
            ]
        };
    }

    function buildTemplatePreview(oPayload, oSheetMap) {
        var aTabs = Object.keys(oSheetMap).reduce(function (aAccumulator, sSheetName) {
            var oSheetMeta = oSheetMap[sSheetName];
            var aRows = oPayload[oSheetMeta.key] || [];

            if (!aRows.length) {
                return aAccumulator;
            }

            aAccumulator.push(_buildTabModel({
                key: oSheetMeta.key,
                title: oSheetMeta.label,
                icon: oSheetMeta.icon,
                rows: aRows
            }));

            return aAccumulator;
        }, []);

        return {
            mode: "template",
            title: "Template preview",
            summary: aTabs.length + " populated sheets found. Each tab shows up to " + MAX_PREVIEW_ROWS + " rows.",
            tabs: aTabs
        };
    }

    return {
        buildGenericPreview: buildGenericPreview,
        buildTemplatePreview: buildTemplatePreview
    };
});
