sap.ui.define(['sap/fe/test/ObjectPage'], function(ObjectPage) {
    'use strict';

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