sap.ui.define([], function () {
    "use strict";

    var BULK_EDIT_EXPAND = [
        "_PurchaseOrderNote",
        "_PurchaseOrderItem($expand=_PurchaseOrderScheduleLineTP,_PurOrdAccountAssignment,_PurchaseOrderItemNote)"
    ].join(",");
    var ENTITY_KEY_PADDING = {
        PurchaseOrderItem: 5,
        AccountAssignmentNumber: 2
    };

    function _serviceRoot(oComponent) {
        return oComponent.getManifestEntry("sap.app").dataSources.mainService.uri;
    }

    function _safeParseJson(sText) {
        if (!sText) {
            return {};
        }

        try {
            return JSON.parse(sText);
        } catch (oError) {
            return {};
        }
    }

    function _extractErrorMessage(sText, oData, iStatus) {
        return oData.error && (oData.error.message || oData.error.code) ||
            oData.message ||
            ("HTTP " + iStatus + ": " + String(sText || "").slice(0, 300));
    }

    function _fetchCsrfToken(sRoot) {
        return fetch(sRoot, {
            method: "GET",
            credentials: "include",
            headers: {
                "X-CSRF-Token": "Fetch",
                "Accept": "application/json"
            }
        }).then(function (oResponse) {
            var sToken = oResponse.headers.get("X-CSRF-Token");

            if (!oResponse.ok || !sToken) {
                throw new Error("Could not fetch a CSRF token for purchase-order updates.");
            }

            return sToken;
        });
    }

    function _entityUrl(sRoot, sPurchaseOrderId) {
        return sRoot + "PurchaseOrder('" + encodeURIComponent(sPurchaseOrderId).replace(/'/g, "%27") + "')";
    }

    function _escapeODataString(sValue) {
        return String(sValue === undefined || sValue === null ? "" : sValue).replace(/'/g, "''");
    }

    function _formatKeyValue(vValue) {
        if (typeof vValue === "boolean") {
            return vValue ? "true" : "false";
        }

        return "'" + _escapeODataString(vValue) + "'";
    }

    function _normalizeEntityKeyValue(sKey, vValue) {
        var sValue = String(vValue === undefined || vValue === null ? "" : vValue);
        var iLength = ENTITY_KEY_PADDING[sKey];

        if (iLength && /^\d+$/.test(sValue) && sValue.length < iLength) {
            return sValue.padStart(iLength, "0");
        }

        return sValue;
    }

    function _entitySetUrl(sRoot, sEntitySet, oKeys) {
        var sPredicate = Object.keys(oKeys || {}).map(function (sKey) {
            return sKey + "=" + _formatKeyValue(_normalizeEntityKeyValue(sKey, oKeys[sKey]));
        }).join(",");

        return sRoot + sEntitySet + "(" + sPredicate + ")";
    }

    function _extractRecordLabel(oRecordUpdate) {
        var oKeys = oRecordUpdate.keys || {};

        return Object.keys(oKeys).map(function (sKey) {
            return sKey + "=" + _normalizeEntityKeyValue(sKey, oKeys[sKey]);
        }).join(", ");
    }

    function _requestJson(sUrl, oRequestOptions) {
        return fetch(sUrl, oRequestOptions).then(function (oResponse) {
            return oResponse.text().then(function (sText) {
                var oData = _safeParseJson(sText);

                if (!oResponse.ok) {
                    throw new Error(_extractErrorMessage(sText, oData, oResponse.status));
                }

                return oData;
            });
        });
    }

    function loadDistinctValuesForEntity(oComponent, sEntitySet, sField) {
        var sRoot = _serviceRoot(oComponent);
        var sUrl = sRoot + sEntitySet + "?$select=" + sField + "&$orderby=" + sField + "&$top=1000";

        return fetch(sUrl, {
            method: "GET",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        }).then(function (oResponse) {
            return oResponse.text().then(function (sText) {
                var oData = _safeParseJson(sText);
                var aValues;
                var aDistinct;

                if (!oResponse.ok) {
                    throw new Error(_extractErrorMessage(sText, oData, oResponse.status));
                }

                aValues = (oData.value || []).map(function (oRow) {
                    return oRow[sField];
                }).filter(Boolean);

                aDistinct = Array.from(new Set(aValues)).sort(function (sLeft, sRight) {
                    return String(sLeft).localeCompare(String(sRight));
                });

                return aDistinct.map(function (sValue) {
                    return {
                        key: String(sValue),
                        text: String(sValue)
                    };
                });
            });
        });
    }

    function loadDistinctValues(oComponent, sField) {
        return loadDistinctValuesForEntity(oComponent, "PurchaseOrder", sField);
    }

    function updatePurchaseOrders(oComponent, aPurchaseOrderIds, oChanges) {
        var sRoot = _serviceRoot(oComponent);

        return _fetchCsrfToken(sRoot).then(function (sToken) {
            return Promise.all(aPurchaseOrderIds.map(function (sPurchaseOrderId) {
                return fetch(_entityUrl(sRoot, sPurchaseOrderId), {
                    method: "PATCH",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "If-Match": "*",
                        "X-CSRF-Token": sToken
                    },
                    body: JSON.stringify(oChanges)
                }).then(function (oResponse) {
                    return oResponse.text().then(function (sText) {
                        var oData = _safeParseJson(sText);

                        if (!oResponse.ok) {
                            return {
                                purchaseOrder: sPurchaseOrderId,
                                success: false,
                                message: _extractErrorMessage(sText, oData, oResponse.status)
                            };
                        }

                        return {
                            purchaseOrder: sPurchaseOrderId,
                            success: true,
                            message: "Updated successfully."
                        };
                    });
                }).catch(function (oError) {
                    return {
                        purchaseOrder: sPurchaseOrderId,
                        success: false,
                        message: oError.message || "Update failed."
                    };
                });
            }));
        }).then(function (aResults) {
            return {
                total: aResults.length,
                successCount: aResults.filter(function (oResult) {
                    return oResult.success;
                }).length,
                errorCount: aResults.filter(function (oResult) {
                    return !oResult.success;
                }).length,
                results: aResults
            };
        });
    }

    function updatePurchaseOrdersByRow(oComponent, aRowUpdates) {
        var sRoot = _serviceRoot(oComponent);

        return _fetchCsrfToken(sRoot).then(function (sToken) {
            return Promise.all((aRowUpdates || []).map(function (oRowUpdate) {
                return fetch(_entityUrl(sRoot, oRowUpdate.purchaseOrder), {
                    method: "PATCH",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "If-Match": "*",
                        "X-CSRF-Token": sToken
                    },
                    body: JSON.stringify(oRowUpdate.changes || {})
                }).then(function (oResponse) {
                    return oResponse.text().then(function (sText) {
                        var oData = _safeParseJson(sText);

                        if (!oResponse.ok) {
                            return {
                                purchaseOrder: oRowUpdate.purchaseOrder,
                                success: false,
                                message: _extractErrorMessage(sText, oData, oResponse.status)
                            };
                        }

                        return {
                            purchaseOrder: oRowUpdate.purchaseOrder,
                            success: true,
                            message: "Updated successfully."
                        };
                    });
                }).catch(function (oError) {
                    return {
                        purchaseOrder: oRowUpdate.purchaseOrder,
                        success: false,
                        message: oError.message || "Update failed."
                    };
                });
            }));
        }).then(function (aResults) {
            return {
                total: aResults.length,
                successCount: aResults.filter(function (oResult) {
                    return oResult.success;
                }).length,
                errorCount: aResults.filter(function (oResult) {
                    return !oResult.success;
                }).length,
                results: aResults
            };
        });
    }

    function loadPurchaseOrderForBulkEdit(oComponent, sPurchaseOrderId) {
        var sRoot = _serviceRoot(oComponent);
        var sUrl = _entityUrl(sRoot, sPurchaseOrderId) + "?$expand=" + encodeURIComponent(BULK_EDIT_EXPAND);

        return _requestJson(sUrl, {
            method: "GET",
            credentials: "include",
            headers: {
                "Accept": "application/json"
            }
        });
    }

    function updateRecords(oComponent, aRecordUpdates) {
        var sRoot = _serviceRoot(oComponent);

        return _fetchCsrfToken(sRoot).then(function (sToken) {
            return Promise.all((aRecordUpdates || []).map(function (oRecordUpdate) {
                var sUrl = _entitySetUrl(sRoot, oRecordUpdate.entitySet, oRecordUpdate.keys || {});

                return fetch(sUrl, {
                    method: "PATCH",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                        "If-Match": "*",
                        "X-CSRF-Token": sToken
                    },
                    body: JSON.stringify(oRecordUpdate.changes || {})
                }).then(function (oResponse) {
                    return oResponse.text().then(function (sText) {
                        var oData = _safeParseJson(sText);

                        if (!oResponse.ok) {
                            return {
                                purchaseOrder: oRecordUpdate.purchaseOrder || (oRecordUpdate.keys || {}).PurchaseOrder || "",
                                entitySet: oRecordUpdate.entitySet,
                                recordLabel: _extractRecordLabel(oRecordUpdate),
                                success: false,
                                message: _extractErrorMessage(sText, oData, oResponse.status)
                            };
                        }

                        return {
                            purchaseOrder: oRecordUpdate.purchaseOrder || (oRecordUpdate.keys || {}).PurchaseOrder || "",
                            entitySet: oRecordUpdate.entitySet,
                            recordLabel: _extractRecordLabel(oRecordUpdate),
                            success: true,
                            message: "Updated successfully."
                        };
                    });
                }).catch(function (oError) {
                    return {
                        purchaseOrder: oRecordUpdate.purchaseOrder || (oRecordUpdate.keys || {}).PurchaseOrder || "",
                        entitySet: oRecordUpdate.entitySet,
                        recordLabel: _extractRecordLabel(oRecordUpdate),
                        success: false,
                        message: oError.message || "Update failed."
                    };
                });
            }));
        }).then(function (aResults) {
            return {
                total: aResults.length,
                successCount: aResults.filter(function (oResult) {
                    return oResult.success;
                }).length,
                errorCount: aResults.filter(function (oResult) {
                    return !oResult.success;
                }).length,
                results: aResults
            };
        });
    }

    return {
        loadDistinctValues: loadDistinctValues,
        loadDistinctValuesForEntity: loadDistinctValuesForEntity,
        loadPurchaseOrderForBulkEdit: loadPurchaseOrderForBulkEdit,
        updateRecords: updateRecords,
        updatePurchaseOrders: updatePurchaseOrders,
        updatePurchaseOrdersByRow: updatePurchaseOrdersByRow
    };
});
