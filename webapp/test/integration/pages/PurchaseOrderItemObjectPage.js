sap.ui.define(['sap/fe/test/ObjectPage'], function(ObjectPage) {
    'use strict';

    // Page object for the purchase order item object page. The context path
    // matches the child navigation from PurchaseOrder to _PurchaseOrderItem.
    var CustomPageDefinitions = {
        actions: {},
        assertions: {}
    };

    return new ObjectPage(
        {
            appId: 'com.universap.po.purchaseorderpfe',
            componentId: 'PurchaseOrderItemObjectPage',
            contextPath: '/PurchaseOrder/_PurchaseOrderItem'
        },
        CustomPageDefinitions
    );
});
