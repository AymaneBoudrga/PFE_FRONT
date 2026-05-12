sap.ui.require([
    "com/universap/po/purchaseorderpfe/util/UploadService"
], function (UploadService) {
    "use strict";

    // Unit coverage for update change flags. These tests guard the upload
    // payload contract where only edited fields should set their matching x_*
    // flag and SAP field aliases must canonicalize to the backend API names.
    QUnit.module("UploadService change flags");

    function itemRow(mCurrent, mOriginal) {
        return UploadService.addItemChangeFlags(Object.assign({
            purchase_order: "4500000795",
            purchase_order_item: "10",
            plant: "D001",
            material: "1000000010",
            order_quantity: "450",
            purchase_order_quantity_unit: "EA",
            net_price_amount: "600",
            net_price_quantity: "1",
            order_price_unit: "EA",
            source_sheet: "2 - PurchaseOrderItem",
            source_line: 10,
            source_item: "10"
        }, mCurrent || {}), Object.assign({
            purchase_order_item: "10",
            plant: "D001",
            material: "1000000010",
            order_quantity: "450",
            purchase_order_quantity_unit: "EA",
            net_price_amount: "600",
            net_price_quantity: "1",
            order_price_unit: "EA"
        }, mOriginal || {}));
    }

    QUnit.test("Editing only order_quantity sets only x_order_quantity", function (assert) {
        var oRow = itemRow({ order_quantity: "980" });

        assert.strictEqual(oRow.x_order_quantity, true);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, false);
        assert.strictEqual(oRow.x_net_price_amount, false);
    });

    QUnit.test("Editing only purchase_order_quantity_unit sets only x_purchase_order_quantity_unit", function (assert) {
        var oRow = itemRow({ purchase_order_quantity_unit: "KG" });

        assert.strictEqual(oRow.x_order_quantity, false);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, true);
        assert.strictEqual(oRow.x_net_price_amount, false);
    });

    QUnit.test("Editing only net_price_amount sets only x_net_price_amount", function (assert) {
        var oRow = itemRow({ net_price_amount: "700" });

        assert.strictEqual(oRow.x_order_quantity, false);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, false);
        assert.strictEqual(oRow.x_net_price_amount, true);
    });

    QUnit.test("Editing order_quantity and purchase_order_quantity_unit sets both flags", function (assert) {
        var oRow = itemRow({
            order_quantity: "980",
            purchase_order_quantity_unit: "KG"
        });

        assert.strictEqual(oRow.x_order_quantity, true);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, true);
        assert.strictEqual(oRow.x_net_price_amount, false);
    });

    QUnit.test("Clearing order_quantity to blank sets x_order_quantity", function (assert) {
        var oRow = itemRow({ order_quantity: "" });

        assert.strictEqual(oRow.order_quantity, "");
        assert.strictEqual(oRow.x_order_quantity, true);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, false);
        assert.strictEqual(oRow.x_net_price_amount, false);
    });

    QUnit.test("Unchanged row sends all x flags as false", function (assert) {
        var oRow = itemRow();
        var aFlags = Object.keys(oRow).filter(function (sKey) {
            return sKey.indexOf("x_") === 0;
        });

        assert.ok(aFlags.length > 0);
        assert.ok(aFlags.every(function (sKey) {
            return oRow[sKey] === false;
        }));
    });

    QUnit.test("Changing quantity back to the original sets x_order_quantity false", function (assert) {
        var oRow = itemRow({ order_quantity: "450" });

        assert.strictEqual(oRow.x_order_quantity, false);
    });

    QUnit.test("Overdelivery tolerance keeps the API field name with InPct", function (assert) {
        var oRow = itemRow({
            overdeliv_tolrtd_lmt_ratio_in_pct: "5"
        }, {
            overdeliv_tolrtd_lmt_ratio_in_pct: "0"
        });

        assert.strictEqual(oRow.overdeliv_tolrtd_lmt_ratio_in_pct, "5");
        assert.strictEqual(oRow.overdeliv_tolrtd_lmt_ratio_pct, undefined);
        assert.strictEqual(oRow.x_overdeliv_ratio_pct, true);
    });

    QUnit.test("Underdelivery tolerance keeps the API field name with InPct", function (assert) {
        var oRow = itemRow({
            underdlv_tolrtd_lmt_ratio_pct: "5"
        }, {
            underdeliv_tolrtd_lmt_ratio_in_pct: "0"
        });

        assert.strictEqual(oRow.underdeliv_tolrtd_lmt_ratio_in_pct, "5");
        assert.strictEqual(oRow.underdlv_tolrtd_lmt_ratio_pct, undefined);
        assert.strictEqual(oRow.x_underdlv_ratio_pct, true);
    });

    QUnit.test("Down payment percentage keeps the full API field name", function (assert) {
        var oRow = itemRow({
            down_payment_pct_of_tot_amt: "10.00"
        }, {
            down_payment_percentage_of_tot_amt: "0.00"
        });

        assert.strictEqual(oRow.down_payment_percentage_of_tot_amt, "10.00");
        assert.strictEqual(oRow.down_payment_pct_of_tot_amt, undefined);
        assert.strictEqual(oRow.x_down_payment_pct_of_tot_amt, true);
    });

    QUnit.test("Expected example marks quantity and UoM changed but net price unchanged", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order: "4500000795",
            purchase_order_item: "10",
            order_quantity: "980",
            purchase_order_quantity_unit: "EA",
            net_price_amount: "600"
        }, {
            purchase_order: "4500000795",
            purchase_order_item: "10",
            order_quantity: "450",
            purchase_order_quantity_unit: "PC",
            net_price_amount: "600"
        });

        assert.strictEqual(oRow.x_order_quantity, true);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, true);
        assert.strictEqual(oRow.x_net_price_amount, false);
    });

    QUnit.test("Alias quantity maps to order_quantity", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            quantity: "980"
        }, {
            purchase_order_item: "10",
            order_quantity: "450"
        });

        assert.strictEqual(oRow.order_quantity, "980");
        assert.strictEqual(oRow.x_order_quantity, true);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "quantity"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_quantity"));
    });

    QUnit.test("Alias uo_m maps to purchase_order_quantity_unit", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            uo_m: "KG"
        }, {
            purchase_order_item: "10",
            purchase_order_quantity_unit: "EA"
        });

        assert.strictEqual(oRow.purchase_order_quantity_unit, "KG");
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, true);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "uo_m"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_uo_m"));
    });

    QUnit.test("Alias net_price maps to net_price_amount", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            net_price: "700"
        }, {
            purchase_order_item: "10",
            net_price_amount: "600"
        });

        assert.strictEqual(oRow.net_price_amount, "700");
        assert.strictEqual(oRow.x_net_price_amount, true);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "net_price"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_net_price"));
    });

    QUnit.test("Alias price maps to net_price_amount", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            price: "700"
        }, {
            purchase_order_item: "10",
            net_price_amount: "600"
        });

        assert.strictEqual(oRow.net_price_amount, "700");
        assert.strictEqual(oRow.x_net_price_amount, true);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "price"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_price"));
    });

    QUnit.test("Excel Price Unit alias maps to net_price_quantity", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            price_unit: "10"
        }, {
            purchase_order_item: "10",
            net_price_quantity: "1"
        });

        assert.strictEqual(oRow.net_price_quantity, "10");
        assert.strictEqual(oRow.x_net_price_quantity, true);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "price_unit"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_price_unit"));
    });

    QUnit.test("Net price unit alias maps to net_price_quantity", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            net_price_unit: "10"
        }, {
            purchase_order_item: "10",
            net_price_quantity: "1"
        });

        assert.strictEqual(oRow.net_price_quantity, "10");
        assert.strictEqual(oRow.x_net_price_quantity, true);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "net_price_unit"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_net_price_unit"));
    });

    QUnit.test("x_net_price_quantity is false when Price Unit unchanged", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            price_unit: "10"
        }, {
            purchase_order_item: "10",
            net_price_quantity: "10.00"
        });

        assert.strictEqual(oRow.net_price_quantity, "10");
        assert.strictEqual(oRow.x_net_price_quantity, false);
    });

    QUnit.test("Excel Order Price Unit maps to order_price_unit", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            order_price_unit: "EA"
        }, {
            purchase_order_item: "10",
            order_price_unit: "PC"
        });

        assert.strictEqual(oRow.order_price_unit, "EA");
        assert.strictEqual(oRow.x_order_price_unit, true);
    });

    QUnit.test("Only Price Unit changed sets only x_net_price_quantity among price flags", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order: "4500000795",
            purchase_order_item: "10",
            net_price_amount: "600",
            net_price_quantity: "10",
            order_price_unit: "EA"
        }, {
            purchase_order: "4500000795",
            purchase_order_item: "10",
            net_price_amount: "600",
            net_price_quantity: "1",
            order_price_unit: "EA"
        });

        assert.strictEqual(oRow.net_price_amount, "600");
        assert.strictEqual(oRow.net_price_quantity, "10");
        assert.strictEqual(oRow.order_price_unit, "EA");
        assert.strictEqual(oRow.x_net_price_amount, false);
        assert.strictEqual(oRow.x_net_price_quantity, true);
        assert.strictEqual(oRow.x_order_price_unit, false);
    });

    QUnit.test("Changing Price Unit back to original resets x_net_price_quantity false", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            net_price_quantity: "10"
        }, {
            purchase_order_item: "10",
            net_price_quantity: "10.00"
        });

        assert.strictEqual(oRow.x_net_price_quantity, false);
    });

    QUnit.test("Only Order Price Unit changed sets only x_order_price_unit among price flags", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            net_price_quantity: "10",
            order_price_unit: "EA"
        }, {
            purchase_order_item: "10",
            net_price_quantity: "10",
            order_price_unit: "PC"
        });

        assert.strictEqual(oRow.net_price_quantity, "10");
        assert.strictEqual(oRow.order_price_unit, "EA");
        assert.strictEqual(oRow.x_net_price_quantity, false);
        assert.strictEqual(oRow.x_order_price_unit, true);
    });

    QUnit.test("Only Net Price changed sets only x_net_price_amount among price flags", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            net_price_amount: "600",
            net_price_quantity: "10",
            order_price_unit: "EA"
        }, {
            purchase_order_item: "10",
            net_price_amount: "500",
            net_price_quantity: "10",
            order_price_unit: "EA"
        });

        assert.strictEqual(oRow.net_price_amount, "600");
        assert.strictEqual(oRow.net_price_quantity, "10");
        assert.strictEqual(oRow.order_price_unit, "EA");
        assert.strictEqual(oRow.x_net_price_amount, true);
        assert.strictEqual(oRow.x_net_price_quantity, false);
        assert.strictEqual(oRow.x_order_price_unit, false);
    });

    QUnit.test("Source metadata does not create x flags", function (assert) {
        var oRow = itemRow({
            source_sheet: "2 - PurchaseOrderItem",
            source_line: 99,
            source_item: "10"
        });

        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_source_sheet"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_source_line"));
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_source_item"));
    });

    QUnit.test("Display alias item_number does not create x_item_number", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            item_number: "10",
            order_quantity: "450"
        }, {
            purchase_order_item: "10",
            order_quantity: "450"
        });

        assert.strictEqual(oRow.purchase_order_item, "10");
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "x_item_number"));
    });

    QUnit.test("Material is compared as text with leading zeros preserved", function (assert) {
        var oRow = itemRow({
            material: "000123"
        }, {
            material: "123"
        });

        assert.strictEqual(oRow.x_material, true);
    });

    QUnit.test("Tax code is compared as text with leading zero preserved", function (assert) {
        var oRow = itemRow({
            tax_code: "05"
        }, {
            tax_code: "5"
        });

        assert.strictEqual(oRow.x_tax_code, true);
    });

    QUnit.test("Numeric values 980, 980.0, and 980.00 are treated as equal", function (assert) {
        var oRowA = itemRow({
            order_quantity: "980.0"
        }, {
            order_quantity: "980"
        });
        var oRowB = itemRow({
            order_quantity: "980.00"
        }, {
            order_quantity: "980.0"
        });

        assert.strictEqual(oRowA.x_order_quantity, false);
        assert.strictEqual(oRowB.x_order_quantity, false);
    });

    QUnit.test("Comma decimal numeric values compare safely", function (assert) {
        var oRow = itemRow({
            order_quantity: "980,50"
        }, {
            order_quantity: "980.50"
        });

        assert.strictEqual(oRow.x_order_quantity, false);
    });

    QUnit.test("Canonical field wins when alias and canonical both exist", function (assert) {
        var oRow = UploadService.addItemChangeFlags({
            purchase_order_item: "10",
            quantity: "980",
            order_quantity: "450"
        }, {
            purchase_order_item: "10",
            order_quantity: "450"
        });

        assert.strictEqual(oRow.order_quantity, "450");
        assert.strictEqual(oRow.x_order_quantity, false);
    });

    QUnit.test("Payload builder compares edited rows against stored original rows", function (assert) {
        var oPayload = {
            items: [{
                purchase_order: "4500000795",
                purchase_order_item: "10",
                order_quantity: "980",
                purchase_order_quantity_unit: "EA",
                net_price_amount: "600",
                __originalRow: {
                    purchase_order: "4500000795",
                    purchase_order_item: "10",
                    order_quantity: "450",
                    purchase_order_quantity_unit: "PC",
                    net_price_amount: "600"
                }
            }]
        };
        var oRow = UploadService.buildPayloadWithChangeFlags(oPayload).items[0];

        assert.strictEqual(oRow.x_order_quantity, true);
        assert.strictEqual(oRow.x_purchase_order_quantity_unit, true);
        assert.strictEqual(oRow.x_net_price_amount, false);
        assert.notOk(Object.prototype.hasOwnProperty.call(oRow, "__originalRow"));
    });

    QUnit.start();
});
