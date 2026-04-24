sap.ui.define(['sap/fe/test/ListReport'], function(ListReport) {
    'use strict';

    // Page object for the purchase order list report used by the OPA journey.
    // Custom actions/assertions can be added here when the list test grows.
    var CustomPageDefinitions = {
        actions: {},
        assertions: {}
    };

    return new ListReport(
        {
            appId: 'com.universap.po.purchaseorderpfe',
            componentId: 'PurchaseOrderList',
            contextPath: '/PurchaseOrder'
        },
        CustomPageDefinitions
    );
});
