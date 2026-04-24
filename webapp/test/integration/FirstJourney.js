sap.ui.define([
    "sap/ui/test/opaQunit",
    "./pages/JourneyRunner"
], function (opaTest, runner) {
    "use strict";

    // Smoke-test journey for the generated Fiori elements purchase order pages.
    // It starts the FLP sandbox, verifies that the list report is available,
    // navigates to the first purchase order object page, then tears the app down.
    function journey() {
        QUnit.module("First journey");

        opaTest("Start application", function (Given, When, Then) {
            Given.iStartMyApp();

            Then.onThePurchaseOrderList.iSeeThisPage();
            Then.onThePurchaseOrderList.onTable().iCheckColumns(5, {"PurchaseOrder":{"header":"Purchase Order"},"PurchaseOrderType":{"header":"Purchasing Doc. Type"},"PurchaseOrderSubtype":{"header":"Control indicator"},"PurchasingDocumentOrigin":{"header":"Status"},"PurchasingDocumentProcessCode":{"header":"Process Indicator"}});

        });


        opaTest("Navigate to ObjectPage", function (Given, When, Then) {
            // Note: this test will fail if the ListReport page doesn't show any data
            
            When.onThePurchaseOrderList.onFilterBar().iExecuteSearch();
            
            Then.onThePurchaseOrderList.onTable().iCheckRows();

            When.onThePurchaseOrderList.onTable().iPressRow(0);
            Then.onThePurchaseOrderObjectPage.iSeeThisPage();

        });

        opaTest("Teardown", function (Given, When, Then) { 
            // Cleanup
            Given.iTearDownMyApp();
        });
    }

    runner.run([journey]);
});
