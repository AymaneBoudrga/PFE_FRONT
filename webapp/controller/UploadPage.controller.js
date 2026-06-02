sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/MessageToast",
    "sap/m/BusyDialog",
    "com/universap/po/purchaseorderpfe/util/UploadService",
    "com/universap/po/purchaseorderpfe/util/PreviewModelBuilder"
], function (
    Controller,
    MessageToast,
    BusyDialog,
    UploadService,
    PreviewModelBuilder
) {
    "use strict";

    // Upload landing page controller. It handles file selection/drag-drop,
    // builds an inline preview through UploadService + PreviewModelBuilder, runs
    // the import call, and presents row-level success/error results.
    return Controller.extend("com.universap.po.purchaseorderpfe.controller.UploadPage", {

        onInit: function () {
            this._resetUploadState();
        },

        onAfterRendering: function () {
            this._attachDropZoneEvents();
            this._attachCustomFieldInputSync();
        },

        onExit: function () {
            this._detachDropZoneEvents();
            this._stopProcessingDialogMessages();
            if (this._busyDialog) {
                this._busyDialog.destroy();
                this._busyDialog = null;
            }
        },

        _model: function () {
            return this.getOwnerComponent().getModel("upload");
        },

        _set: function (sPath, vValue) {
            this._model().setProperty(sPath, vValue);
        },

        _text: function (sKey, aArgs) {
            return this.getOwnerComponent().getText(sKey, aArgs);
        },

        _resetUploadState: function () {
            // Clear both UI model state and private parse cache. A timeout
            // re-attaches DOM drop events after the view rerenders.
            var oInitialState = this.getOwnerComponent().getUploadInitialState();
            var that = this;

            this._selectedFile = null;
            this._parsedPayload = null;
            this._parsedValidation = null;
            this._model().setData(oInitialState);
            this._setCustomFieldCountText();

            setTimeout(function () {
                that._attachDropZoneEvents();
            }, 0);
        },

        _createCustomFieldRow: function () {
            return {
                rowId: String(Date.now()) + "-" + Math.random().toString(36).slice(2),
                entity: "HEADER",
                selectedTargetKey: "",
                targetKey: "",
                id: "",
                purchaseOrder: "",
                purchaseOrderItem: "",
                odataName: "",
                label: "",
                edmType: "",
                valueType: "STRING",
                nullable: true,
                maxLength: "",
                fieldOptions: this._fieldOptionsForEntity("HEADER"),
                itemOptions: [],
                value: "",
                valueInputType: "Text",
                valuePlaceholder: this._text("bulkEditEnterOrSelect"),
                valueState: "None",
                valueStateText: ""
            };
        },

        _setCustomFieldCountText: function () {
            var iCount = (this._model().getProperty("/selectedCustomFields") || []).filter(function (oField) {
                return oField && oField.odataName;
            }).length;

            this._set("/customFieldCountText", iCount ? this._text("customFieldsIncluded", [iCount]) : this._text("customFieldsNone"));
        },

        _normalizeAvailableCustomFields: function (aFields) {
            return (Array.isArray(aFields) ? aFields : []).filter(function (oField) {
                return oField && (oField.entity === "HEADER" || oField.entity === "ITEM") && oField.odataName;
            }).map(function (oField) {
                var sValueType = ["STRING", "NUMBER", "BOOLEAN", "DATE"].indexOf(oField.valueType) > -1 ? oField.valueType : "STRING";

                return {
                    entity: oField.entity,
                    odataName: oField.odataName,
                    label: oField.label || oField.odataName,
                    edmType: oField.edmType || "",
                    valueType: sValueType,
                    templateSheet: oField.templateSheet || "",
                    nullable: !!oField.nullable,
                    maxLength: oField.maxLength || "",
                    text: (oField.label || oField.odataName) + " (" + oField.odataName + ")"
                };
            }).sort(function (oLeft, oRight) {
                return oLeft.text.localeCompare(oRight.text);
            });
        },

        _loadAvailableCustomFields: function () {
            var that = this;

            this._set("/availableCustomFields", []);
            this._set("/customFieldsError", "");
            this._set("/customFieldsLoading", true);

            UploadService.fetchAvailableCustomFields()
                .then(function (aFields) {
                    that._set("/availableCustomFields", that._normalizeAvailableCustomFields(aFields));
                })
                .catch(function () {
                    that._set("/customFieldsError", that._text("customFieldsLoadError"));
                    that._setStatus("Warning", that._text("customFieldsLoadError"), true);
                })
                .finally(function () {
                    that._set("/customFieldsLoading", false);
                });
        },

        _fieldOptionsForEntity: function (sEntity) {
            return (this._model().getProperty("/availableCustomFields") || []).filter(function (oField) {
                return oField.entity === sEntity;
            });
        },

        // Builds the target picker for manual custom fields from the parsed
        // payload so users attach extension values to a header or specific item.
        _buildCustomFieldTargetOptions: function (oPayload) {
            var oSeen = Object.create(null);

            return ((oPayload && oPayload.headers) || []).reduce(function (aOptions, oHeader) {
                var sId = String(oHeader.id || "").trim();
                var sPurchaseOrder = String(oHeader.purchase_order || "").trim();
                var sKey;

                if (sPurchaseOrder) {
                    sKey = "UPDATE::" + sPurchaseOrder;
                    if (!oSeen[sKey]) {
                        oSeen[sKey] = true;
                        aOptions.push({
                            key: sKey,
                            flow: "UPDATE",
                            id: "",
                            purchaseOrder: sPurchaseOrder,
                            text: this._text("uploadCustomFieldTargetUpdate", [sPurchaseOrder])
                        });
                    }
                } else if (sId) {
                    sKey = "CREATE::" + sId;
                    if (!oSeen[sKey]) {
                        oSeen[sKey] = true;
                        aOptions.push({
                            key: sKey,
                            flow: "CREATE",
                            id: sId,
                            purchaseOrder: "",
                            text: this._text("uploadCustomFieldTargetCreate", [sId])
                        });
                    }
                }

                return aOptions;
            }.bind(this), []);
        },

        _getTargetOption: function (sKey) {
            return (this._model().getProperty("/customFieldTargetOptions") || []).find(function (oOption) {
                return oOption.key === sKey;
            }) || null;
        },

        _buildItemOptionsForTarget: function (oTarget) {
            if (!oTarget) {
                return [];
            }

            return ((this._parsedPayload && this._parsedPayload.items) || []).filter(function (oItem) {
                if (oTarget.purchaseOrder) {
                    return String(oItem.purchase_order || "").trim() === oTarget.purchaseOrder;
                }

                return String(oItem.id || "").trim() === oTarget.id;
            }).map(function (oItem) {
                var sItem = String(oItem.purchase_order_item || "").trim();
                var sMaterial = String(oItem.material || "").trim();

                return {
                    key: sItem,
                    purchaseOrderItem: sItem,
                    text: this._text("uploadCustomFieldItemTarget", [sItem, sMaterial ? " - " + sMaterial : ""])
                };
            }.bind(this));
        },

        _getSelectedFieldMetadata: function (oFieldRow) {
            return (this._model().getProperty("/availableCustomFields") || []).find(function (oField) {
                return oField.entity === oFieldRow.entity && oField.odataName === oFieldRow.odataName;
            }) || null;
        },

        _targetKeyForCustomField: function (oField) {
            if (oField.purchaseOrder) {
                return "UPDATE::" + oField.purchaseOrder;
            }

            if (oField.id) {
                return "CREATE::" + oField.id;
            }

            return "";
        },

        _decorateCustomFieldRows: function (aFields) {
            return (Array.isArray(aFields) ? aFields : []).map(function (oField, iIndex) {
                var sTargetKey = this._targetKeyForCustomField(oField);
                var oTarget = this._getTargetOption(sTargetKey);
                var aFieldOptions = this._fieldOptionsForEntity(oField.entity || "HEADER");
                var oMetadata = aFieldOptions.find(function (oOption) {
                    return oOption.odataName === oField.odataName;
                }) || {};

                return Object.assign({
                    rowId: "custom-" + iIndex + "-" + Date.now(),
                    entity: "HEADER",
                    selectedTargetKey: sTargetKey,
                    targetKey: sTargetKey,
                    id: "",
                    purchaseOrder: "",
                    purchaseOrderItem: "",
                    odataName: "",
                    label: "",
                    edmType: "",
                    valueType: "STRING",
                    nullable: true,
                    maxLength: "",
                    value: "",
                    valueInputType: "Text",
                    valuePlaceholder: this._text("bulkEditEnterOrSelect"),
                    valueState: "None",
                    valueStateText: "",
                    targetLabel: ""
                }, oField, {
                    selectedTargetKey: sTargetKey,
                    targetKey: sTargetKey,
                    targetLabel: oField.purchaseOrder ?
                        this._text("uploadCustomFieldTargetUpdate", [oField.purchaseOrder]) :
                        (oField.id ? this._text("uploadCustomFieldTargetCreate", [oField.id]) : ""),
                    label: oMetadata.label || oField.label || oField.odataName,
                    edmType: oMetadata.edmType || oField.edmType || "",
                    nullable: oMetadata.nullable !== undefined ? !!oMetadata.nullable : !!oField.nullable,
                    maxLength: oMetadata.maxLength || oField.maxLength || "",
                    fieldOptions: aFieldOptions,
                    itemOptions: this._buildItemOptionsForTarget(oTarget),
                    valueInputType: (oMetadata.valueType || oField.valueType) === "NUMBER" ? "Number" : ((oMetadata.valueType || oField.valueType) === "DATE" ? "Date" : "Text"),
                    valuePlaceholder: oMetadata.maxLength && (oMetadata.valueType || oField.valueType) === "STRING" ? "Enter value, max " + oMetadata.maxLength + " chars" : "Enter value",
                    value: oField.value === undefined || oField.value === null ? "" : String(oField.value)
                });
            }.bind(this));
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

        _friendlyUploadMessage: function (sMessage, sFallback) {
            // Backend/service messages can be very technical. This keeps the UI
            // actionable while preserving row-level details in exported results.
            var sText = String(sMessage || "").trim();
            var sLower = sText.toLowerCase();

            if (!sText) {
                return sFallback || "Please review the row and try again.";
            }

            if (/file is empty|empty file|no data rows|not contain enough rows/.test(sLower)) {
                return this._text("uploadEmptyFile");
            }

            if (/backend connectivity|authorization issue/.test(sLower)) {
                return sFallback || sText;
            }

            if (/xml stream|cx_sxml_parse_error|malformed syntax|bad request/.test(sLower)) {
                return "Some values in this row could not be understood. Please review the row and try again.";
            }

            if (/csrf|forbidden|unauthorized|authorization|authenticate/.test(sLower)) {
                return "You do not currently have access to complete this import.";
            }

            if (/timeout|gateway|destination|refused|connect/.test(sLower)) {
                return "The system is temporarily unavailable. Please try again in a moment.";
            }

            return sText;
        },

        getReadableMessage: function (oResult) {
            var sDirect = oResult.userMessage || oResult.user_message;
            var sRaw;
            var oParsed;
            var sParsedMessage;

            sRaw = oResult.message || oResult.technicalMessage || "";
            oParsed = this._parseSapErrorPayload(sRaw);
            sParsedMessage = (
                oParsed &&
                oParsed.error &&
                oParsed.error.message
            ) || (
                oParsed &&
                oParsed.error &&
                oParsed.error.details &&
                oParsed.error.details[0] &&
                oParsed.error.details[0].message
            ) || "";

            if (sDirect) {
                if (sParsedMessage && (this._isTechnicalWrapperMessage(sDirect) || this._isGenericSapFieldMessage(sDirect))) {
                    return sParsedMessage;
                }

                return this._cleanUserMessage(sDirect);
            }

            return sParsedMessage || this._cleanUserMessage(sRaw) || "Upload failed.";
        },

        getFixHint: function (oResult) {
            return (
                oResult.fixHint ||
                oResult.fix_hint ||
                "Correct the highlighted value in the Excel template and upload again."
            );
        },

        _cleanUserMessage: function (sMessage) {
            return String(sMessage || "")
                .replace(/\s*\[SAP code:[^\]]+\]/gi, "")
                .replace(/\s*\[Target:[^\]]+\]/gi, "")
                .replace(/\s*History persistence warning:.*$/i, "")
                .trim();
        },

        _isTechnicalWrapperMessage: function (sMessage) {
            return /faulty account assignments|\[SAP code:|\[Target:|History persistence warning:/i.test(String(sMessage || ""));
        },

        _isGenericSapFieldMessage: function (sMessage) {
            return /SAP a détecté une erreur sur le champ|SAP detected an error on field|SAP a retourné une erreur|SAP returned an error/i.test(String(sMessage || ""));
        },

        _parseSapErrorPayload: function (sText) {
            var sRaw = String(sText || "").trim();
            var iStart;
            var iEnd;

            if (!sRaw) {
                return null;
            }

            try {
                return JSON.parse(sRaw);
            } catch (oError) {
                iStart = sRaw.indexOf("{");
                iEnd = sRaw.lastIndexOf("}");

                if (iStart === -1 || iEnd <= iStart) {
                    return null;
                }

                try {
                    return JSON.parse(sRaw.slice(iStart, iEnd + 1));
                } catch (oNestedError) {
                    return null;
                }
            }
        },

        _attachDropZoneEvents: function () {
            // UI5 controls do not expose native file-drop events here, so the
            // controller binds DOM listeners directly and cleans them up on exit.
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

        formatSourceReference: function (sSheet, sLine, sItem) {
            var aParts = [];

            if (sSheet) {
                aParts.push(this._text("uploadSourceSheet", [sSheet]));
            }

            if (sLine) {
                aParts.push(this._text("uploadSourceLine", [sLine]));
            }

            if (sItem) {
                aParts.push(this._text("uploadSourceItem", [sItem]));
            }

            return aParts.length ? aParts.join(" · ") : this._text("uploadSourceLocationUnavailable");
        },

        formatResultStateText: function (bSuccess) {
            return this._text(bSuccess ? "uploadResultStateSuccess" : "uploadResultStateNeedsReview");
        },

        formatResultState: function (bSuccess) {
            return bSuccess ? "Success" : "Error";
        },

        formatUploadProcessedText: function (iCount) {
            return this._text("uploadProcessed", [iCount || 0]);
        },

        formatUploadSucceededText: function (iCount) {
            return this._text("uploadSucceeded", [iCount || 0]);
        },

        formatUploadFailedText: function (iCount) {
            return this._text("uploadFailed", [iCount || 0]);
        },

        formatUploadBlockingIssuesText: function (iCount) {
            return this._text("uploadBlockingIssues", [iCount || 0]);
        },

        formatUploadWarningsText: function (iCount) {
            return this._text("uploadWarnings", [iCount || 0]);
        },

        formatValidationIssueLocation: function (sFlowType, sGroupKey) {
            return [sFlowType, sGroupKey ? this._text("uploadSourceGroup", [sGroupKey]) : ""].filter(Boolean).join(" · ");
        },

        _getBusyDialog: function () {
            if (!this._busyDialog) {
                this._busyDialog = new BusyDialog({
                    title: this._text("uploadProcessingTitle"),
                    text: this._text("uploadProcessingText")
                });
                this.getView().addDependent(this._busyDialog);
            }

            return this._busyDialog;
        },

        _startProcessingDialogMessages: function () {
            var that = this;
            var aMessages = [
                this._text("uploadProcessingText"),
                this._text("uploadProcessingReviewing"),
                this._text("uploadProcessingSending"),
                this._text("uploadProcessingWrappingUp")
            ];
            var iIndex = 0;

            this._stopProcessingDialogMessages();
            this._getBusyDialog().setText(aMessages[0]);

            this._processingDialogTimer = setInterval(function () {
                iIndex = (iIndex + 1) % aMessages.length;
                that._getBusyDialog().setText(aMessages[iIndex]);
            }, 1700);
        },

        _stopProcessingDialogMessages: function () {
            if (this._processingDialogTimer) {
                clearInterval(this._processingDialogTimer);
                this._processingDialogTimer = null;
            }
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

        // Main file-selection pipeline. It resets stale result state, parses the
        // file through UploadService, loads custom-field metadata, and prepares
        // the preview tabs shown before import.
        _handleSelectedFile: function (oFile) {
            // Parse first, upload later. The preview and validation data are kept
            // in private fields so Import sends exactly what the preview showed.
            var that = this;

            this._selectedFile = oFile;
            this._parsedPayload = null;
            this._parsedValidation = null;
            this._set("/contentState", "empty");
            this._set("/successRows", []);
            this._set("/failedRows", []);
            this._set("/allResults", []);
            this._set("/totalProcessed", 0);
            this._set("/totalSuccess", 0);
            this._set("/totalErrors", 0);
            this._set("/isParsing", true);
            this._set("/isUploading", false);
            this._set("/previewSummary", "");
            this._set("/previewMode", "");
            this._set("/previewTabs", []);
            this._set("/validationSummaryText", "");
            this._set("/validationErrorCount", 0);
            this._set("/validationWarningCount", 0);
            this._set("/validationIssues", []);
            this._set("/availableCustomFields", []);
            this._set("/customFieldsLoading", false);
            this._set("/customFieldsError", "");
            this._set("/selectedCustomFields", []);
            this._set("/customFieldTargetOptions", []);
            this._set("/customFieldPanelVisible", true);
            this._setCustomFieldCountText();
            this._set("/selectedFileName", oFile.name);
            this._set("/fileMetaText", this._formatFileSize(oFile.size) + " · " + this._text("uploadFileParsing"));
            this._setStatus("Information", this._text("uploadReadingFile", [oFile.name]), true);

            UploadService.parseFile(oFile)
                .then(function (oResult) {
                    that._parsedPayload = oResult.payload;
                    that._parsedValidation = oResult.validation || null;

                    that._setFileMeta(oFile, oResult.meta);
                    that._set("/contentState", "preview");
                    that._set("/previewSummary", oResult.preview.summary);
                    that._set("/previewMode", oResult.meta.mode);
                    that._set("/previewTabs", oResult.preview.tabs || []);
                    that._set("/validationSummaryText", oResult.validation ? oResult.validation.summaryText : "");
                    that._set("/validationErrorCount", oResult.validation ? oResult.validation.errorCount : 0);
                    that._set("/validationWarningCount", oResult.validation ? oResult.validation.warningCount : 0);
                    that._set("/validationIssues", oResult.validation ? (oResult.validation.issues || []) : []);
                    that._set("/availableCustomFields", []);
                    that._set("/customFieldTargetOptions", []);
                    that._set("/selectedCustomFields", []);
                    that._set("/customFieldPanelVisible", false);
                    that._setCustomFieldCountText();

                    if (oResult.validation && oResult.validation.errorCount > 0) {
                        that._setStatus(
                            "Warning",
                            that._text("uploadPreviewHasIssues", [oResult.validation.summaryText]),
                            true
                        );
                    } else if (oResult.validation && oResult.validation.warningCount > 0) {
                        that._setStatus(
                            "Warning",
                            that._text("uploadPreviewHasWarnings", [oResult.validation.summaryText]),
                            true
                        );
                    } else {
                        that._setStatus(
                            "Success",
                            that._text("uploadPreviewReady"),
                            true
                        );
                    }
                })
                .catch(function (oError) {
                    that._parsedPayload = null;
                    that._parsedValidation = null;
                    that._set("/contentState", "error");
                    that._set("/previewSummary", "");
                    that._set("/previewMode", "");
                    that._set("/previewTabs", []);
                    that._set("/validationSummaryText", "");
                    that._set("/validationErrorCount", 0);
                    that._set("/validationWarningCount", 0);
                    that._set("/validationIssues", []);
                    that._set("/availableCustomFields", []);
                    that._set("/customFieldsLoading", false);
                    that._set("/customFieldsError", "");
                    that._set("/selectedCustomFields", []);
                    that._set("/customFieldTargetOptions", []);
                    that._set("/customFieldPanelVisible", true);
                    that._set("/fileMetaText", that._formatFileSize(oFile.size) + " · preview not available");
                    that._setStatus("Error", that._friendlyUploadMessage(oError.message, that._text("uploadReadFileError")), true);
                })
                .finally(function () {
                    that._set("/isParsing", false);
                });
        },

        _normalizeResultRows: function (aRows) {
            // Convert backend row results into the table shape used by the view,
            // including navigation-ready PO numbers and backend-supplied error details.
            return (aRows || []).map(function (oRow) {
                var sPoNumber = oRow.poCreated || oRow.poInput || "";
                var sBackendMessage = oRow.userMessage || oRow.user_message || oRow.message || oRow.technicalMessage || "";
                var sMessage = sBackendMessage ? this.getReadableMessage(oRow) : "The system is not ready to process this row right now. Please try again later.";

                return {
                    id: oRow.id || "",
                    action: oRow.action || "PROCESS",
                    success: !!oRow.success,
                    poInput: oRow.poInput || "",
                    poCreated: oRow.poCreated || "",
                    poNumber: sPoNumber,
                    hasPoDetails: !!sPoNumber,
                    userMessage: sMessage,
                    fixHint: this.getFixHint(oRow),
                    httpStatus: oRow.httpStatus || "",
                    sourceEntity: oRow.sourceEntity || oRow.source_entity || "",
                    sourceField: oRow.sourceField || oRow.source_field || "",
                    sourceSheet: oRow.sourceSheet || oRow.source_sheet || "",
                    sourceLine: oRow.sourceLine || oRow.source_line || "",
                    sourceItem: oRow.sourceItem || oRow.source_item || "",
                    technicalMessage: oRow.message || oRow.technicalMessage || ""
                };
            }.bind(this));
        },

        // Maps normalized backend results into the upload model used by the
        // success and failed-row tabs.
        _showResults: function (oResult) {
            // Split rows into success/failed buckets for tabs, counters, failed
            // row export, and optional navigation to created/updated POs.
            var aAll = this._normalizeResultRows(oResult.results);
            var aSuccess = aAll.filter(function (oRow) {
                return oRow.success;
            });
            var aFailed = aAll.filter(function (oRow) {
                return !oRow.success;
            });

            this._set("/allResults", aAll);
            this._set("/successRows", aSuccess);
            this._set("/failedRows", aFailed);
            this._set("/totalProcessed", oResult.totalProcessed || aAll.length);
            this._set("/totalSuccess", oResult.totalSuccess || aSuccess.length);
            this._set("/totalErrors", oResult.totalErrors || aFailed.length);
            this._set("/contentState", "results");
            this._set("/fileMetaText", [
                this._text("uploadProcessed", [oResult.totalProcessed || aAll.length]),
                this._text("uploadSucceeded", [oResult.totalSuccess || aSuccess.length]),
                this._text("uploadFailed", [oResult.totalErrors || aFailed.length])
            ].join(" · "));

            if (aFailed.length) {
                this._setStatus("Warning", "", false);
            } else {
                this._setStatus("Success", this._text("uploadImportSuccess"), true);
            }
        },

        _showImportErrorAsResult: function (oError) {
            var sMessage = this._friendlyUploadMessage(
                (oError && (oError.backendMessage || oError.message)) || "",
                this._text("uploadImportError")
            );
            var bAccountAssignmentKeyError = /key is already maintained/i.test(sMessage) &&
                /account assignment/i.test(sMessage);
            var oPayload = this._parsedPayload || {};
            var aSourceRows = bAccountAssignmentKeyError ?
                (oPayload.account_assign || []) :
                ((oPayload.headers || []).concat(oPayload.items || [], oPayload.account_assign || []));
            var aResults;

            if (!aSourceRows.length) {
                aSourceRows = [{}];
            }

            aResults = aSourceRows.map(function (oRow, iIndex) {
                return {
                    id: oRow.id || ("Import " + (iIndex + 1)),
                    action: oRow.purchase_order ? "UPDATE" : "IMPORT",
                    success: false,
                    poInput: oRow.purchase_order || "",
                    userMessage: sMessage,
                    message: sMessage,
                    technicalMessage: (oError && (oError.rawText || oError.message)) || "",
                    httpStatus: (oError && oError.status) || "",
                    sourceEntity: bAccountAssignmentKeyError ? "Account Assignment" : "Import",
                    sourceField: bAccountAssignmentKeyError ? "Account Assignment Number" : "",
                    sourceSheet: oRow.source_sheet || "",
                    sourceLine: oRow.source_line || "",
                    sourceItem: oRow.source_item || oRow.purchase_order_item || "",
                    fixHint: bAccountAssignmentKeyError ?
                        this._text("uploadAccountAssignmentKeyFix") :
                        this._text("uploadImportErrorFix")
                };
            }.bind(this));

            this._showResults({
                totalProcessed: aResults.length,
                totalSuccess: 0,
                totalErrors: aResults.length,
                results: aResults
            });
        },

        _isAccountAssignmentMaintainedFailure: function (oRow) {
            var sMessage = String((oRow && (oRow.userMessage || oRow.message || oRow.technicalMessage)) || "");
            var sEntity = String((oRow && oRow.sourceEntity) || "");
            var sField = String((oRow && oRow.sourceField) || "");

            return /key is already maintained/i.test(sMessage) &&
                /account assignment/i.test(sEntity + " " + sMessage) &&
                /account assignment number/i.test(sField);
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

        onShowPurchaseOrders: function () {
            this.getOwnerComponent().getRouter().navTo("purchaseOrders");
        },

        // Keeps preview search/filter interactions local to one tab while
        // preserving the original parsed source rows.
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
            this._set(sTabPath + "/searchQuery", oEvent.getParameter("newValue") || oEvent.getParameter("query") || "");
            this._refreshPreviewTabAtPath(sTabPath);
        },

        onPreviewFilterColumn: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sTabPath;

            if (!oContext) {
                return;
            }

            sTabPath = oContext.getPath();
            this._set(
                sTabPath + "/filterKey",
                oEvent.getParameter("selectedItem") ?
                    oEvent.getParameter("selectedItem").getKey() :
                    oEvent.getSource().getSelectedKey()
            );
            this._refreshPreviewTabAtPath(sTabPath);
        },

        onAddCustomField: function () {
            var aFields = (this._model().getProperty("/selectedCustomFields") || []).slice();

            aFields.push(this._createCustomFieldRow());
            this._set("/selectedCustomFields", aFields);
            this._setCustomFieldCountText();
            setTimeout(function () {
                this._attachCustomFieldInputSync();
            }.bind(this), 0);
        },

        onRemoveCustomField: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var aFields = (this._model().getProperty("/selectedCustomFields") || []).slice();
            var iIndex;

            if (!oContext) {
                return;
            }

            iIndex = Number(oContext.getPath().split("/").pop());
            if (!isNaN(iIndex)) {
                aFields.splice(iIndex, 1);
                this._set("/selectedCustomFields", aFields);
                this._setCustomFieldCountText();
            }
        },

        onCustomFieldEntityChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();
            var sEntity = oEvent.getSource().getSelectedKey();

            if (!sPath) {
                return;
            }

            this._set(sPath + "/entity", sEntity);
            this._set(sPath + "/selectedTargetKey", "");
            this._set(sPath + "/targetKey", "");
            this._set(sPath + "/id", "");
            this._set(sPath + "/purchaseOrder", "");
            this._set(sPath + "/purchaseOrderItem", "");
            this._set(sPath + "/odataName", "");
            this._set(sPath + "/label", "");
            this._set(sPath + "/edmType", "");
            this._set(sPath + "/valueType", "STRING");
            this._set(sPath + "/nullable", true);
            this._set(sPath + "/maxLength", "");
            this._set(sPath + "/fieldOptions", this._fieldOptionsForEntity(sEntity));
            this._set(sPath + "/itemOptions", []);
            this._set(sPath + "/value", "");
            this._set(sPath + "/valueInputType", "Text");
            this._set(sPath + "/valuePlaceholder", "Enter value");
            this._setCustomFieldCountText();
        },

        onCustomFieldTargetChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();
            var sTargetKey = oEvent.getSource().getSelectedKey();
            var oTarget = this._getTargetOption(sTargetKey);

            if (!sPath || !oTarget) {
                return;
            }

            this._set(sPath + "/selectedTargetKey", sTargetKey);
            this._set(sPath + "/targetKey", sTargetKey);
            this._set(sPath + "/id", oTarget.id);
            this._set(sPath + "/purchaseOrder", oTarget.purchaseOrder);
            this._set(sPath + "/purchaseOrderItem", "");
            this._set(sPath + "/itemOptions", this._buildItemOptionsForTarget(oTarget));
        },

        onCustomFieldItemChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();

            if (sPath) {
                this._set(sPath + "/purchaseOrderItem", oEvent.getSource().getSelectedKey());
            }
        },

        onCustomFieldSelectionChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();
            var oRow = oContext && oContext.getObject();
            var sODataName = oEvent.getSource().getSelectedKey();
            var oOption = (oRow && oRow.fieldOptions || []).find(function (oField) {
                return oField.odataName === sODataName;
            });

            if (!sPath || !oOption) {
                return;
            }

            this._set(sPath + "/odataName", oOption.odataName);
            this._set(sPath + "/label", oOption.label);
            this._set(sPath + "/edmType", oOption.edmType);
            this._set(sPath + "/valueType", oOption.valueType);
            this._set(sPath + "/nullable", !!oOption.nullable);
            this._set(sPath + "/maxLength", oOption.maxLength);
            this._set(sPath + "/value", "");
            this._set(sPath + "/valueInputType", oOption.valueType === "NUMBER" ? "Number" : (oOption.valueType === "DATE" ? "Date" : "Text"));
            this._set(sPath + "/valuePlaceholder", oOption.maxLength && oOption.valueType === "STRING" ? "Enter value, max " + oOption.maxLength + " chars" : "Enter value");
            this._set(sPath + "/valueState", "None");
            this._set(sPath + "/valueStateText", "");
            this._setCustomFieldCountText();
            setTimeout(function () {
                this._attachCustomFieldInputSync();
            }.bind(this), 0);
        },

        onCustomFieldNameChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();
            var sValue = oEvent.getParameter("value") || "";

            if (!sPath) {
                return;
            }

            this._set(sPath + "/odataName", String(sValue).trim());
            this._set(sPath + "/label", String(sValue).trim());
            this._set(sPath + "/edmType", "");
            this._set(sPath + "/nullable", true);
            this._set(sPath + "/maxLength", "");
            this._set(sPath + "/valueState", "None");
            this._set(sPath + "/valueStateText", "");
            this._setCustomFieldCountText();
        },

        onCustomFieldValueTypeChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();
            var sValueType = oEvent.getSource().getSelectedKey() || "STRING";

            if (!sPath) {
                return;
            }

            this._set(sPath + "/valueType", sValueType);
            this._set(sPath + "/valueInputType", sValueType === "NUMBER" ? "Number" : (sValueType === "DATE" ? "Date" : "Text"));
            this._set(sPath + "/valuePlaceholder", "Enter value");
            this._set(sPath + "/valueState", "None");
            this._set(sPath + "/valueStateText", "");
        },

        onCustomFieldValueChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");
            var sPath = oContext && oContext.getPath();
            var sValue = oEvent.getParameter("value");

            if (!sPath) {
                return;
            }

            if (sValue === undefined) {
                sValue = oEvent.getParameter("newValue");
            }
            if (sValue === undefined && oEvent.getSource().getValue) {
                sValue = oEvent.getSource().getValue();
            }

            this._set(sPath + "/value", sValue === undefined ? "" : sValue);
            this._set(sPath + "/valueState", "None");
            this._set(sPath + "/valueStateText", "");
        },

        _syncCustomFieldInputValues: function () {
            var aInputs = this.getView().findAggregatedObjects(true, function (oControl) {
                return (
                    oControl.isA &&
                    oControl.isA("sap.m.Input") &&
                    oControl.hasStyleClass &&
                    oControl.hasStyleClass("uploadCustomFieldValueInput")
                );
            });

            aInputs.forEach(function (oInput) {
                var oContext = oInput.getBindingContext("upload");
                var sPath = oContext && oContext.getPath();

                if (sPath) {
                    this._set(sPath + "/value", oInput.getValue());
                }
            }.bind(this));
        },

        _attachCustomFieldInputSync: function () {
            var aInputs = this.getView().findAggregatedObjects(true, function (oControl) {
                return (
                    oControl.isA &&
                    oControl.isA("sap.m.Input") &&
                    oControl.hasStyleClass &&
                    oControl.hasStyleClass("uploadCustomFieldValueInput")
                );
            });

            aInputs.forEach(function (oInput) {
                if (oInput._uploadCustomFieldInputSyncAttached) {
                    return;
                }

                oInput._uploadCustomFieldInputSyncAttached = true;
                oInput.attachBrowserEvent("input", function () {
                    var oContext = oInput.getBindingContext("upload");
                    var sPath = oContext && oContext.getPath();

                    if (sPath) {
                        this._set(sPath + "/value", oInput.getDOMValue ? oInput.getDOMValue() : oInput.getValue());
                    }
                }.bind(this));
            }.bind(this));
        },

        onCustomFieldBooleanChange: function (oEvent) {
            var oContext = oEvent.getSource().getBindingContext("upload");

            if (oContext) {
                this._set(oContext.getPath() + "/value", oEvent.getSource().getSelectedKey());
                this._set(oContext.getPath() + "/valueState", "None");
                this._set(oContext.getPath() + "/valueStateText", "");
            }
        },

        _normalizeCustomFieldValue: function (vValue, sValueType) {
            var sValue = String(vValue === undefined || vValue === null ? "" : vValue).trim();
            var sLower;

            if (sValueType === "NUMBER") {
                if (sValue.indexOf(",") > -1 && sValue.indexOf(".") > -1) {
                    return sValue.replace(/,/g, "").replace(/\s/g, "");
                }
                return sValue.replace(",", ".").replace(/\s/g, "");
            }

            if (sValueType === "BOOLEAN") {
                sLower = sValue.toLowerCase();
                if (["true", "x", "yes", "y", "1"].indexOf(sLower) > -1) {
                    return "true";
                }
                if (["false", "no", "n", "0"].indexOf(sLower) > -1) {
                    return "false";
                }
                return sValue;
            }

            if (sValueType === "DATE" && sValue) {
                var oDate = new Date(sValue);
                if (!isNaN(oDate.getTime())) {
                    return oDate.getFullYear() + "-" +
                        String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
                        String(oDate.getDate()).padStart(2, "0");
                }
            }

            return sValue;
        },

        // Validates manually added custom fields before merging them into the
        // parsed payload. Required target/field/value checks happen here so the
        // upload service receives only complete extension-field rows.
        _validateCustomFields: function () {
            var aFields = (this._model().getProperty("/selectedCustomFields") || []).slice();
            var oSeen = Object.create(null);
            var aErrors = [];

            aFields.forEach(function (oField, iIndex) {
                var sValue = this._normalizeCustomFieldValue(oField.value, oField.valueType);
                var oMetadata = this._getSelectedFieldMetadata(oField);
                var sDuplicateKey;
                var aFieldErrors = [];

                if (!oField.entity) {
                    aFieldErrors.push(this._text("uploadCustomFieldEntityRequired"));
                }
                if (!oField.id && !oField.purchaseOrder) {
                    aFieldErrors.push(this._text("uploadCustomFieldTargetRequired"));
                }
                if (!oField.odataName) {
                    aFieldErrors.push(this._text("uploadCustomFieldRequired"));
                }
                if (!oField.valueType) {
                    aFieldErrors.push(this._text("uploadValueTypeRequired"));
                }
                if (oField.entity === "ITEM" && !oField.purchaseOrderItem) {
                    aFieldErrors.push(this._text("uploadCustomFieldItemRequired"));
                }
                if (!sValue && !(oMetadata && oMetadata.nullable)) {
                    aFieldErrors.push(this._text("uploadNonNullableValueRequired"));
                }
                if (oField.valueType === "NUMBER" && sValue && isNaN(Number(sValue))) {
                    aFieldErrors.push(this._text("uploadCustomFieldNumberRequired"));
                }
                if (oField.valueType === "BOOLEAN" && sValue && ["true", "false"].indexOf(sValue) === -1) {
                    aFieldErrors.push(this._text("uploadCustomFieldBooleanRequired"));
                }
                if (oField.valueType === "STRING" && oMetadata && oMetadata.maxLength && sValue.length > Number(oMetadata.maxLength)) {
                    aFieldErrors.push(this._text("uploadMaxLengthError", [oField.odataName, oMetadata.maxLength]));
                }

                sDuplicateKey = [
                    oField.entity,
                    oField.id || "",
                    oField.purchaseOrder || "",
                    oField.purchaseOrderItem || "",
                    oField.odataName || ""
                ].join("::");

                if (oField.odataName && oSeen[sDuplicateKey]) {
                    aFieldErrors.push(this._text("uploadCustomFieldDuplicate", [oField.odataName]));
                }
                oSeen[sDuplicateKey] = true;

                aErrors = aErrors.concat(aFieldErrors);
                aFields[iIndex] = Object.assign({}, oField, {
                    value: sValue,
                    valueState: aFieldErrors.length ? "Error" : "None",
                    valueStateText: aFieldErrors.join(" ")
                });
            }.bind(this));

            this._set("/selectedCustomFields", aFields);

            if (aErrors.length) {
                this._setStatus("Warning", aErrors[0], true);
                return false;
            }

            return true;
        },

        _selectedCustomFieldsForPayload: function () {
            return (this._model().getProperty("/selectedCustomFields") || []).map(function (oField) {
                return {
                    entity: oField.entity,
                    id: oField.id || "",
                    purchaseOrder: oField.purchaseOrder || "",
                    purchaseOrderItem: oField.entity === "ITEM" ? (oField.purchaseOrderItem || "") : "",
                    odataName: oField.odataName || "",
                    value: this._normalizeCustomFieldValue(oField.value, oField.valueType),
                    valueType: oField.valueType || ""
                };
            }.bind(this));
        },

        // Import action. Blocks invalid previews/custom fields, merges extension
        // values, calls the backend, stores history, and normalizes errors into
        // result rows when the request itself fails.
        onImportFile: function () {
            // Import is intentionally blocked until parseFile has produced a
            // preview payload; this prevents uploading a file the user has not
            // reviewed in the app.
            var that = this;
            var fnRunUpload;
            var oPayload;

            if (!this._selectedFile || !this._parsedPayload) {
                this._setStatus("Warning", this._text("uploadSelectValidFile"), true);
                return;
            }

            oPayload = this._parsedPayload;

            fnRunUpload = function () {
                UploadService.uploadPurchaseOrders(oPayload, that._selectedFile.name)
                    .then(function (oResult) {
                        that._showResults(oResult);
                        UploadService.appendUploadHistory(oResult, that._selectedFile.name);
                        MessageToast.show(that._text("uploadImportCompleted"));
                    })
                    .catch(function (oError) {
                        that._showImportErrorAsResult(oError);
                    })
                    .finally(function () {
                        that._set("/isUploading", false);
                        that._stopProcessingDialogMessages();
                        that._getBusyDialog().close();
                    });
            };

            this._set("/isUploading", true);
            this._setStatus("Information", this._text("uploadImporting"), true);
            this._getBusyDialog().open();
            this._startProcessingDialogMessages();
            setTimeout(fnRunUpload, 0);
        },

        onDownloadTemplate: function () {
            var sLanguage = sap.ui.getCore().getConfiguration().getLanguage();

            this._setStatus("Information", this._text("uploadLoadingCustomFields"), true);
            UploadService.downloadTemplate(sLanguage)
                .then(function (oResult) {
                    var iCount = oResult && (oResult.availableCustomFieldCount || oResult.customFieldCount || 0);

                    if (oResult && oResult.warning) {
                        this._setStatus("Warning", oResult.warning, true);
                    } else if (iCount > 0) {
                        this._setStatus("Success", this._text("uploadTemplateIncludesCustomFields", [iCount]), true);
                    } else {
                        this._setStatus("Information", this._text("uploadNoCustomFieldsAvailable"), true);
                    }
                    MessageToast.show(this._text("uploadTemplateDownloadStarted"));
                }.bind(this))
                .catch(function () {
                    this._setStatus("Warning", this._text("uploadCustomFieldsLoadWarning"), true);
                    MessageToast.show(this._text("uploadTemplateDownloadStarted"));
                }.bind(this));
        },

        onShowHistory: function () {
            this.getOwnerComponent().getRouter().navTo("history");
        },

        onOpenProcessedPurchaseOrder: function (oEvent) {
            var oRow = oEvent.getSource().getBindingContext("upload").getObject();

            if (!oRow || !oRow.poNumber) {
                MessageToast.show(this._text("uploadNoPoForRow"));
                return;
            }

            this.getOwnerComponent().getRouter().navTo("purchaseOrderDetail", {
                purchaseOrderId: oRow.poNumber
            });
        },

        onCancelUpload: function () {
            this._resetUploadState();
            MessageToast.show(this._text("uploadSelectionCleared"));
        },

        // Exports failed backend rows back into the user's source format when
        // possible so corrections can be made in the original workbook shape.
        onExportFailedRows: function () {
            var aFailed = this._model().getProperty("/failedRows") || [];
            var aExportableFailed = aFailed.filter(function (oRow) {
                return !this._isAccountAssignmentMaintainedFailure(oRow);
            }.bind(this));
            var sPreviewMode = this._model().getProperty("/previewMode");
            var oPayload;

            if (!aFailed.length) {
                return;
            }

            if (!aExportableFailed.length) {
                MessageToast.show(this._text("uploadNoExportableFailedRows"));
                return;
            }

            if (sPreviewMode === "template" && this._parsedPayload && this._selectedFile) {
                oPayload = this._parsedPayload;

                UploadService.exportFailedRowsAsTemplate(this._selectedFile, oPayload, aExportableFailed, this._selectedFile.name)
                    .then(function () {
                        MessageToast.show(this._text("uploadFailedRowsTemplateStarted"));
                    }.bind(this))
                    .catch(function () {
                        this._setStatus("Warning", this._text("uploadFailedRowsTemplateError"), true);
                        this._downloadFailedRowsCsv(aExportableFailed);
                    }.bind(this));
                return;
            }

            this._downloadFailedRowsCsv(aExportableFailed);
        },

        _downloadFailedRowsCsv: function (aFailed) {
            // Generic uploads do not have the workbook template shape, so keep a
            // diagnostics CSV for those files and as a fallback.
            var aColumns = ["id", "action", "poInput", "sourceEntity", "sourceField", "userMessage", "fixHint", "sourceSheet", "sourceLine", "sourceItem", "technicalMessage"];
            var aHeaders = ["ID", "Action", "Input PO", "Area", "Field", "Message", "Fix Hint", "Sheet", "Line", "Item", "Technical Message"];
            var sCsv;
            var oBlob;
            var sUrl;
            var oLink;

            sCsv = aHeaders.join(",") + "\n" + aFailed.map(function (oRow) {
                return aColumns.map(function (sColumn) {
                    var sValue = String(oRow[sColumn] || "").replace(/"/g, '""');
                    return '"' + sValue + '"';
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
