sap.ui.define([
    "sap/fe/test/JourneyRunner",
	"com/universap/po/purchaseorderpfe/test/integration/pages/PurchaseOrderList",
	"com/universap/po/purchaseorderpfe/test/integration/pages/PurchaseOrderObjectPage",
	"com/universap/po/purchaseorderpfe/test/integration/pages/PurchaseOrderItemObjectPage"
], function (JourneyRunner, PurchaseOrderList, PurchaseOrderObjectPage, PurchaseOrderItemObjectPage) {
    'use strict';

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

