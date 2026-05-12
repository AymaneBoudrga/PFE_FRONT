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

    function _currentLanguage() {
        var oConfig = typeof sap !== "undefined" && sap.ui && sap.ui.getCore && sap.ui.getCore().getConfiguration &&
            sap.ui.getCore().getConfiguration();

        return String(
            (oConfig && oConfig.getLanguageTag && oConfig.getLanguageTag()) ||
            (oConfig && oConfig.getLanguage && oConfig.getLanguage()) ||
            (typeof navigator !== "undefined" && (navigator.language || navigator.userLanguage)) ||
            "en"
        ).toLowerCase();
    }

    function _isFrench() {
        return _currentLanguage().indexOf("fr") === 0;
    }

    var TEXTS_FR = {
        allColumns: "Toutes les colonnes",
        noRows: "Aucune ligne trouv\u00e9e pour cette section.",
        showingRows: "Affichage de {0} sur {1} lignes dans {2} colonnes.",
        showingAllRows: "Toutes les lignes sont affich\u00e9es.",
        genericSummary: "Les groupes CREATE utilisent l'ID. Les groupes UPDATE utilisent la commande d'achat et ignorent tout ID restant.",
        genericNote: "Les lignes affichent les valeurs Flux et Cl\u00e9 de groupe d\u00e9duites avant le regroupement final par le service backend.",
        templateTitle: "Aper\u00e7u du mod\u00e8le",
        templateSummary: "CREATE utilise l'ID quand Commande d'achat est vide. UPDATE utilise Commande d'achat et ignore tout ID restant.",
        headerNote: "Les lignes CREATE sont regroup\u00e9es par ID. Les lignes UPDATE sont regroup\u00e9es par commande d'achat.",
        childNote: "Les lignes affichent uniquement une cl\u00e9 de groupe d\u00e9duite. Le service backend reste la source de v\u00e9rit\u00e9 pour le regroupement.",
        deepChildNote: " Les modifications UPDATE des sous-entit\u00e9s profondes sont signal\u00e9es car elles ne sont pas prises en charge par le service backend.",
        csvPreview: "Aper\u00e7u CSV",
        excelPreview: "Aper\u00e7u Excel",
        flatFile: "Fichier plat",
        headers: "En-t\u00eates",
        items: "Postes",
        scheduleLines: "\u00c9ch\u00e9ances",
        accountAssignments: "Imputations",
        poNotes: "Textes d'en-t\u00eate",
        itemNotes: "Textes de poste",
        flow: "Flux",
        groupKey: "Cl\u00e9 de groupe",
        validation: "Validation",
        backendSupport: "Support backend",
        purchaseOrder: "Commande d'achat",
        itemNumber: "Num\u00e9ro de poste"
    };

    var TEXTS_EN = {
        allColumns: "All columns",
        noRows: "No rows found for this section.",
        showingRows: "Showing {0} of {1} rows across {2} columns.",
        showingAllRows: "Showing all rows.",
        genericSummary: "CREATE groups use ID. UPDATE groups use Purchase Order and ignore any leftover ID.",
        genericNote: "Rows show derived Flow and Group Key values before the backend applies final grouping.",
        templateTitle: "Template preview",
        templateSummary: "CREATE uses ID with blank Purchase Order. UPDATE uses Purchase Order and ignores any leftover ID.",
        headerNote: "CREATE rows are grouped by ID. UPDATE rows are grouped by Purchase Order.",
        childNote: "Rows show a derived Group Key only. The backend remains the source of truth for grouping.",
        deepChildNote: " UPDATE deep-child changes are flagged because they are not supported by the backend.",
        csvPreview: "CSV preview",
        excelPreview: "Excel preview",
        flatFile: "Flat File",
        headers: "Headers",
        items: "Items",
        scheduleLines: "Schedule Lines",
        accountAssignments: "Account Assignments",
        poNotes: "PO Notes",
        itemNotes: "Item Notes",
        flow: "Flow",
        groupKey: "Group Key",
        validation: "Validation",
        backendSupport: "Backend Support",
        purchaseOrder: "Purchase Order",
        itemNumber: "Item Number"
    };

    function _text(sKey) {
        return (_isFrench() ? TEXTS_FR : TEXTS_EN)[sKey] || TEXTS_EN[sKey] || sKey;
    }

    function _format(sText) {
        var aArgs = Array.prototype.slice.call(arguments, 1);

        return String(sText || "").replace(/\{(\d+)\}/g, function (sMatch, sIndex) {
            return aArgs[Number(sIndex)] !== undefined ? aArgs[Number(sIndex)] : sMatch;
        });
    }

    function _localizedPreviewLabel(sLabel) {
        var oLabels = {
            "CSV preview": "csvPreview",
            "Excel preview": "excelPreview",
            "Flat File": "flatFile",
            "Headers": "headers",
            "Items": "items",
            "Schedule Lines": "scheduleLines",
            "Account Assignments": "accountAssignments",
            "PO Notes": "poNotes",
            "Item Notes": "itemNotes",
            "Flow": "flow",
            "Group Key": "groupKey",
            "Validation": "validation",
            "Backend Support": "backendSupport",
            "Purchase Order": "purchaseOrder",
            "Item Number": "itemNumber"
        };

        return oLabels[sLabel] ? _text(oLabels[sLabel]) : sLabel;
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
            text: _text("allColumns")
        }].concat(aColumns.map(function (sColumn) {
            return {
                key: sColumn,
                text: _localizedPreviewLabel(sColumn)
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
            aHtml.push("<th>" + _escapeHtml(_localizedPreviewLabel(sColumn)) + "</th>");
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
            aHtml.push('<tr><td colspan="' + (aColumns.length + 1) + '" class="uploadPreviewEmpty">' + _escapeHtml(_text("noRows")) + "</td></tr>");
        }

        aHtml.push("</tbody></table></div>");
        return aHtml.join("");
    }

    function _buildTabModel(oConfig) {
        var aColumns = _pickColumns(oConfig.rows);
        var aFilteredRows = _filterRows(oConfig.rows, aColumns, "", "__all");
        var sHint = _format(_text("showingRows"), aFilteredRows.length, oConfig.rows.length, aColumns.length);

        if (oConfig.summaryNote) {
            sHint += " " + oConfig.summaryNote;
        }

        return {
            key: oConfig.key,
            title: _localizedPreviewLabel(oConfig.title),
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
        var sHint = _format(_text("showingRows"), aFilteredRows.length, aSourceRows.length, aColumns.length);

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
            title: _localizedPreviewLabel(sLabel),
            summary: _text("genericSummary") + " " + (oValidation && oValidation.summaryText || _text("showingAllRows")),
            tabs: [
                _buildTabModel({
                    key: "generic",
                    title: sLabel,
                    icon: "sap-icon://table-view",
                    rows: aRows,
                    summaryNote: _text("genericNote")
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

            sNote = oSheetMeta.key === "headers" ? _text("headerNote") : _text("childNote");

            if (oSheetMeta.key !== "headers" && oSheetMeta.key !== "items") {
                sNote += _text("deepChildNote");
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
            title: _text("templateTitle"),
            summary: _text("templateSummary") + " " + (oValidation && oValidation.summaryText || ""),
            tabs: aTabs
        };
    }

    return {
        buildGenericPreview: buildGenericPreview,
        buildTemplatePreview: buildTemplatePreview,
        refreshTab: refreshTab
    };
});
