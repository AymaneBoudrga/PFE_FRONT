sap.ui.define([], function () {
    "use strict";

    function parseTimestamp(sTimestamp) {
        var oMatch;

        if (!sTimestamp) {
            return null;
        }

        oMatch = String(sTimestamp).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{1,3}))?$/);
        if (oMatch) {
            return new Date(
                Number(oMatch[1]),
                Number(oMatch[2]) - 1,
                Number(oMatch[3]),
                Number(oMatch[4]),
                Number(oMatch[5]),
                Number(oMatch[6]),
                Number((oMatch[7] || "0").padEnd(3, "0"))
            );
        }

        return isNaN(new Date(sTimestamp).getTime()) ? null : new Date(sTimestamp);
    }

    function formatTimestamp(oDate, sFallback) {
        if (!oDate) {
            return sFallback || "";
        }

        return [
            oDate.getFullYear(),
            String(oDate.getMonth() + 1).padStart(2, "0"),
            String(oDate.getDate()).padStart(2, "0")
        ].join("-") + " " + [
            String(oDate.getHours()).padStart(2, "0"),
            String(oDate.getMinutes()).padStart(2, "0"),
            String(oDate.getSeconds()).padStart(2, "0")
        ].join(":");
    }

    function normalizeHistoryRecord(oRecord) {
        var bSuccess = oRecord.success === "X" || oRecord.success === true || oRecord.success === "true";
        var sRawTimestamp = oRecord.sessionTimestamp || oRecord.session_timestamp || "";
        var oParsedTimestamp = parseTimestamp(sRawTimestamp);

        return {
            timestamp: formatTimestamp(oParsedTimestamp, sRawTimestamp),
            timestampRaw: sRawTimestamp,
            timestampSort: oParsedTimestamp ? oParsedTimestamp.getTime() : 0,
            uploadedBy: oRecord.uploadedBy || oRecord.uploaded_by || "",
            fileName: oRecord.fileName || oRecord.file_name || "",
            totalProcessed: oRecord.totalProcessed || oRecord.total_processed || "",
            totalSuccess: oRecord.totalSuccess || oRecord.total_success || "",
            totalErrors: oRecord.totalErrors || oRecord.total_errors || "",
            purchaseOrderInput: oRecord.purchaseOrderInput || oRecord.purchase_order_input || "",
            purchaseOrderResult: oRecord.purchaseOrderResult || oRecord.purchase_order_result || "",
            action: oRecord.action || "",
            success: bSuccess,
            statusText: bSuccess ? "Success" : "Error",
            message: oRecord.userMessage || oRecord.user_message || oRecord.message || ""
        };
    }

    return {
        normalizeHistoryRecord: normalizeHistoryRecord
    };
});
