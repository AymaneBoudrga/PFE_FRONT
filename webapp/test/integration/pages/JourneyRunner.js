sap.ui.define([
    "sap/fe/test/JourneyRunner",
	"com/universap/po/purchaseorderpfe/test/integration/pages/PurchaseOrderList",
	"com/universap/po/purchaseorderpfe/test/integration/pages/PurchaseOrderObjectPage",
	"com/universap/po/purchaseorderpfe/test/integration/pages/PurchaseOrderItemObjectPage"
], function (JourneyRunner, PurchaseOrderList, PurchaseOrderObjectPage, PurchaseOrderItemObjectPage) {
    'use strict';

    // Central OPA runner used by FirstJourney. The launch URL opens the local
    // FLP sandbox on the app-preview intent and wires readable page names to
    // the Fiori elements test page objects below.
    var runner = new JourneyRunner({
        launchUrl: sap.ui.require.toUrl('com/universap/po/purchaseorderpfe') + '/test/flp.html#app-preview',
        pages: {
			onThePurchaseOrderList: PurchaseOrderList,
			onThePurchaseOrderObjectPage: PurchaseOrderObjectPage,
			onThePurchaseOrderItemObjectPage: PurchaseOrderItemObjectPage
        },
        async: true
    });

    return runner;
});
