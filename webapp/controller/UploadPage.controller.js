sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/m/IconTabBar",
    "sap/m/IconTabFilter",
    "sap/m/VBox",
    "sap/m/HBox",
    "sap/m/Title",
    "sap/m/Text",
    "sap/m/ObjectStatus",
    "sap/m/Table",
    "sap/m/Column",
    "sap/m/ColumnListItem",
    "com/universap/po/purchaseorderpfe/util/UploadService"
], function (
    Controller,
    MessageToast,
    IconTabBar,
    IconTabFilter,
    VBox,
    HBox,
    Title,
    Text,
    ObjectStatus,
    Table,
    Column,
    ColumnListItem,
    UploadService
) {
    "use strict";

    return Controller.extend("com.universap.po.purchaseorderpfe.controller.UploadPage", {

        onInit: function () {
            this._resetUploadState();
        },

        onAfterRendering: function () {
            this._attachDropZoneEvents();
        },

        onExit: function () {
            this._detachDropZoneEvents();
        },

        _model: function () {
            return this.getOwnerComponent().getModel("upload");
        },

        _set: function (sPath, vValue) {
            this._model().setProperty(sPath, vValue);
        },

        _resetUploadState: function () {
            var oInitialState = this.getOwnerComponent().getUploadInitialState();
            this._selectedFile = null;
            this._parsedPayload = null;
            this._previewData = null;
            this._model().setData(oInitialState);
            this._renderPreview();
        },

        _formatFileSize: function (iSize) {
            if (iSize >= 1024 * 1024) {
                return (iSize / 1024 / 1024).toFixed(1) + " MB";
            }
            return Math.max(1, Math.round(iSize / 1024)) + " KB";
        },

        _formatFileDate: function (iTimestamp) {
            if (!iTimestamp) {
                return "";
            }
            return new Date(iTimestamp).toLocaleString();
        },

        _attachDropZoneEvents: function () {
            var oDropZone = this.byId("dropZone");
            var oDomRef = oDropZone && oDropZone.getDomRef();

            if (!oDomRef || this._dropZoneDomRef === oDomRef) {
                return;
            }

            this._detachDropZoneEvents();

            this._dropZoneDomRef = oDomRef;
            this._boundDragEnter = this._onDragEnter.bind(this);
            this._boundDragOver = this._onDragOver.bind(this);
            this._boundDragLeave = this._onDragLeave.bind(this);
            this._boundDrop = this._onDrop.bind(this);
            this._boundZoneClick = this.onBrowseFile.bind(this);

            oDomRef.addEventListener("dragenter", this._boundDragEnter);
            oDomRef.addEventListener("dragover", this._boundDragOver);
            oDomRef.addEventListener("dragleave", this._boundDragLeave);
            oDomRef.addEventListener("drop", this._boundDrop);
            oDomRef.addEventListener("click", this._boundZoneClick);
        },

        _detachDropZoneEvents: function () {
            if (!this._dropZoneDomRef) {
                return;
            }

            this._dropZoneDomRef.removeEventListener("dragenter", this._boundDragEnter);
            this._dropZoneDomRef.removeEventListener("dragover", this._boundDragOver);
            this._dropZoneDomRef.removeEventListener("dragleave", this._boundDragLeave);
            this._dropZoneDomRef.removeEventListener("drop", this._boundDrop);
            this._dropZoneDomRef.removeEventListener("click", this._boundZoneClick);

            this._dropZoneDomRef = null;
        },

        _setStatus: function (sType, sText, bVisible) {
            this._set("/statusType", sType || "Information");
            this._set("/statusText", sText || "");
            this._set("/statusVisible", bVisible !== false);
        },

        _setFileMeta: function (oFile, oMeta) {
            var aParts = [
                this._formatFileSize(oFile.size),
                this._formatFileDate(oFile.lastModified),
                (oMeta && oMeta.mode === "template" ? "template workbook" : "ready to import")
            ].filter(Boolean);

            this._set("/selectedFileName", oFile.name);
            this._set("/fileMetaText", aParts.join(" · "));
        },

        _openFilePicker: function () {
            var that = this;
            var oInput = document.createElement("input");

            oInput.type = "file";
            oInput.accept = ".csv,.xlsx,.xls";
            oInput.style.display = "none";
            document.body.appendChild(oInput);

            oInput.addEventListener("change", function (oEvent) {
                var oFile = oEvent.target.files && oEvent.target.files[0];
                document.body.removeChild(oInput);
                if (oFile) {
                    that._handleSelectedFile(oFile);
                }
            });

            setTimeout(function () {
                oInput.click();
            }, 50);
        },

        _handleSelectedFile: function (oFile) {
            var that = this;

            this._selectedFile = oFile;
            this._parsedPayload = null;
            this._previewData = null;
            this._set("/contentState", "empty");
            this._set("/successRows", []);
            this._set("/failedRows", []);
            this._set("/successCount", 0);
            this._set("/failedCount", 0);
            this._set("/isParsing", true);
            this._set("/isUploading", false);
            this._set("/previewTitle", "");
            this._set("/previewSummary", "");
            this._set("/previewMode", "");
            this._set("/selectedFileName", oFile.name);
            this._set("/fileMetaText", this._formatFileSize(oFile.size) + " · parsing preview");
            this._setStatus("Information", "Preparing an inline preview for " + oFile.name + ".", true);
            this._renderPreview();

            UploadService.parseFile(oFile)
                .then(function (oResult) {
                    that._parsedPayload = oResult.payload;
                    that._previewData = oResult.preview;

                    that._setFileMeta(oFile, oResult.meta);
                    that._set("/contentState", "preview");
                    that._set("/previewTitle", oResult.preview.title);
                    that._set("/previewSummary", oResult.preview.summary);
                    that._set("/previewMode", oResult.meta.mode);
                    that._setStatus(
                        "Success",
                        "Preview loaded automatically. Review the data below, then click Import when you are ready.",
                        true
                    );
                    that._renderPreview(oResult.preview);
                })
                .catch(function (oError) {
                    that._parsedPayload = null;
                    that._previewData = null;
                    that._set("/contentState", "error");
                    that._set("/previewTitle", "");
                    that._set("/previewSummary", "");
                    that._set("/previewMode", "");
                    that._set("/fileMetaText", that._formatFileSize(oFile.size) + " · preview unavailable");
                    that._setStatus("Error", oError.message || "Could not parse the selected file.", true);
                    that._renderPreview();
                })
                .finally(function () {
                    that._set("/isParsing", false);
                });
        },

        _createPreviewTable: function (oTabData) {
            var oTable = new Table({
                width: "100%",
                growing: true,
                growingThreshold: 20,
                noDataText: "No rows found for this section.",
                fixedLayout: false,
                alternateRowColors: true
            });

            oTabData.columns.forEach(function (sColumn, iIndex) {
                oTable.addColumn(new Column({
                    header: new Text({ text: sColumn }),
                    minScreenWidth: iIndex > 1 ? "Tablet" : "Phone",
                    demandPopin: iIndex > 1
                }));
            });

            oTabData.rows.forEach(function (oRow) {
                oTable.addItem(new ColumnListItem({
                    vAlign: "Top",
                    cells: oTabData.columns.map(function (sColumn) {
                        return new Text({
                            text: oRow[sColumn] || "",
                            wrapping: true
                        });
                    })
                }));
            });

            return oTable;
        },

        _renderPreview: function (oPreviewData) {
            var oHost = this.byId("previewHost");

            if (!oHost) {
                return;
            }

            oHost.removeAllItems();

            if (!oPreviewData || !oPreviewData.tabs || !oPreviewData.tabs.length) {
                return;
            }

            if (oPreviewData.tabs.length === 1) {
                oHost.addItem(new VBox({
                    width: "100%",
                    items: [
                        new HBox({
                            justifyContent: "SpaceBetween",
                            wrap: "Wrap",
                            alignItems: "Center",
                            class: "sapUiSmallMarginBottom",
                            items: [
                                new Title({ text: oPreviewData.tabs[0].title, level: "H5" }),
                                new ObjectStatus({
                                    text: oPreviewData.tabs[0].count + " rows",
                                    state: "Information",
                                    icon: "sap-icon://table-view"
                                })
                            ]
                        }),
                        this._createPreviewTable(oPreviewData.tabs[0])
                    ]
                }));
                return;
            }

            oHost.addItem(new IconTabBar({
                expandable: false,
                class: "uploadPreviewTabs",
                items: oPreviewData.tabs.map(function (oTabData) {
                    return new IconTabFilter({
                        text: oTabData.title,
                        count: String(oTabData.count),
                        icon: oTabData.icon,
                        content: [
                            this._createPreviewTable(oTabData)
                        ]
                    });
                }, this)
            }));
        },

        _normalizeResultRows: function (aRows) {
            return (aRows || []).map(function (oRow) {
                return {
                    action: oRow.action || "PROCESS",
                    poInput: oRow.poInput || "(new)",
                    poCreated: oRow.poCreated || "",
                    sheet: oRow.sheet || "Not provided",
                    line: oRow.line || "Not provided",
                    field: oRow.field || "Not provided",
                    error: oRow.error || "",
                    fix: oRow.fix || ""
                };
            });
        },

        _showResults: function (oResult) {
            var aSuccess = this._normalizeResultRows(oResult.successRows);
            var aFailed = this._normalizeResultRows(oResult.failedRows);

            this._set("/successRows", aSuccess);
            this._set("/failedRows", aFailed);
            this._set("/successCount", aSuccess.length);
            this._set("/failedCount", aFailed.length);
            this._set("/contentState", "results");
            this._set("/fileMetaText", (aSuccess.length + aFailed.length) + " rows processed · " + aSuccess.length + " succeeded · " + aFailed.length + " failed");

            if (aFailed.length) {
                this._setStatus("Warning", "Import finished with some rows that still need attention. Review the failed rows below.", true);
            } else {
                this._setStatus("Success", "Import finished successfully. All processed rows were accepted.", true);
            }
        },

        _onDragEnter: function (oEvent) {
            oEvent.preventDefault();
            this.byId("dropZone").addStyleClass("uploadDropZoneActive");
        },

        _onDragOver: function (oEvent) {
            oEvent.preventDefault();
            this.byId("dropZone").addStyleClass("uploadDropZoneActive");
        },

        _onDragLeave: function (oEvent) {
            if (oEvent.currentTarget.contains(oEvent.relatedTarget)) {
                return;
            }
            this.byId("dropZone").removeStyleClass("uploadDropZoneActive");
        },

        _onDrop: function (oEvent) {
            var oFile;

            oEvent.preventDefault();
            this.byId("dropZone").removeStyleClass("uploadDropZoneActive");
            oFile = oEvent.dataTransfer && oEvent.dataTransfer.files && oEvent.dataTransfer.files[0];

            if (oFile) {
                this._handleSelectedFile(oFile);
            }
        },

        onBrowseFile: function () {
            this._openFilePicker();
        },

        onImportFile: function () {
            var that = this;

            if (!this._selectedFile || !this._parsedPayload) {
                this._setStatus("Warning", "Select a valid file first so the app can build a preview before import.", true);
                return;
            }

            this._set("/isUploading", true);
            this._setStatus("Information", "Importing purchase orders. This may take a moment.", true);

            UploadService.uploadPurchaseOrders(this._parsedPayload, this._selectedFile.name)
                .then(function (oResult) {
                    that._showResults(oResult);
                    MessageToast.show("Import completed.");
                })
                .catch(function (oError) {
                    that._setStatus("Error", oError.message || "Upload failed.", true);
                })
                .finally(function () {
                    that._set("/isUploading", false);
                });
        },

        onDownloadTemplate: function () {
            UploadService.downloadTemplate()
                .then(function () {
                    MessageToast.show("Template download started.");
                })
                .catch(function () {
                    MessageToast.show("Template download started.");
                });
        },

        onShowHistory: function () {
            this.getOwnerComponent().getRouter().navTo("history");
        },

        onCancelUpload: function () {
            this._resetUploadState();
            MessageToast.show("Selection cleared.");
        },

        onExportFailedRows: function () {
            var aFailed = this._model().getProperty("/failedRows") || [];
            var aColumns = ["poInput", "sheet", "line", "field", "error", "fix"];
            var aHeaders = ["Input PO", "Sheet", "Line", "Field", "Buyer-Friendly Error", "What To Do"];
            var sCsv;
            var oBlob;
            var sUrl;
            var oLink;

            if (!aFailed.length) {
                return;
            }

            sCsv = aHeaders.join(",") + "\n" + aFailed.map(function (oRow) {
                return aColumns.map(function (sColumn) {
                    var sValue = String(oRow[sColumn] || "").replace(/"/g, "\"\"");
                    return "\"" + sValue + "\"";
                }).join(",");
            }).join("\n");

            oBlob = new Blob([sCsv], {
                type: "text/csv;charset=utf-8;"
            });
            sUrl = URL.createObjectURL(oBlob);
            oLink = document.createElement("a");
            oLink.href = sUrl;
            oLink.download = "PO_Upload_Errors_" + new Date().toISOString().slice(0, 10) + ".csv";
            oLink.style.display = "none";
            document.body.appendChild(oLink);
            oLink.click();

            setTimeout(function () {
                document.body.removeChild(oLink);
                URL.revokeObjectURL(sUrl);
            }, 100);
        }
    });
});
