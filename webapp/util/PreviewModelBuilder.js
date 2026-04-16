sap.ui.define([], function () {
    "use strict";

    function _escapeHtml(vValue) {
        return String(vValue === undefined || vValue === null ? "" : vValue)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function _pickColumns(aRows) {
        return Object.keys(aRows[0] || {}).filter(function (sKey) {
            return sKey !== "__source";
        });
    }

    function _buildFilterOptions(aColumns) {
        return [{
            key: "__all",
            text: "All columns"
        }].concat(aColumns.map(function (sColumn) {
            return {
                key: sColumn,
                text: sColumn
            };
        }));
    }

    function _filterRows(aRows, aColumns, sQuery, sFilterKey) {
        var sNormalizedQuery = String(sQuery || "").toLowerCase().trim();
        var aTargetColumns = sFilterKey && sFilterKey !== "__all" ? [sFilterKey] : aColumns;

        if (!sNormalizedQuery) {
            return aRows.slice();
        }

        return aRows.filter(function (oRow) {
            return aTargetColumns.some(function (sColumn) {
                return String(oRow[sColumn] === undefined || oRow[sColumn] === null ? "" : oRow[sColumn])
                    .toLowerCase()
                    .indexOf(sNormalizedQuery) !== -1;
            });
        });
    }

    function _buildPreviewHtml(aColumns, aRows) {
        var aHtml = [
            '<div class="uploadPreviewHtmlWrap"><table class="uploadPreviewHtmlTable"><thead><tr>'
        ];

        aHtml.push('<th class="uploadPreviewIndexCol">#</th>');
        aColumns.forEach(function (sColumn) {
            aHtml.push("<th>" + _escapeHtml(sColumn) + "</th>");
        });

        aHtml.push("</tr></thead><tbody>");

        aRows.forEach(function (oRow, iIndex) {
            aHtml.push("<tr>");
            aHtml.push('<td class="uploadPreviewIndexCol">' + (iIndex + 1) + "</td>");
            aColumns.forEach(function (sColumn) {
                aHtml.push("<td>" + _escapeHtml(oRow[sColumn]) + "</td>");
            });
            aHtml.push("</tr>");
        });

        if (!aRows.length) {
            aHtml.push('<tr><td colspan="' + (aColumns.length + 1) + '" class="uploadPreviewEmpty">No rows found for this section.</td></tr>');
        }

        aHtml.push("</tbody></table></div>");
        return aHtml.join("");
    }

    function _buildTabModel(oConfig) {
        var aColumns = _pickColumns(oConfig.rows);
        var aFilteredRows = _filterRows(oConfig.rows, aColumns, "", "__all");
        return {
            key: oConfig.key,
            title: oConfig.title,
            icon: oConfig.icon,
            count: oConfig.rows.length,
            filteredCount: aFilteredRows.length,
            columns: aColumns,
            sourceRows: oConfig.rows,
            searchQuery: "",
            filterKey: "__all",
            filterOptions: _buildFilterOptions(aColumns),
            tableHint: "Showing " + aFilteredRows.length + " of " + oConfig.rows.length + " rows across " + aColumns.length + " columns.",
            html: _buildPreviewHtml(aColumns, aFilteredRows)
        };
    }

    function refreshTab(oTab) {
        var aColumns = oTab.columns || [];
        var aSourceRows = oTab.sourceRows || [];
        var aFilteredRows = _filterRows(aSourceRows, aColumns, oTab.searchQuery, oTab.filterKey);

        return Object.assign({}, oTab, {
            filteredCount: aFilteredRows.length,
            tableHint: "Showing " + aFilteredRows.length + " of " + aSourceRows.length + " rows across " + aColumns.length + " columns.",
            html: _buildPreviewHtml(aColumns, aFilteredRows)
        });
    }

    function buildGenericPreview(sLabel, aRows) {
        return {
            mode: "generic",
            title: sLabel,
            summary: "Showing all " + aRows.length + " rows.",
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
            summary: aTabs.length + " populated sheets found. Each tab shows all rows.",
            tabs: aTabs
        };
    }

    return {
        buildGenericPreview: buildGenericPreview,
        buildTemplatePreview: buildTemplatePreview,
        refreshTab: refreshTab
    };
});
