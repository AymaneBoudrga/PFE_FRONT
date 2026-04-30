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
                valuePlaceholder: "Enter value",
                valueState: "None",
                valueStateText: ""
            };
        },

        _setCustomFieldCountText: function () {
            var iCount = (this._model().getProperty("/selectedCustomFields") || []).filter(function (oField) {
                return oField && oField.odataName;
            }).length;

            this._set("/customFieldCountText", iCount ? iCount + " custom field" + (iCount === 1 ? "" : "s") + " included." : "No custom fields.");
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
                    that._set("/customFieldsError", "Custom fields could not be loaded.");
                    that._setStatus("Warning", "Custom fields could not be loaded.", true);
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
                            text: "UPDATE - PO " + sPurchaseOrder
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
                            text: "CREATE - ID " + sId
                        });
                    }
                }

                return aOptions;
            }, []);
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
                    text: "Item " + sItem + (sMaterial ? " - " + sMaterial : "")
                };
            });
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
                    valuePlaceholder: "Enter value",
                    valueState: "None",
                    valueStateText: "",
                    targetLabel: ""
                }, oField, {
                    selectedTargetKey: sTargetKey,
                    targetKey: sTargetKey,
                    targetLabel: oField.purchaseOrder ? "UPDATE - PO " + oField.purchaseOrder : (oField.id ? "CREATE - ID " + oField.id : ""),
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
                if (sParsedMessage && this._isTechnicalWrapperMessage(sDirect)) {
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
                aParts.push("Sheet: " + sSheet);
            }

            if (sLine) {
                aParts.push("Line: " + sLine);
            }

            if (sItem) {
                aParts.push("Item: " + sItem);
            }

            return aParts.length ? aParts.join(" · ") : "Location not available";
        },

        formatResultStateText: function (bSuccess) {
            return bSuccess ? "Success" : "Needs Review";
        },

        formatResultState: function (bSuccess) {
            return bSuccess ? "Success" : "Error";
        },

        _getBusyDialog: function () {
            if (!this._busyDialog) {
                this._busyDialog = new BusyDialog({
                    title: "Processing Purchase Orders",
                    text: "Checking your file and processing your purchase orders. Please wait..."
                });
                this.getView().addDependent(this._busyDialog);
            }

            return this._busyDialog;
        },

        _startProcessingDialogMessages: function () {
            var that = this;
            var aMessages = [
                "Checking your file and processing your purchase orders. Please wait...",
                "Reviewing rows, IDs, and update groups before sending the flat payload...",
                "Sending headers, items, schedule lines, notes, and assignments to SAP...",
                "Wrapping up the backend response and preparing inline results..."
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
            this._set("/fileMetaText", this._formatFileSize(oFile.size) + " · parsing");
            this._setStatus("Information", "Reading " + oFile.name + ".", true);

            UploadService.parseFile(oFile)
                .then(function (oResult) {
                    var aExtractedCustomFields = oResult.customFields || [];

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
                    that._set("/availableCustomFields", that._normalizeAvailableCustomFields(oResult.availableCustomFields || []));
                    that._set("/customFieldTargetOptions", that._buildCustomFieldTargetOptions(oResult.payload));
                    that._set("/selectedCustomFields", that._decorateCustomFieldRows(aExtractedCustomFields));
                    that._set("/customFieldPanelVisible", aExtractedCustomFields.length === 0);
                    that._setCustomFieldCountText();

                    if (oResult.customFieldsWarning) {
                        that._set("/customFieldsError", oResult.customFieldsWarning);
                    }

                    if (oResult.customFieldsWarning) {
                        that._setStatus("Warning", oResult.customFieldsWarning, true);
                    } else if (oResult.validation && oResult.validation.errorCount > 0) {
                        that._setStatus(
                            "Warning",
                            "Preview has issues. " + oResult.validation.summaryText,
                            true
                        );
                    } else if (oResult.validation && oResult.validation.warningCount > 0) {
                        that._setStatus(
                            "Warning",
                            "Preview has warnings. " + oResult.validation.summaryText,
                            true
                        );
                    } else {
                        that._setStatus(
                            "Success",
                            "Preview ready.",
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
                    that._setStatus("Error", that._friendlyUploadMessage(oError.message, "We could not read this file. Please check the file and try again."), true);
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
            this._set("/fileMetaText", (oResult.totalProcessed || aAll.length) + " rows processed · " + (oResult.totalSuccess || aSuccess.length) + " succeeded · " + (oResult.totalErrors || aFailed.length) + " failed");

            if (aFailed.length) {
                this._setStatus("Warning", "Import finished with some rows needing attention. Review the messages below.", true);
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
                    aFieldErrors.push("Entity is required for every custom field.");
                }
                if (!oField.id && !oField.purchaseOrder) {
                    aFieldErrors.push("Target is required for every custom field.");
                }
                if (!oField.odataName) {
                    aFieldErrors.push("Custom field is required for every custom field row.");
                }
                if (!oField.valueType) {
                    aFieldErrors.push("Value type is required for every custom field.");
                }
                if (oField.entity === "ITEM" && !oField.purchaseOrderItem) {
                    aFieldErrors.push("Item is required for item custom fields.");
                }
                if (!sValue && !(oMetadata && oMetadata.nullable)) {
                    aFieldErrors.push("Value is required for non-nullable custom fields.");
                }
                if (oField.valueType === "NUMBER" && sValue && isNaN(Number(sValue))) {
                    aFieldErrors.push("Number custom fields must use a numeric value.");
                }
                if (oField.valueType === "BOOLEAN" && sValue && ["true", "false"].indexOf(sValue) === -1) {
                    aFieldErrors.push("Boolean custom fields must use true or false.");
                }
                if (oField.valueType === "STRING" && oMetadata && oMetadata.maxLength && sValue.length > Number(oMetadata.maxLength)) {
                    aFieldErrors.push("Value for " + oField.odataName + " must be " + oMetadata.maxLength + " characters or fewer.");
                }

                sDuplicateKey = [
                    oField.entity,
                    oField.id || "",
                    oField.purchaseOrder || "",
                    oField.purchaseOrderItem || "",
                    oField.odataName || ""
                ].join("::");

                if (oField.odataName && oSeen[sDuplicateKey]) {
                    aFieldErrors.push("Duplicate custom field selected for the same target: " + oField.odataName + ".");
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

        onImportFile: function () {
            // Import is intentionally blocked until parseFile has produced a
            // preview payload; this prevents uploading a file the user has not
            // reviewed in the app.
            var that = this;
            var fnRunUpload;
            var aCustomFields;
            var oPayload;

            if (!this._selectedFile || !this._parsedPayload) {
                this._setStatus("Warning", "Select a valid file before importing.", true);
                return;
            }

            this._syncCustomFieldInputValues();

            if (!this._validateCustomFields()) {
                return;
            }

            aCustomFields = this._selectedCustomFieldsForPayload();
            oPayload = UploadService.buildPayloadWithCustomFields(this._parsedPayload, aCustomFields);

            fnRunUpload = function () {
                UploadService.uploadPurchaseOrders(oPayload, that._selectedFile.name)
                    .then(function (oResult) {
                        that._showResults(oResult);
                        UploadService.appendUploadHistory(oResult, that._selectedFile.name);
                        MessageToast.show("Import completed.");
                    })
                    .catch(function (oError) {
                        that._setStatus("Error", that._friendlyUploadMessage(oError.message, "Import could not be completed right now. Please try again."), true);
                    })
                    .finally(function () {
                        that._set("/isUploading", false);
                        that._stopProcessingDialogMessages();
                        that._getBusyDialog().close();
                    });
            };

            this._set("/isUploading", true);
            this._setStatus("Information", "Importing purchase orders. This may take a moment.", true);
            this._getBusyDialog().open();
            this._startProcessingDialogMessages();
            setTimeout(fnRunUpload, 0);
        },

        onDownloadTemplate: function () {
            this._setStatus("Information", "Loading SAP custom fields...", true);
            UploadService.downloadTemplate()
                .then(function (oResult) {
                    var iCount = oResult && (oResult.availableCustomFieldCount || oResult.customFieldCount || 0);

                    if (oResult && oResult.warning) {
                        this._setStatus("Warning", oResult.warning, true);
                    } else if (iCount > 0) {
                        this._setStatus("Success", "Template includes " + iCount + " SAP custom field" + (iCount === 1 ? "" : "s") + ".", true);
                    } else {
                        this._setStatus("Information", "No SAP custom fields available. Standard template downloaded.", true);
                    }
                    MessageToast.show("Template download started.");
                }.bind(this))
                .catch(function () {
                    this._setStatus("Warning", "Could not load SAP custom fields. Standard template/upload is still available.", true);
                    MessageToast.show("Template download started.");
                }.bind(this));
        },

        onShowHistory: function () {
            this.getOwnerComponent().getRouter().navTo("history");
        },

        onOpenProcessedPurchaseOrder: function (oEvent) {
            var oRow = oEvent.getSource().getBindingContext("upload").getObject();

            if (!oRow || !oRow.poNumber) {
                MessageToast.show("No purchase order number is available for this row yet.");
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
            var sPreviewMode = this._model().getProperty("/previewMode");
            var oPayload;

            if (!aFailed.length) {
                return;
            }

            if (sPreviewMode === "template" && this._parsedPayload && this._selectedFile) {
                oPayload = UploadService.buildPayloadWithCustomFields(
                    this._parsedPayload,
                    this._selectedCustomFieldsForPayload()
                );

                UploadService.exportFailedRowsAsTemplate(this._selectedFile, oPayload, aFailed, this._selectedFile.name)
                    .then(function () {
                        MessageToast.show("Failed rows template download started.");
                    })
                    .catch(function () {
                        this._setStatus("Warning", "Could not create the failed rows template. Downloading failed row details instead.", true);
                        this._downloadFailedRowsCsv(aFailed);
                    }.bind(this));
                return;
            }

            this._downloadFailedRowsCsv(aFailed);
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
