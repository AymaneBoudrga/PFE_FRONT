sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "com/universap/po/purchaseorderpfe/util/UploadService",
    "com/universap/po/purchaseorderpfe/util/PreviewModelBuilder"
], function (
    Controller,
    MessageToast,
    UploadService,
    PreviewModelBuilder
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
            var that = this;

            this._selectedFile = null;
            this._parsedPayload = null;
            this._model().setData(oInitialState);

            // The empty drop zone is rendered again after reset, so we rebind native drag events.
            setTimeout(function () {
                that._attachDropZoneEvents();
            }, 0);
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

            if (!oDropZone || !oDomRef || this._dropZoneDomRef === oDomRef) {
                return;
            }

            this._detachDropZoneEvents();

            this._dropZoneDomRef = oDomRef;
            this._boundDragEnter = this._onDragEnter.bind(this);
            this._boundDragOver = this._onDragOver.bind(this);
            this._boundDragLeave = this._onDragLeave.bind(this);
            this._boundDrop = this._onDrop.bind(this);
            this._boundZoneClick = this.onBrowseFile.bind(this);
            this._boundDocumentDragOver = this._preventWindowDrop.bind(this);
            this._boundDocumentDrop = this._preventWindowDrop.bind(this);

            oDomRef.addEventListener("click", this._boundZoneClick);
            oDomRef.addEventListener("dragenter", this._boundDragEnter);
            oDomRef.addEventListener("dragover", this._boundDragOver);
            oDomRef.addEventListener("dragleave", this._boundDragLeave);
            oDomRef.addEventListener("drop", this._boundDrop);

            document.addEventListener("dragover", this._boundDocumentDragOver);
            document.addEventListener("drop", this._boundDocumentDrop);
        },

        _detachDropZoneEvents: function () {
            if (this._dropZoneDomRef) {
                this._dropZoneDomRef.removeEventListener("click", this._boundZoneClick);
                this._dropZoneDomRef.removeEventListener("dragenter", this._boundDragEnter);
                this._dropZoneDomRef.removeEventListener("dragover", this._boundDragOver);
                this._dropZoneDomRef.removeEventListener("dragleave", this._boundDragLeave);
                this._dropZoneDomRef.removeEventListener("drop", this._boundDrop);
            }

            if (this._boundDocumentDragOver) {
                document.removeEventListener("dragover", this._boundDocumentDragOver);
            }

            if (this._boundDocumentDrop) {
                document.removeEventListener("drop", this._boundDocumentDrop);
            }

            this._dropZoneDomRef = null;
            this._boundDocumentDragOver = null;
            this._boundDocumentDrop = null;
        },

        _preventWindowDrop: function (oEvent) {
            if (this._hasFilePayload(oEvent)) {
                oEvent.preventDefault();
            }
        },

        _setDropZoneHighlight: function (bActive) {
            var oDropZone = this.byId("dropZone");

            if (!oDropZone) {
                return;
            }

            if (bActive) {
                oDropZone.addStyleClass("uploadDropZoneActive");
                return;
            }

            oDropZone.removeStyleClass("uploadDropZoneActive");
        },

        _hasFilePayload: function (oEvent) {
            var oDataTransfer = oEvent && oEvent.dataTransfer;
            var aTypes = oDataTransfer && oDataTransfer.types;

            if (!aTypes) {
                return false;
            }

            return Array.prototype.indexOf.call(aTypes, "Files") > -1;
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
            this._set("/contentState", "empty");
            this._set("/successRows", []);
            this._set("/failedRows", []);
            this._set("/successCount", 0);
            this._set("/failedCount", 0);
            this._set("/isParsing", true);
            this._set("/isUploading", false);
            this._set("/previewSummary", "");
            this._set("/previewMode", "");
            this._set("/previewTabs", []);
            this._set("/selectedFileName", oFile.name);
            this._set("/fileMetaText", this._formatFileSize(oFile.size) + " · parsing preview");
            this._setStatus("Information", "Preparing an inline preview for " + oFile.name + ".", true);

            UploadService.parseFile(oFile)
                .then(function (oResult) {
                    that._parsedPayload = oResult.payload;

                    that._setFileMeta(oFile, oResult.meta);
                    that._set("/contentState", "preview");
                    that._set("/previewSummary", oResult.preview.summary);
                    that._set("/previewMode", oResult.meta.mode);
                    that._set("/previewTabs", oResult.preview.tabs || []);
                    that._setStatus(
                        "Success",
                        "Preview loaded automatically. Review the data below, then click Import when you are ready.",
                        true
                    );
                })
                .catch(function (oError) {
                    that._parsedPayload = null;
                    that._set("/contentState", "error");
                    that._set("/previewSummary", "");
                    that._set("/previewMode", "");
                    that._set("/previewTabs", []);
                    that._set("/fileMetaText", that._formatFileSize(oFile.size) + " · preview unavailable");
                    that._setStatus("Error", oError.message || "Could not parse the selected file.", true);
                })
                .finally(function () {
                    that._set("/isParsing", false);
                });
        },

        _normalizeResultRows: function (aRows) {
            return (aRows || []).map(function (oRow) {
                var sPoNumber = oRow.poCreated || oRow.poInput || "";

                return {
                    action: oRow.action || "PROCESS",
                    poInput: oRow.poInput || "(new)",
                    poCreated: oRow.poCreated || "",
                    poNumber: sPoNumber,
                    hasPoDetails: !!sPoNumber,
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
            if (!this._hasFilePayload(oEvent)) {
                return;
            }
            oEvent.preventDefault();
            this._setDropZoneHighlight(true);
        },

        _onDragOver: function (oEvent) {
            if (!this._hasFilePayload(oEvent)) {
                return;
            }
            oEvent.preventDefault();
            oEvent.stopPropagation();
            if (oEvent.dataTransfer) {
                oEvent.dataTransfer.dropEffect = "copy";
            }
            this._setDropZoneHighlight(true);
        },

        _onDragLeave: function (oEvent) {
            if (!this._hasFilePayload(oEvent)) {
                return;
            }
            if (oEvent.relatedTarget && this._dropZoneDomRef && this._dropZoneDomRef.contains(oEvent.relatedTarget)) {
                return;
            }
            this._setDropZoneHighlight(false);
        },

        _onDrop: function (oEvent) {
            var oFile;

            if (!this._hasFilePayload(oEvent)) {
                return;
            }

            oEvent.preventDefault();
            oEvent.stopPropagation();
            this._setDropZoneHighlight(false);
            oFile = oEvent.dataTransfer && oEvent.dataTransfer.files && oEvent.dataTransfer.files[0];

            if (oFile) {
                this._handleSelectedFile(oFile);
            }
        },

        onBrowseFile: function () {
            this._openFilePicker();
        },

        onToggleTheme: function () {
            this.getOwnerComponent().toggleThemeMode();
        },

        onShowPurchaseOrders: function () {
            this.getOwnerComponent().getRouter().navTo("purchaseOrders");
        },

        _refreshPreviewTabAtPath: function (sTabPath) {
            var oModel = this._model();
            var oTab = oModel.getProperty(sTabPath);

            if (!oTab) {
                return;
            }

            oModel.setProperty(sTabPath, PreviewModelBuilder.refreshTab(oTab));
        },

        onPreviewSearch: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sTabPath;

            if (!oContext) {
                return;
            }

            sTabPath = oContext.getPath();
            this._set(sTabPath + "/searchQuery", oEvent.getParameter("newValue") || "");
            this._refreshPreviewTabAtPath(sTabPath);
        },

        onPreviewFilterColumn: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sTabPath;

            if (!oContext) {
                return;
            }

            sTabPath = oContext.getPath();
            this._set(sTabPath + "/filterKey", oEvent.getParameter("selectedItem").getKey());
            this._refreshPreviewTabAtPath(sTabPath);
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

        onOpenProcessedPurchaseOrder: function (oEvent) {
            var oRow = oEvent.getSource().getBindingContext("upload").getObject();

            if (!oRow || !oRow.poNumber) {
                MessageToast.show("No purchase order number is available for this row.");
                return;
            }

            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: oRow.poNumber
            });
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
