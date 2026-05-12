sap.ui.define([], function () {
    "use strict";

    // Builds the upload preview model consumed by UploadPage. The preview is
    // rendered as HTML tables so every uploaded sheet can display dynamic
    // columns without creating XML table columns at runtime.
    function _escapeHtml(vValue) {
        return String(vValue === undefined || vValue === null ? "" : vValue)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/\"/g, "&quot;");
    }

    function _pickColumns(aRows) {
        // Internal parser fields start with "__" and should not appear in the
        // preview table shown to business users.
        var oSeen = {};
        var aColumns = [];

        (aRows || []).forEach(function (oRow) {
            Object.keys(oRow || {}).forEach(function (sKey) {
                if (sKey === "__source" || sKey.indexOf("__") === 0 || oSeen[sKey]) {
                    return;
                }

                oSeen[sKey] = true;
                aColumns.push(sKey);
            });
        });

        return aColumns;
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
        // Preview search can target all visible columns or one selected column
        // inside a specific sheet tab.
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
        // Values are escaped before concatenating HTML because uploaded
        // spreadsheet content is user-controlled.
        var aHtml = ['<div class="uploadPreviewHtmlWrap"><table class="uploadPreviewHtmlTable"><thead><tr>'];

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
        var sHint = "Showing " + aFilteredRows.length + " of " + oConfig.rows.length + " rows across " + aColumns.length + " columns.";

        if (oConfig.summaryNote) {
            sHint += " " + oConfig.summaryNote;
        }

        return {
            key: oConfig.key,
            title: oConfig.title,
            icon: oConfig.icon,
            count: oConfig.rows.length,
            filteredCount: aFilteredRows.length,
            columns: aColumns,
            sourceRows: oConfig.rows,
            summaryNote: oConfig.summaryNote || "",
            searchQuery: "",
            filterKey: "__all",
            filterOptions: _buildFilterOptions(aColumns),
            tableHint: sHint,
            html: _buildPreviewHtml(aColumns, aFilteredRows)
        };
    }

    /**
     * Rebuilds one preview tab after the user changes search text or the active
     * preview column. The source rows remain untouched so filters are reversible.
     */
    function refreshTab(oTab) {
        var aColumns = oTab.columns || [];
        var aSourceRows = oTab.sourceRows || [];
        var sFilterKey = aColumns.indexOf(oTab.filterKey) > -1 || oTab.filterKey === "__all" ? oTab.filterKey : "__all";
        var aFilteredRows = _filterRows(aSourceRows, aColumns, oTab.searchQuery, sFilterKey);
        var sHint = "Showing " + aFilteredRows.length + " of " + aSourceRows.length + " rows across " + aColumns.length + " columns.";

        if (oTab.summaryNote) {
            sHint += " " + oTab.summaryNote;
        }

        return Object.assign({}, oTab, {
            filteredCount: aFilteredRows.length,
            filterKey: sFilterKey,
            tableHint: sHint,
            html: _buildPreviewHtml(aColumns, aFilteredRows)
        });
    }

    /**
     * Creates the preview model for ad-hoc CSV/XLSX uploads that are not based
     * on the official template workbook.
     */
    function buildGenericPreview(sLabel, aRows, oValidation) {
        return {
            mode: "generic",
            title: sLabel,
            summary: "CREATE groups use ID. UPDATE groups use Purchase Order and ignore any leftover ID. " + (oValidation && oValidation.summaryText || "Showing all rows."),
            tabs: [
                _buildTabModel({
                    key: "generic",
                    title: sLabel,
                    icon: "sap-icon://table-view",
                    rows: aRows,
                    summaryNote: "Rows show derived Flow and Group Key values before the backend applies final grouping."
                })
            ]
        };
    }

    /**
     * Creates the preview model for official template uploads. Each populated
     * workbook sheet becomes one tab that mirrors the target payload section.
     */
    function buildTemplatePreview(oPayload, oSheetMap, oValidation) {
        // Template previews keep one tab per non-empty workbook sheet. Notes make
        // the CREATE/UPDATE grouping rules visible before import.
        var aTabs = Object.keys(oSheetMap).reduce(function (aAccumulator, sSheetName) {
            var oSheetMeta = oSheetMap[sSheetName];
            var aRows = oPayload[oSheetMeta.key] || [];
            var sNote;

            if (!aRows.length) {
                return aAccumulator;
            }

            sNote = oSheetMeta.key === "headers" ?
                "CREATE rows are grouped by ID. UPDATE rows are grouped by Purchase Order." :
                "Rows show a derived Group Key only. The backend remains the source of truth for grouping.";

            if (oSheetMeta.key !== "headers" && oSheetMeta.key !== "items") {
                sNote += " UPDATE deep-child changes are flagged because they are not supported by the backend.";
            }

            aAccumulator.push(_buildTabModel({
                key: oSheetMeta.key,
                title: oSheetMeta.label,
                icon: oSheetMeta.icon,
                rows: aRows,
                summaryNote: sNote
            }));

            return aAccumulator;
        }, []);

        return {
            mode: "template",
            title: "Template preview",
            summary: "CREATE uses ID with blank Purchase Order. UPDATE uses Purchase Order and ignores any leftover ID. " + (oValidation && oValidation.summaryText || ""),
            tabs: aTabs
        };
    }

    return {
        buildGenericPreview: buildGenericPreview,
        buildTemplatePreview: buildTemplatePreview,
        refreshTab: refreshTab
    };
});
