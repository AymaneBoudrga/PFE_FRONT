sap.ui.define([
    "com/universap/po/purchaseorderpfe/util/PreviewModelBuilder",
    "com/universap/po/purchaseorderpfe/util/HistoryFormatter",
    "com/universap/po/purchaseorderpfe/util/LanguageHeaders"
], function (PreviewModelBuilder, HistoryFormatter, LanguageHeaders) {
    "use strict";

    // Handles the full upload pipeline: parse CSV/XLSX, normalize template rows,
    // validate CREATE/UPDATE grouping rules, call the ABAP HTTP endpoint, and
    // return UI-ready result/history structures.
    var PO_UPLOAD_SERVICE_URL = "/sap/bc/http/sap/zhttps_po_upload?sap-client=080";
    var DEFAULT_SERVICE_BASE_URL = PO_UPLOAD_SERVICE_URL;
    var MAX_UPLOAD_FILE_BYTES = 10 * 1024 * 1024;
    var EMPTY_UPLOAD_FILE_MESSAGE = "The file is empty. Please fill in the file before importing.";
    var SERVICE_CONFIG = {
        baseUrl: "",
        sapClient: "080",
        useBasicAuthDevOnly: false,
        basicAuthUser: "",
        basicAuthPassword: ""
    };
    var TEMPLATE_FILENAME = "PO_UPLOAD_TEMPLATE.xlsx";
    var TEMPLATE_FR_FILENAME = "PO_UPLOAD_TEMPLATE_FR.xlsx";
    var TEMPLATE_PATH = "assets/Template/PO_UPLOAD_TEMPLATE.xlsx";
    var CUSTOM_FIELD_MIN_COLUMN_WIDTH = 26;
    var CUSTOM_FIELD_MAX_COLUMN_WIDTH = 42;
    var BULK_HISTORY_STORAGE_KEY = "universap-po-bulk-edit-history";
    var LANGUAGE_CODE_ALIASES = {
        "1": "EN",
        "e": "EN",
        "en": "EN",
        "english": "EN"
    };
    var PO_NOTE_TEXT_OBJECT_TYPE_ALIASES = {
        "1": "F01",
        "01": "F01",
        "f01": "F01",
        "header": "F01",
        "header note": "F01",
        "po note": "F01"
    };
    var ITEM_NOTE_TEXT_OBJECT_TYPE_ALIASES = {
        "1": "F02",
        "01": "F02",
        "2": "F02",
        "02": "F02",
        "f02": "F02",
        "item": "F02",
        "item note": "F02"
    };
    var HEADER_CHANGE_FLAG_MAP = {
        purchase_order_type: "x_purchase_order_type",
        purchase_order_subtype: "x_purchase_order_subtype",
        purchasing_document_origin: "x_purchasing_doc_origin",
        purchase_order_date: "x_purchase_order_date",
        validity_start_date: "x_validity_start_date",
        validity_end_date: "x_validity_end_date",
        language: "x_language",
        company_code: "x_company_code",
        purchasing_organization: "x_purchasing_organization",
        purchasing_group: "x_purchasing_group",
        supplier: "x_supplier",
        document_currency: "x_document_currency",
        exchange_rate: "x_exchange_rate",
        exchange_rate_is_fixed: "x_exchange_rate_is_fixed",
        payment_terms: "x_payment_terms",
        cash_discount1_days: "x_cash_discount1_days",
        cash_discount1_percent: "x_cash_discount1_percent",
        cash_discount2_days: "x_cash_discount2_days",
        cash_discount2_percent: "x_cash_discount2_percent",
        net_payment_days: "x_net_payment_days",
        incoterms_classification: "x_incoterms_classification",
        incoterms_transfer_location: "x_incoterms_transfer_loc",
        incoterms_version: "x_incoterms_version",
        incoterms_location1: "x_incoterms_location1",
        incoterms_location2: "x_incoterms_location2",
        supp_resp_sales_person_name: "x_supp_resp_sales_person_name",
        supplier_phone_number: "x_supplier_phone_number",
        tax_return_country: "x_tax_return_country",
        vat_registration_country: "x_vat_registration_country"
    };
    var ITEM_CHANGE_FLAG_MAP = {
        purchase_order_item_category: "x_purchase_order_item_category",
        document_currency: "x_document_currency",
        purch_doc_deletion_code: "x_purch_doc_deletion_code",
        material_group: "x_material_group",
        material: "x_material",
        purchase_order_item_text: "x_purchase_order_item_text",
        product_type_code: "x_product_type_code",
        supplier_material_number: "x_supplier_material_number",
        company_code: "x_company_code",
        plant: "x_plant",
        storage_location: "x_storage_location",
        order_quantity: "x_order_quantity",
        purchase_order_quantity_unit: "x_purchase_order_quantity_unit",
        base_unit: "x_base_unit",
        net_price_amount: "x_net_price_amount",
        net_price_quantity: "x_net_price_quantity",
        order_price_unit: "x_order_price_unit",
        pricing_date_control: "x_pricing_date_control",
        goods_receipt_is_expected: "x_goods_receipt_is_expected",
        invoice_is_expected: "x_invoice_is_expected",
        invoice_is_goods_receipt_based: "x_inv_is_gr_based",
        goods_receipt_is_non_valuated: "x_gr_is_non_valuated",
        is_completely_delivered: "x_is_completely_delivered",
        is_finally_invoiced: "x_is_finally_invoiced",
        is_order_ackn_rqd: "x_is_order_ackn_rqd",
        overdeliv_tolrtd_lmt_ratio_in_pct: "x_overdeliv_ratio_pct",
        underdeliv_tolrtd_lmt_ratio_in_pct: "x_underdlv_ratio_pct",
        account_assignment_category: "x_account_assignment_category",
        multi_acct_assgmt_distribution: "x_multi_acct_distribution",
        profit_center: "x_profit_center",
        incoterms_classification: "x_incoterms_classification",
        incoterms_location1: "x_incoterms_location1",
        incoterms_location2: "x_incoterms_location2",
        purchase_contract: "x_purchase_contract",
        purchase_contract_item: "x_purchase_contract_item",
        purchase_requisition: "x_purchase_requisition",
        purchase_requisition_item: "x_purchase_requisition_item",
        tax_code: "x_tax_code",
        tax_country: "x_tax_country",
        tax_determination_date: "x_tax_determination_date",
        batch: "x_batch",
        is_returns_item: "x_is_returns_item",
        purchasing_item_is_free_of_charge: "x_purch_item_is_free_of_charge",
        down_payment_type: "x_down_payment_type",
        down_payment_percentage_of_tot_amt: "x_down_payment_pct_of_tot_amt",
        down_payment_amount: "x_down_payment_amount",
        down_payment_due_date: "x_down_payment_due_date"
    };
    var ITEM_CANONICAL_FIELD_ALIASES = {
        item_number: "purchase_order_item",
        quantity: "order_quantity",
        uo_m: "purchase_order_quantity_unit",
        uom: "purchase_order_quantity_unit",
        net_price: "net_price_amount",
        price: "net_price_amount",
        price_unit: "net_price_quantity",
        net_price_unit: "net_price_quantity",
        supplier_resp_sales_person_name: "supp_resp_sales_person_name",
        vatregistration_country: "vat_registration_country",
        purchasing_document_deletion_code: "purch_doc_deletion_code",
        purch_item_is_free_of_charge: "purchasing_item_is_free_of_charge",
        purchitem_is_free_of_charge: "purchasing_item_is_free_of_charge",
        free_of_charge: "purchasing_item_is_free_of_charge",
        down_payment_pct_of_tot_amt: "down_payment_percentage_of_tot_amt",
        overdeliv_tolrtd_lmt_ratio_pct: "overdeliv_tolrtd_lmt_ratio_in_pct",
        overdlv_tolrtd_lmt_ratio_pct: "overdeliv_tolrtd_lmt_ratio_in_pct",
        underdeliv_tolrtd_lmt_ratio_pct: "underdeliv_tolrtd_lmt_ratio_in_pct",
        underdlv_tolrtd_lmt_ratio_pct: "underdeliv_tolrtd_lmt_ratio_in_pct",
        underdlv_tolrtd_lmt_ratio_in_pct: "underdeliv_tolrtd_lmt_ratio_in_pct",
        multiple_acct_assgmt_distribution: "multi_acct_assgmt_distribution"
    };
    var NUMERIC_CHANGE_FIELDS = [
        "exchange_rate",
        "cash_discount1_days",
        "cash_discount1_percent",
        "cash_discount2_days",
        "cash_discount2_percent",
        "net_payment_days",
        "order_quantity",
        "net_price_amount",
        "net_price_quantity",
        "overdeliv_tolrtd_lmt_ratio_in_pct",
        "underdeliv_tolrtd_lmt_ratio_in_pct",
        "down_payment_percentage_of_tot_amt",
        "down_payment_amount"
    ].reduce(function (oMap, sFieldName) {
        oMap[sFieldName] = true;
        return oMap;
    }, Object.create(null));
    var ITEM_ONLY_PAYLOAD_FIELDS = {
        overdeliv_tolrtd_lmt_ratio_in_pct: true,
        underdeliv_tolrtd_lmt_ratio_in_pct: true
    };
    var ITEM_SAP_ODATA_PROPERTY_BY_PAYLOAD_KEY = {
        purchase_order_item: "PurchaseOrderItem",
        order_quantity: "OrderQuantity",
        purchase_order_quantity_unit: "PurchaseOrderQuantityUnit",
        net_price_amount: "NetPriceAmount",
        net_price_quantity: "NetPriceQuantity",
        order_price_unit: "OrderPriceUnit",
        down_payment_percentage_of_tot_amt: "DownPaymentPercentageOfTotAmt",
        down_payment_amount: "DownPaymentAmount",
        down_payment_due_date: "DownPaymentDueDate",
        down_payment_type: "DownPaymentType",
        purchasing_item_is_free_of_charge: "PurchasingItemIsFreeOfCharge",
        overdeliv_tolrtd_lmt_ratio_in_pct: "OverdelivTolrtdLmtRatioInPct",
        underdeliv_tolrtd_lmt_ratio_in_pct: "UnderdelivTolrtdLmtRatioInPct"
    };

    /**
     * @typedef {"HEADER" | "ITEM"} CustomFieldEntity
     * @typedef {"STRING" | "NUMBER" | "BOOLEAN" | "DATE"} CustomFieldValueType
     * @typedef {{
     *   entity: CustomFieldEntity,
     *   odataName: string,
     *   label: string,
     *   edmType?: string,
     *   templateSheet: string,
     *   valueType: CustomFieldValueType,
     *   nullable?: boolean,
     *   maxLength?: string
     * }} AvailableCustomField
     * @typedef {{
     *   entity: CustomFieldEntity,
     *   id: string,
     *   purchaseOrder: string,
     *   purchaseOrderItem: string,
     *   odataName: string,
     *   value: string,
     *   valueType: CustomFieldValueType
     * }} SelectedCustomField
     */

    // The official workbook template uses these exact sheet names. Each entry
    // maps a sheet to the payload array expected by the backend.
    var SHEET_CONFIG = {
        "1 - PurchaseOrder": {
            key: "headers",
            label: "Headers",
            icon: "sap-icon://document",
            type: "header"
        },
        "2 - PurchaseOrderItem": {
            key: "items",
            label: "Items",
            icon: "sap-icon://list",
            type: "item"
        },
        "3 - ScheduleLine": {
            key: "schedule_lines",
            label: "Schedule Lines",
            icon: "sap-icon://calendar",
            type: "child",
            requiresItem: true
        },
        "4 - AccountAssignment": {
            key: "account_assign",
            label: "Account Assignments",
            icon: "sap-icon://account",
            type: "child",
            requiresItem: true
        },
        "5 - PONote": {
            key: "po_notes",
            label: "PO Notes",
            icon: "sap-icon://notes",
            type: "child"
        },
        "6 - ItemNote": {
            key: "item_notes",
            label: "Item Notes",
            icon: "sap-icon://notes",
            type: "child",
            requiresItem: true
        }
    };

    var SHEET_NAME_BY_TEMPLATE_NAME = Object.keys(SHEET_CONFIG).reduce(function (oMap, sSheetName) {
        var sTemplateName = sSheetName.replace(/^\d+\s*-\s*/, "");

        oMap[sTemplateName] = sSheetName;
        oMap[sSheetName] = sSheetName;
        return oMap;
    }, {});

    var TEMPLATE_FR_SHEET_NAMES = {
        "\ud83d\udccb Instructions": "\ud83d\udccb Instructions",
        "1 - PurchaseOrder": "1 - CommandeAchat",
        "2 - PurchaseOrderItem": "2 - PosteCommande",
        "3 - ScheduleLine": "3 - Echeance",
        "4 - AccountAssignment": "4 - Imputation",
        "5 - PONote": "5 - TexteEntete",
        "6 - ItemNote": "6 - TextePoste",
        "7 - SupplierAddress": "7 - AdresseFournisseur"
    };

    Object.keys(TEMPLATE_FR_SHEET_NAMES).forEach(function (sEnglishSheetName) {
        var sFrenchSheetName = TEMPLATE_FR_SHEET_NAMES[sEnglishSheetName];
        var sCanonicalSheetName = SHEET_CONFIG[sEnglishSheetName] ? sEnglishSheetName : "";

        if (!sCanonicalSheetName) {
            return;
        }

        SHEET_NAME_BY_TEMPLATE_NAME[sFrenchSheetName] = sCanonicalSheetName;
        SHEET_NAME_BY_TEMPLATE_NAME[sFrenchSheetName.replace(/^\d+\s*-\s*/, "")] = sCanonicalSheetName;
    });

    function _canonicalTemplateSheetName(sSheetName) {
        var sTrimmed = _toTrimmedString(sSheetName);
        var sUnnumbered = sTrimmed.replace(/^\d+\s*-\s*/, "");

        return SHEET_NAME_BY_TEMPLATE_NAME[sTrimmed] ||
            SHEET_NAME_BY_TEMPLATE_NAME[sUnnumbered] ||
            (SHEET_CONFIG[sTrimmed] ? sTrimmed : "");
    }

    var FRIENDLY_FIELD_LABELS = {
        ID: "ID",
        PurchaseOrder: "Purchase Order",
        PurchaseOrderItem: "Item Number",
        PurchaseOrderType: "PO Type",
        CompanyCode: "Company Code",
        PurchasingOrganization: "Purchasing Org",
        PurchasingGroup: "Purchasing Group",
        Supplier: "Vendor",
        DocumentCurrency: "Currency",
        PurchaseOrderDate: "Document Date",
        PaymentTerms: "Payment Terms",
        IncotermsClassification: "Incoterms",
        IncotermsLocation1: "Incoterms Location 1",
        IncotermsLocation2: "Incoterms Location 2",
        IncotermsTransferLocation: "Incoterms Transfer Location",
        TaxCode: "Tax Code",
        Material: "Material",
        PurchaseOrderItemText: "Short Text",
        Plant: "Plant",
        StorageLocation: "Storage Location",
        OrderQuantity: "Quantity",
        PurchaseOrderQuantityUnit: "UoM",
        NetPriceAmount: "Net Price",
        NetPriceQuantity: "Price Unit",
        OrderPriceUnit: "Order Price Unit",
        ScheduleLineDeliveryDate: "Delivery Date",
        ScheduleLine: "Schedule Line",
        ScheduleLineOrderQuantity: "Schedule Quantity",
        AccountAssignmentCategory: "Account Assignment",
        AccountAssignmentNumber: "Account Assignment Number",
        CostCenter: "Cost Center",
        GLAccount: "GL Account",
        TextObjectType: "Text Object Type",
        Language: "Language",
        PlainLongText: "Long Text"
    };

    var TEMPLATE_FR_EXACT_TEXTS = {
        "UniversAP \u2014 Purchase Order Mass Upload Template": "UniversAP - Modele de chargement en masse des commandes d'achat",
        "SAP API_PURCHASEORDER_2  \u00b7  S/4HANA  \u00b7  OData V4  \u00b7  Fill only business input fields": "SAP API_PURCHASEORDER_2  -  S/4HANA  -  OData V4  -  Renseignez uniquement les champs metier",
        "How to use": "Mode d'emploi",
        "1.  Fill one row per record. The \ud83d\udd11 key columns link rows across sheets \u2014 always fill them.": "1.  Renseignez une ligne par enregistrement. Les colonnes cles relient les lignes entre les feuilles; renseignez-les toujours.",
        "2.  Fields marked * are REQUIRED. SAP will reject records missing these values.": "2.  Les champs marques * sont obligatoires. SAP rejettera les enregistrements sans ces valeurs.",
        "3.  All SAP auto-computed fields have been removed \u2014 only fields you can provide are shown.": "3.  Les champs calcules automatiquement par SAP ont ete retires; seuls les champs saisissables sont affiches.",
        "4.  In every sheet, fill ID in the FIRST column for NEW purchase orders. Use the same ID on all related rows across sheets (example: A, B, C).": "4.  Dans chaque feuille, renseignez l'ID dans la PREMIERE colonne pour les nouvelles commandes d'achat. Utilisez le meme ID sur toutes les lignes liees entre les feuilles (exemple : A, B, C).",
        "5.  For existing PO updates, always fill the real Purchase Order number on all related rows across sheets. ID may also be filled for clarity.": "5.  Pour mettre a jour des commandes existantes, renseignez toujours le vrai numero de commande d'achat sur toutes les lignes liees. L'ID peut aussi etre renseigne pour plus de clarte.",
        "6.  ID tells the app which item/schedule/account/note rows belong to the same NEW PO when Purchase Order is blank (CREATE).": "6.  L'ID indique a l'application quelles lignes de poste, echeance, imputation ou note appartiennent a la meme NOUVELLE commande quand la commande d'achat est vide (CREATE).",
        "7.  Keep item numbers unique inside each PO (00010, 00020, 00030, ...).": "7.  Gardez les numeros de poste uniques dans chaque commande d'achat (00010, 00020, 00030, ...).",
        "8.  For one NEW PO, use one header row and one or many item rows; all those rows must share the same ID.": "8.  Pour une NOUVELLE commande, utilisez une ligne d'en-tete et une ou plusieurs lignes de poste; toutes ces lignes doivent partager le meme ID.",
        "Sheet Index": "Index des feuilles",
        "1 - PurchaseOrder": "1 - CommandeAchat",
        "2 - PurchaseOrderItem": "2 - PosteCommande",
        "3 - ScheduleLine": "3 - Echeance",
        "4 - AccountAssignment": "4 - Imputation",
        "5 - PONote": "5 - TexteEntete",
        "6 - ItemNote": "6 - TextePoste",
        "7 - SupplierAddress": "7 - AdresseFournisseur",
        "Core header: organization, supplier, payment terms, incoterms, tax": "En-tete principal : organisation, fournisseur, conditions de paiement, incoterms, taxes",
        "Line items: material, quantity, price, delivery flags, tax": "Postes : article, quantite, prix, indicateurs de livraison, taxes",
        "Delivery schedule per item: dates, quantities, batch": "Echeancier de livraison par poste : dates, quantites, lot",
        "Cost center, G/L account, WBS element, fund per item": "Centre de couts, compte general, element OTP et fonds par poste",
        "Free-text notes at PO header level": "Notes en texte libre au niveau de l'en-tete de commande",
        "Free-text notes at line item level": "Notes en texte libre au niveau du poste",
        "Manual supplier address override per PO": "Adresse fournisseur manuelle de remplacement par commande",
        "TextObjectType (ex: F01 = Header Note) \u00b7 Language (ex: EN) \u00b7 PlainLongText": "TextObjectType (ex. : F01 = Note d'en-tete) - Language (ex. : EN) - PlainLongText",
        "TextObjectType (ex: F02 = Item Note) \u00b7 Language \u00b7 PlainLongText": "TextObjectType (ex. : F02 = Note de poste) - Language - PlainLongText",
        "Legend:   \ud83d\udd11 Blue = Key field (repeat on every row)    * Amber = Required    White = Optional input": "Legende :   \ud83d\udd11 Bleu = Champ cle (a repeter sur chaque ligne)    * Ambre = Obligatoire    Blanc = Saisie optionnelle",
        "Purchase Order Header": "En-tete commande d'achat",
        "Purchase Order Item": "Poste commande d'achat",
        "Schedule Line": "Echeance",
        "Account Assignment": "Imputation",
        "PO Header Note": "Texte d'en-tete commande",
        "PO Item Note": "Texte de poste commande",
        "Supplier Address": "Adresse fournisseur",
        "Purchase Order": "Commande d'achat",
        "Item Number": "Numero de poste",
        "PO Type": "Type commande",
        "Company Code": "Societe",
        "Purchasing Org": "Organisation d'achat",
        "Purchasing Group": "Groupe acheteurs",
        "Vendor": "Fournisseur",
        "Currency": "Devise",
        "Document Date": "Date document",
        "Payment Terms": "Conditions paiement",
        "Tax Code": "Code taxe",
        "Material": "Article",
        "Short Text": "Designation courte",
        "Plant": "Division",
        "Storage Location": "Magasin",
        "Quantity": "Quantite",
        "UoM": "Unite",
        "Net Price": "Prix net",
        "Price Unit": "Unite prix",
        "Order Price Unit": "Unite prix commande",
        "Delivery Date": "Date livraison",
        "Schedule Line": "Echeance",
        "Schedule Quantity": "Quantite planifiee",
        "Account Assignment": "Imputation",
        "Account Assignment Number": "Numero d'imputation",
        "Cost Center": "Centre de couts",
        "GL Account": "Compte general",
        "Text Object Type": "Type de texte",
        "Language": "Langue",
        "Long Text": "Texte long",
        "\ud83d\udd11 ID": "\ud83d\udd11 ID",
        "\ud83d\udd11 Purchase Order": "\ud83d\udd11 Commande d'achat",
        "\ud83d\udd11 Item No.": "\ud83d\udd11 Numero poste",
        "\ud83d\udd11 Purchase Order Item": "\ud83d\udd11 Poste commande",
        "\ud83d\udd11 Schedule Line": "\ud83d\udd11 Echeance",
        "\ud83d\udd11 Acct Assgmt No.": "\ud83d\udd11 Numero imputation",
        "\ud83d\udd11 Text ID": "\ud83d\udd11 ID texte",
        "\ud83d\udd11 Language Key": "\ud83d\udd11 Cle langue",
        "Blue = Key field (fill on every row)": "Bleu = Champ cle (a renseigner sur chaque ligne)",
        "* Amber = Required": "* Ambre = Obligatoire",
        "White = Optional": "Blanc = Optionnel",
        "Dates: YYYY-MM-DD": "Dates : YYYY-MM-DD",
        "Booleans: true / false": "Booleens : true / false"
    };

    var TEMPLATE_FR_FIELD_LABELS = {
        "Acct Assignment Cat.": "Categorie d'imputation",
        "Acct Assgmt No.": "Numero d'imputation",
        "Acknowledgment Reqd.": "Accuse requis",
        "Activity Type": "Type d'activite",
        "Address Number": "Numero d'adresse",
        "Agreement Item": "Poste de contrat",
        "Asset": "Immobilisation",
        "Base Unit of Measure": "Unite de base",
        "Batch": "Lot",
        "Budget Period": "Periode budgetaire",
        "Business Area": "Domaine d'activite",
        "Business Process": "Processus metier",
        "CD Percentage 1": "Pourcentage escompte 1",
        "CD Percentage 2": "Pourcentage escompte 2",
        "Characteristic 1": "Caracteristique 1",
        "Characteristic 2": "Caracteristique 2",
        "Characteristic 3": "Caracteristique 3",
        "City": "Ville",
        "Collection": "Collection",
        "Collective Number": "Numero collectif",
        "Commodity Code": "Code marchandise",
        "Confirmation Control": "Controle confirmation",
        "Consumption": "Consommation",
        "Contract for Limit": "Contrat pour limite",
        "Control Indicator": "Indicateur de controle",
        "Controlling Area": "Perimetre analytique",
        "Cost Object": "Objet de cout",
        "Country": "Pays",
        "Country/Region Key": "Cle pays/region",
        "Customer": "Client",
        "Dangerous Goods Sts": "Statut marchandises dangereuses",
        "Days 1": "Jours 1",
        "Days 2": "Jours 2",
        "Days Net": "Jours net",
        "Del. Type f. Returns": "Type livraison pour retours",
        "Deletion Indicator": "Indicateur de suppression",
        "Deliv. Date Category": "Categorie date livraison",
        "Delivery Completed": "Livraison terminee",
        "Delivery Time": "Heure de livraison",
        "DiscountInKindEligibility": "Eligibilite remise en nature",
        "Distribut. Indicator": "Indicateur de repartition",
        "Distribution (%)": "Repartition (%)",
        "Diversion Status": "Statut diversion",
        "Doc. Condition No.": "Numero condition document",
        "Down Payment": "Acompte",
        "Down Payment %": "Acompte %",
        "Down Payment Amount": "Montant acompte",
        "Down Payment Type": "Type d'acompte",
        "Due Date for DP": "Date echeance acompte",
        "EAN/UPC": "EAN/UPC",
        "Earmarked Funds": "Fonds reserves",
        "Email Address": "Adresse e-mail",
        "End Date": "Date fin",
        "Estimated Price": "Prix estime",
        "Eval. Receipt Sett.": "Reglement entree evalue",
        "Exchange Rate": "Taux de change",
        "Expected Value": "Valeur attendue",
        "Final Invoice": "Facture finale",
        "Fixed Exchange Rate": "Taux de change fixe",
        "Free of Charge": "Gratuit",
        "Functional Area": "Domaine fonctionnel",
        "Fund": "Fonds",
        "Funds Center": "Centre financier",
        "G/L Account": "Compte general",
        "GR Non-Valuated": "Entree march. non valorisee",
        "GR Processing Time": "Delai traitement EM",
        "GR-Based Inv. Verif.": "Verification facture sur EM",
        "Goods Issue Date": "Date sortie marchandises",
        "Goods Receipt": "Entree marchandises",
        "Goods Recipient": "Destinataire marchandises",
        "Goods Supplier": "Fournisseur marchandises",
        "Grant": "Subvention",
        "Gross Weight": "Poids brut",
        "HSN/SAC Code": "Code HSN/SAC",
        "Higher-Level Item": "Poste superieur",
        "House Number": "Numero rue",
        "In-House Production": "Production interne",
        "Incoterms (Part 2)": "Incoterms (partie 2)",
        "Incoterms Location 1": "Lieu Incoterms 1",
        "Incoterms Location 2": "Lieu Incoterms 2",
        "Incoterms Version": "Version Incoterms",
        "Info Record Update": "Maj fiche info",
        "Intrastat Exclusion": "Exclusion Intrastat",
        "Intrastat Relevance": "Pertinence Intrastat",
        "Intrastat Srvc. Code": "Code service Intrastat",
        "Invoice Receipt": "Reception facture",
        "Invoicing Party": "Partie facturante",
        "Issuing Storage Loc.": "Magasin emetteur",
        "Item Category": "Categorie poste",
        "Item of Requisition": "Poste demande d'achat",
        "Language Key": "Cle langue",
        "Latest GR Date": "Derniere date EM",
        "Loading Date": "Date chargement",
        "Manual Address Number": "Numero adresse manuel",
        "Manufacturer": "Fabricant",
        "Manufacturer Material": "Article fabricant",
        "Material Avail. Date": "Date dispo article",
        "Material Freight Grp": "Groupe fret article",
        "Material Group": "Groupe articles",
        "Material Origin": "Origine article",
        "Material Type": "Type article",
        "Material Usage": "Utilisation article",
        "Matl. CFOP Category": "Categorie CFOP article",
        "Message on GR Requested": "Message sur EM demande",
        "Mfr. Part Number": "Reference fabricant",
        "NCM Code": "Code NCM",
        "Name": "Nom",
        "Net Order Price": "Prix net commande",
        "Net Order Value": "Valeur nette commande",
        "Net Weight": "Poids net",
        "Network": "Reseau",
        "Non-deductible": "Non deductible",
        "Open PO Quantity": "Quantite commande ouverte",
        "Oper./Act.": "Operation/activite",
        "Order": "Ordre",
        "Order Acknowledgment": "Accuse commande",
        "Order Quantity": "Quantite commande",
        "Order Unit": "Unite commande",
        "Origin Acceptance": "Acceptation origine",
        "Our Reference": "Notre reference",
        "Outline Agreement": "Contrat cadre",
        "Overall Limit": "Limite globale",
        "Overdeliv. Tolerance": "Tolerance surlivraison",
        "PO Date": "Date commande",
        "PSST Group": "Groupe PSST",
        "PSST Grouping Rule": "Regle regroupement PSST",
        "Package Number": "Numero package",
        "Partial Deliv./Item": "Livraison partielle/poste",
        "Partial Invoice": "Facture partielle",
        "Planned Deliv. Time": "Delai livraison planifie",
        "Postal Code": "Code postal",
        "Pricing Date Control": "Controle date prix",
        "Print Price": "Imprimer prix",
        "Prior Supplier": "Fournisseur precedent",
        "Procedure": "Procedure",
        "Process Indicator": "Indicateur processus",
        "Prod. Marketability Sts": "Statut commercialisation produit",
        "Product Type Group": "Groupe type produit",
        "Profit Center": "Centre de profit",
        "PurCon Item for Limit": "Poste contrat pour limite",
        "Purch. Doc. Category": "Categorie document achat",
        "Purch. Organization": "Organisation d'achat",
        "Purchasing Doc. Type": "Type document achat",
        "Purchase Order Date": "Date commande d'achat",
        "Purchase Requisition": "Demande d'achat",
        "Qual. Free Goods Dis.": "Remise gratuite qualifiee",
        "Quotation": "Offre",
        "Quotation Date": "Date offre",
        "RFQ": "Appel d'offres",
        "RFQ Item": "Poste appel d'offres",
        "Reason for Ordering": "Motif commande",
        "Reference Action": "Action reference",
        "Reference Document": "Document reference",
        "Reference Item": "Poste reference",
        "Region": "Region",
        "Rejection Indicator": "Indicateur rejet",
        "Reporting C/R": "Pays/region declaration",
        "Req. Tracking Number": "Numero suivi demande",
        "Requisitioner": "Demandeur",
        "Returns Item": "Poste retour",
        "Revision Level": "Niveau revision",
        "Route Schedule": "Programme itineraire",
        "SD Document": "Document SD",
        "Safety Data Sheet Sts": "Statut fiche securite",
        "Salesperson": "Commercial",
        "Scheduled Quantity": "Quantite planifiee",
        "Season": "Saison",
        "Season Comp. Ind": "Ind. completude saison",
        "Season Year": "Annee saison",
        "Service Performer": "Prestataire",
        "Shipping Block": "Blocage expedition",
        "Shipping Instruction": "Instruction expedition",
        "Special Stock": "Stock special",
        "Srv.-Based Inv. Ver.": "Verification facture sur service",
        "Start Date": "Date debut",
        "Stat.-Rel. Del. Date": "Date liv. stat.",
        "Statistical": "Statistique",
        "Status": "Statut",
        "Stock Segment": "Segment stock",
        "Stock Type": "Type stock",
        "Street": "Rue",
        "Subitem Category": "Categorie sous-poste",
        "Subitem Interval": "Intervalle sous-poste",
        "Subnumber": "Sous-numero",
        "Supplier Batch": "Lot fournisseur",
        "Supplier Check Sts": "Statut controle fournisseur",
        "Supplier Mat. No.": "Numero article fournisseur",
        "Supplier Phone": "Telephone fournisseur",
        "Supplier Subrange": "Sous-gamme fournisseur",
        "Supplying Plant": "Division livrante",
        "Tax Ctry/Reg.": "Pays/region taxe",
        "Tax Date": "Date taxe",
        "Tax Jurisdiction": "Juridiction fiscale",
        "Text ID": "ID texte",
        "Theme": "Theme",
        "Transptn Planning Date": "Date planification transport",
        "Underdel. Tolerance": "Tolerance sous-livraison",
        "Unloading Point": "Point de dechargement",
        "Unltd Overdelivery": "Surlivraison illimitee",
        "VAS Parent Item": "Poste parent VAS",
        "VAS Relevant": "Pertinent VAS",
        "VAT Registration Country": "Pays immatriculation TVA",
        "Validity Per. Start": "Debut periode validite",
        "Validity Period End": "Fin periode validite",
        "Valuation Category": "Categorie valorisation",
        "Valuation Type": "Type valorisation",
        "Volume": "Volume",
        "WBS Element": "Element OTP",
        "WBS Internal ID": "ID interne OTP",
        "Your Reference": "Votre reference"
    };

    var HEADER_ALIASES = {
        id: "ID",
        purchaseorder: "Purchase Order",
        purchaseordertype: "PO Type",
        companycode: "Company Code",
        purchasingorganization: "Purchasing Org",
        purchasinggroup: "Purchasing Group",
        supplier: "Vendor",
        vendor: "Vendor",
        documentcurrency: "Currency",
        currency: "Currency",
        purchaseorderdate: "Document Date",
        documentdate: "Document Date",
        paymentterms: "Payment Terms",
        incotermsclassification: "Incoterms",
        incoterms: "Incoterms",
        incotermslocation1: "Incoterms Location 1",
        incotermslocation2: "Incoterms Location 2",
        incotermstransferlocation: "Incoterms Transfer Location",
        taxcode: "TaxCode",
        material: "Material",
        purchaseorderitem: "Item Number",
        purchaseorderitemtext: "Short Text",
        itemnumber: "Item Number",
        itemno: "Item Number",
        shorttext: "Short Text",
        plant: "Plant",
        storagelocation: "Storage Location",
        orderquantity: "Quantity",
        quantity: "Quantity",
        purchaseorderquantityunit: "UoM",
        uom: "UoM",
        netpriceamount: "Net Price",
        netprice: "Net Price",
        netpricequantity: "Price Unit",
        priceunit: "Price Unit",
        orderpriceunit: "Order Price Unit",
        scheduleline: "Schedule Line",
        schedulelinedeliverydate: "Delivery Date",
        deliverydate: "Delivery Date",
        schedulelineorderquantity: "Schedule Quantity",
        schedulequantity: "Schedule Quantity",
        accountassignmentcategory: "Account Assignment",
        accountassignment: "Account Assignment",
        accountassignmentnumber: "Account Assignment Number",
        acctassgmtno: "Account Assignment Number",
        costcenter: "Cost Center",
        glaccount: "GL Account",
        textobjecttype: "Text Object Type",
        textid: "Text Object Type",
        language: "Language",
        languagekey: "Language",
        plainlongtext: "Long Text",
        longtext: "Long Text"
    };

    var TEMPLATE_FR_HEADER_ALIASES = Object.keys(TEMPLATE_FR_EXACT_TEXTS)
        .concat(Object.keys(TEMPLATE_FR_FIELD_LABELS))
        .reduce(function (oMap, sEnglishText) {
            var sFrenchText = TEMPLATE_FR_EXACT_TEXTS[sEnglishText] || TEMPLATE_FR_FIELD_LABELS[sEnglishText];

            if (sFrenchText) {
                oMap[_toTrimmedString(sFrenchText)] = sEnglishText;
            }

            return oMap;
        }, Object.create(null));

    function _validateExtension(sName) {
        var sExt = (sName || "").split(".").pop().toLowerCase();

        if (["csv", "xlsx", "xls"].indexOf(sExt) === -1) {
            throw new Error("Only .csv, .xlsx, or .xls files are accepted.");
        }

        return sExt;
    }

    function _validateFileSize(oFile) {
        if (oFile && oFile.size > MAX_UPLOAD_FILE_BYTES) {
            throw new Error("The selected file is too large. Maximum allowed size is 10 MB.");
        }
    }

    function _loadScriptWithFallback(aScripts, sGlobalName, sTimeoutMessage, sFailureMessage) {
        return new Promise(function (resolve, reject) {
            if (window[sGlobalName]) {
                resolve(window[sGlobalName]);
                return;
            }

            var bTimedOut = false;
            var iTimeoutId = setTimeout(function () {
                bTimedOut = true;
                reject(new Error(sTimeoutMessage));
            }, 8000);

            aScripts.reduce(function (oPrev, oScriptInfo) {
                return oPrev.catch(function () {
                    return new Promise(function (resolveScript, rejectScript) {
                        var oScript;

                        if (bTimedOut) {
                            rejectScript(new Error("Timed out"));
                            return;
                        }

                        oScript = document.createElement("script");
                        oScript.src = oScriptInfo.url;
                        oScript.async = true;
                        oScript.crossOrigin = "anonymous";
                        if (oScriptInfo.integrity) {
                            oScript.integrity = oScriptInfo.integrity;
                        }
                        oScript.onload = function () {
                            if (window[sGlobalName]) {
                                resolveScript(window[sGlobalName]);
                            } else {
                                rejectScript(new Error("Script did not initialize."));
                            }
                        };
                        oScript.onerror = function () {
                            rejectScript(new Error("Could not load " + oScriptInfo.url));
                        };
                        document.head.appendChild(oScript);
                    });
                });
            }, Promise.reject())
                .then(function (oLibrary) {
                    clearTimeout(iTimeoutId);
                    resolve(oLibrary);
                })
                .catch(function () {
                    clearTimeout(iTimeoutId);
                    reject(new Error(sFailureMessage));
                });
        });
    }

    function _readFileAsText(oFile) {
        return new Promise(function (resolve, reject) {
            var oReader = new FileReader();
            oReader.onload = function (oEvent) {
                resolve(oEvent.target.result);
            };
            oReader.onerror = function () {
                reject(new Error("Could not read the file."));
            };
            oReader.readAsText(oFile, "UTF-8");
        });
    }

    function _readFileAsArrayBuffer(oFile) {
        return new Promise(function (resolve, reject) {
            var oReader = new FileReader();
            oReader.onload = function (oEvent) {
                resolve(oEvent.target.result);
            };
            oReader.onerror = function () {
                reject(new Error("Could not read the file."));
            };
            oReader.readAsArrayBuffer(oFile);
        });
    }

    function _loadXlsxLibrary() {
        return _loadScriptWithFallback([{
            url: "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
            integrity: "sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT"
        }], "XLSX", "Timeout loading Excel support. Try again or use CSV.",
            "Excel preview is currently unavailable. Please try CSV if the issue continues.");
    }

    function _loadJsZipLibrary() {
        var sIntegrity = "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG";

        return _loadScriptWithFallback([{
            url: "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js",
            integrity: sIntegrity
        }, {
            url: "https://unpkg.com/jszip@3.10.1/dist/jszip.min.js",
            integrity: sIntegrity
        }, {
            url: "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
            integrity: sIntegrity
        }], "JSZip", "Timeout loading workbook packaging support.",
            "Workbook packaging support is currently unavailable.");
    }

    function _toTrimmedString(vValue) {
        return vValue === undefined || vValue === null ? "" : String(vValue).trim();
    }

    function _normalizeNumericValue(vValue) {
        var sValue = _toTrimmedString(vValue);

        if (!sValue) {
            return "";
        }

        sValue = sValue.replace(/\s/g, "");

        if (sValue.indexOf(",") > -1 && sValue.indexOf(".") > -1) {
            sValue = sValue.replace(/,/g, "");
        } else if (sValue.indexOf(",") > -1) {
            sValue = sValue.replace(",", ".");
        }

        if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(sValue)) {
            return String(Number(sValue));
        }

        return sValue;
    }

    /**
     * Normalizes values before comparing current rows with original rows. Dates,
     * numbers, blank values, and SAP field aliases need stable comparison rules
     * so change flags do not fire from formatting differences alone.
     */
    function normalizeValue(vValue, sFieldName) {
        if (!sFieldName || NUMERIC_CHANGE_FIELDS[sFieldName]) {
            return _normalizeNumericValue(vValue);
        }

        return _toTrimmedString(vValue);
    }

    function hasChanged(vOriginalValue, vCurrentValue, sFieldName) {
        return normalizeValue(vOriginalValue, sFieldName) !== normalizeValue(vCurrentValue, sFieldName);
    }

    function _canonicalizePayloadRow(oRow, oAliases) {
        var oCanonicalRow = Object.assign({}, oRow || {});

        Object.keys(oAliases || {}).forEach(function (sAliasKey) {
            var sCanonicalKey = oAliases[sAliasKey];

            if (Object.prototype.hasOwnProperty.call(oCanonicalRow, sAliasKey) &&
                !Object.prototype.hasOwnProperty.call(oCanonicalRow, sCanonicalKey)) {
                oCanonicalRow[sCanonicalKey] = oCanonicalRow[sAliasKey];
            }
        });

        Object.keys(oAliases || {}).forEach(function (sAliasKey) {
            delete oCanonicalRow[sAliasKey];
        });

        return oCanonicalRow;
    }

    function canonicalizeItemRow(oRow) {
        return _canonicalizePayloadRow(oRow, ITEM_CANONICAL_FIELD_ALIASES);
    }

    function _serializeChangeFlag(bValue, bUseAbapBooleans) {
        if (bUseAbapBooleans) {
            return bValue ? "X" : "";
        }

        return !!bValue;
    }

    /**
     * Adds x_* boolean flags for fields whose normalized current value differs
     * from the original value captured during parsing or bulk-edit loading.
     */
    function addChangeFlags(oRow, oOriginalRow, oFieldMap, mOptions) {
        var bUseAbapBooleans = !!(mOptions && mOptions.abapBooleans);
        var oAliases = (mOptions && mOptions.aliases) || {};
        var oCurrent = _canonicalizePayloadRow(oRow, oAliases);
        var oOriginal = _canonicalizePayloadRow(oOriginalRow || {}, oAliases);

        Object.keys(oFieldMap || {}).forEach(function (sFieldName) {
            oCurrent[oFieldMap[sFieldName]] = _serializeChangeFlag(
                hasChanged(oOriginal[sFieldName], oCurrent[sFieldName], sFieldName),
                bUseAbapBooleans
            );
        });

        return oCurrent;
    }

    function addDirtyFlags(oCurrentRow, oOriginalRow, oFieldToFlagMap, mOptions) {
        return addChangeFlags(oCurrentRow, oOriginalRow, oFieldToFlagMap, mOptions);
    }

    function addHeaderChangeFlags(oRow, oOriginalRow, mOptions) {
        return addChangeFlags(oRow, oOriginalRow, HEADER_CHANGE_FLAG_MAP, Object.assign({
            aliases: ITEM_CANONICAL_FIELD_ALIASES
        }, mOptions || {}));
    }

    function addItemChangeFlags(oRow, oOriginalRow, mOptions) {
        return addChangeFlags(oRow, oOriginalRow, ITEM_CHANGE_FLAG_MAP, Object.assign({
            aliases: ITEM_CANONICAL_FIELD_ALIASES
        }, mOptions || {}));
    }

    function _normalizeLanguageCode(vValue) {
        var sValue = _toTrimmedString(vValue);
        var sAliasKey = sValue.toLowerCase();

        return LANGUAGE_CODE_ALIASES[sAliasKey] || sValue.toUpperCase();
    }

    function _normalizeTextObjectType(vValue, sDefaultValue, oAliases) {
        var sValue = _toTrimmedString(vValue);
        var sAliasKey = sValue.toLowerCase();

        if (!sValue) {
            return sDefaultValue;
        }

        return oAliases[sAliasKey] || sValue.toUpperCase();
    }

    function _firstTrimmedRowValue(oRow, aKeys) {
        var i;
        var sValue;

        for (i = 0; i < aKeys.length; i++) {
            sValue = _toTrimmedString(oRow[aKeys[i]]);

            if (sValue) {
                return sValue;
            }
        }

        return "";
    }

    function _normalizeIncotermsClassification(oRow) {
        return _firstTrimmedRowValue(oRow, [
            "IncotermsClassification",
            "Incoterms",
            "incoterms_classification",
            "incoterms"
        ]).toUpperCase();
    }

    function _normalizeTaxCode(vValue) {
        var sValue = _toTrimmedString(vValue).toUpperCase();

        if (/^\d$/.test(sValue)) {
            return "0" + sValue;
        }

        return sValue;
    }

    function _isUpdateRow(oRow) {
        return _deriveFlowType(oRow) === "UPDATE";
    }

    function _compactUpdatePayload(oPayload, oRow, aAlwaysKeep) {
        var oKeep = (aAlwaysKeep || []).reduce(function (oMap, sKey) {
            oMap[sKey] = true;
            return oMap;
        }, {});

        if (!_isUpdateRow(oRow)) {
            return oPayload;
        }

        Object.keys(oPayload || {}).forEach(function (sKey) {
            if (oKeep[sKey]) {
                return;
            }

            if (_toTrimmedString(oPayload[sKey]) === "") {
                delete oPayload[sKey];
            }
        });

        return oPayload;
    }

    function _payloadFieldsToKeep(aBaseFields, oFieldMap) {
        return (aBaseFields || []).concat(Object.keys(oFieldMap || {}));
    }

    function _canonicalizeHeaderKey(sHeader) {
        return _toTrimmedString(sHeader)
            .replace(/[^A-Za-z0-9]/g, "")
            .toLowerCase();
    }

    function _normalizeHeaderName(sHeader) {
        var sTrimmed = _toTrimmedString(sHeader);
        var sTranslated = TEMPLATE_FR_HEADER_ALIASES[sTrimmed] || sTrimmed;
        var sCanonical = _canonicalizeHeaderKey(sTranslated);

        return HEADER_ALIASES[sCanonical] || sTranslated;
    }

    function _formatDate(vValue) {
        var oDate;

        if (!vValue) {
            return "";
        }

        oDate = new Date(vValue);

        if (isNaN(oDate.getTime())) {
            return _toTrimmedString(vValue);
        }

        return oDate.getFullYear() + "-" +
            String(oDate.getMonth() + 1).padStart(2, "0") + "-" +
            String(oDate.getDate()).padStart(2, "0");
    }

    function _parseCsvLine(sLine) {
        var aFields = [];
        var sCurrent = "";
        var bInQuotes = false;
        var i;
        var sChar;

        for (i = 0; i < sLine.length; i++) {
            sChar = sLine[i];

            if (sChar === '"') {
                if (bInQuotes && sLine[i + 1] === '"') {
                    sCurrent += '"';
                    i++;
                } else {
                    bInQuotes = !bInQuotes;
                }
            } else if (sChar === "," && !bInQuotes) {
                aFields.push(sCurrent);
                sCurrent = "";
            } else {
                sCurrent += sChar;
            }
        }

        aFields.push(sCurrent);
        return aFields;
    }

    function _parseCsv(sText) {
        // CSV is treated as a generic header-only upload. It still receives
        // source metadata so failed rows can be traced back to line numbers.
        var aLines = sText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
        var aHeaders;
        var aRows;

        while (aLines.length && !aLines[aLines.length - 1].trim()) {
            aLines.pop();
        }

        if (aLines.length < 2) {
            throw new Error(EMPTY_UPLOAD_FILE_MESSAGE);
        }

        aHeaders = _parseCsvLine(aLines[0]).map(function (sHeader) {
            return _toTrimmedString(sHeader);
        });

        aRows = aLines.slice(1).reduce(function (aRows, sLine, iIndex) {
            var aValues;
            var oRow = {};
            var bEmpty = true;

            if (!sLine.trim()) {
                return aRows;
            }

            aValues = _parseCsvLine(sLine);

            aHeaders.forEach(function (sHeader, iColumn) {
                var sValue = _toTrimmedString(aValues[iColumn]);

                if (!sHeader) {
                    return;
                }

                oRow[sHeader] = sValue;

                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sourceSheet: "CSV",
                    sourceLine: iIndex + 2,
                    sourceItem: oRow["Item Number"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);

        if (!aRows.length) {
            throw new Error(EMPTY_UPLOAD_FILE_MESSAGE);
        }

        return aRows;
    }

    function _sheetMatrixToObjects(aMatrix, sSheetName) {
        var aHeaders = (aMatrix[0] || []).map(function (sHeader) {
            return _toTrimmedString(sHeader);
        });

        return aMatrix.slice(1).reduce(function (aRows, aLine, iIndex) {
            var oRow = {};
            var bEmpty = true;

            aHeaders.forEach(function (sHeader, iColumn) {
                var sValue;

                if (!sHeader) {
                    return;
                }

                sValue = _toTrimmedString(aLine[iColumn]);
                oRow[sHeader] = sValue;

                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__source = {
                    sourceSheet: sSheetName || "Sheet1",
                    sourceLine: iIndex + 2,
                    sourceItem: oRow["Item Number"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);
    }

    function _sheetToDisplayMatrix(XLSX, oSheet) {
        var oRange;
        var aMatrix = [];
        var iRow;
        var iColumn;

        if (!oSheet || !oSheet["!ref"]) {
            return aMatrix;
        }

        oRange = XLSX.utils.decode_range(oSheet["!ref"]);

        for (iRow = oRange.s.r; iRow <= oRange.e.r; iRow++) {
            aMatrix[iRow] = [];

            for (iColumn = oRange.s.c; iColumn <= oRange.e.c; iColumn++) {
                var oCell = oSheet[XLSX.utils.encode_cell({
                    r: iRow,
                    c: iColumn
                })];

                if (!oCell) {
                    aMatrix[iRow][iColumn] = "";
                    continue;
                }

                aMatrix[iRow][iColumn] = oCell.w !== undefined ? oCell.w :
                    (XLSX.utils.format_cell ? XLSX.utils.format_cell(oCell) : oCell.v);
            }
        }

        return aMatrix;
    }

    function _readTemplateSheetRows(XLSX, oSheet, sSheetName) {
        // The template keeps API headers on row 4 and user labels on row 5, with
        // data starting at row 8. Prefer API headers and fall back to labels.
        var aRaw = _sheetToDisplayMatrix(XLSX, oSheet);
        var aApiHeaders = aRaw[3] || [];
        var aLabelHeaders = aRaw[4] || [];
        var iMaxColumns = Math.max(aApiHeaders.length, aLabelHeaders.length);
        var aHeaders = Array.from({ length: iMaxColumns }, function (_, iColumn) {
            var sApiHeader = _normalizeHeaderName(aApiHeaders[iColumn]);
            var sLabelHeader = _normalizeHeaderName(aLabelHeaders[iColumn]);

            return sApiHeader || sLabelHeader || "";
        });

        if (aHeaders.indexOf("Purchase Order") === -1) {
            throw new Error("Template sheet '" + sSheetName + "' must include the 'Purchase Order' column.");
        }

        return aRaw.slice(7).reduce(function (aRows, aLine, iIndex) {
            var oRow = {};
            var oCustomFieldValues = Object.create(null);
            var bEmpty = true;

            aHeaders.forEach(function (sHeader, iColumn) {
                var sApiHeader = _toTrimmedString(aApiHeaders[iColumn]);
                var sLabelHeader = _toTrimmedString(aLabelHeaders[iColumn]);
                var sValue;

                if (!sHeader) {
                    return;
                }

                sValue = _toTrimmedString(aLine[iColumn]);
                oRow[sHeader] = sValue;

                if (sApiHeader) {
                    oCustomFieldValues[sApiHeader] = sValue;
                }
                if (sLabelHeader) {
                    oCustomFieldValues[sLabelHeader] = sValue;
                }

                if (sValue) {
                    bEmpty = false;
                }
            });

            if (!bEmpty) {
                oRow.__customFieldValues = oCustomFieldValues;
                oRow.__source = {
                    sourceSheet: sSheetName,
                    sourceLine: iIndex + 8,
                    sourceItem: oRow["Item Number"] || oRow["Purchase Order Item"] || ""
                };
                aRows.push(oRow);
            }

            return aRows;
        }, []);
    }

    function _parseExcel(oFile) {
        // Excel files are either recognized templates or generic single-sheet
        // uploads. Template mode preserves all configured sheets separately.
        return _loadXlsxLibrary().then(function (XLSX) {
            return _readFileAsArrayBuffer(oFile).then(function (oBuffer) {
                var oWorkbook = XLSX.read(new Uint8Array(oBuffer), {
                    type: "array",
                    cellDates: true
                });
                var bIsTemplate = oWorkbook.SheetNames.some(function (sName) {
                    return !!_canonicalTemplateSheetName(sName);
                });

                if (!bIsTemplate) {
                    var sFirstSheet = oWorkbook.SheetNames[0];
                    var aGenericMatrix = _sheetToDisplayMatrix(XLSX, oWorkbook.Sheets[sFirstSheet]);
                    var aRows;

                    if (!aGenericMatrix || aGenericMatrix.length < 2) {
                        throw new Error(EMPTY_UPLOAD_FILE_MESSAGE);
                    }

                    aRows = _sheetMatrixToObjects(aGenericMatrix, sFirstSheet);

                    if (!aRows.length) {
                        throw new Error(EMPTY_UPLOAD_FILE_MESSAGE);
                    }

                    return {
                        mode: "generic",
                        sheetName: sFirstSheet,
                        rows: aRows
                    };
                }

                var oTemplateSheets = Object.keys(SHEET_CONFIG).reduce(function (oResult, sSheetName) {
                    var sWorkbookSheetName = _findWorkbookSheetName(oWorkbook, sSheetName);

                    oResult[SHEET_CONFIG[sSheetName].key] = sWorkbookSheetName && oWorkbook.Sheets[sWorkbookSheetName] ?
                        _readTemplateSheetRows(XLSX, oWorkbook.Sheets[sWorkbookSheetName], sWorkbookSheetName) : [];
                    return oResult;
                }, {});
                var iTemplateRowCount = Object.keys(oTemplateSheets).reduce(function (iTotal, sKey) {
                    return iTotal + (oTemplateSheets[sKey] || []).length;
                }, 0);

                if (!iTemplateRowCount) {
                    throw new Error(EMPTY_UPLOAD_FILE_MESSAGE);
                }

                return {
                    mode: "template",
                    sheets: oTemplateSheets
                };
            });
        });
    }

    function _friendlyFieldName(sField) {
        return FRIENDLY_FIELD_LABELS[sField] || sField || "Not provided";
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

    function _isFrenchUiLanguage() {
        return String(LanguageHeaders.getCurrentLanguage && LanguageHeaders.getCurrentLanguage() || "en").toLowerCase().indexOf("fr") === 0;
    }

    function _formatText(sText) {
        var aArgs = Array.prototype.slice.call(arguments, 1);

        return String(sText || "").replace(/\{(\d+)\}/g, function (sMatch, sIndex) {
            return aArgs[Number(sIndex)] !== undefined ? aArgs[Number(sIndex)] : sMatch;
        });
    }

    function _uiText(sKey) {
        var oEnglish = {
            customFieldsSummary: " Custom fields: {0} blocking issues, {1} warnings.",
            validationSummary: "{0} CREATE groups by ID, {1} UPDATE groups by Purchase Order, {2} blocking issues, {3} warnings.",
            ready: "Ready",
            errorPrefix: "Error: ",
            warningPrefix: "Warning: ",
            missing: "(missing)",
            supported: "Supported",
            customFieldTargetUpdate: "UPDATE - PO {0}",
            customFieldTargetCreate: "CREATE - ID {0}",
            customFieldsLoadWarning: "Could not load SAP custom fields. Standard template/upload is still available.",
            customFieldColumnsWarning: "Could not add SAP custom field columns. Standard template downloaded."
        };
        var oFrench = {
            customFieldsSummary: " Champs personnalis\u00e9s : {0} probl\u00e8mes bloquants, {1} avertissements.",
            validationSummary: "{0} groupes CREATE par ID, {1} groupes UPDATE par commande d'achat, {2} probl\u00e8mes bloquants, {3} avertissements.",
            ready: "Pr\u00eat",
            errorPrefix: "Erreur : ",
            warningPrefix: "Avertissement : ",
            missing: "(manquant)",
            supported: "Pris en charge",
            customFieldTargetUpdate: "UPDATE - commande {0}",
            customFieldTargetCreate: "CREATE - ID {0}",
            customFieldsLoadWarning: "Impossible de charger les champs personnalis\u00e9s SAP. Le mod\u00e8le standard et le chargement restent disponibles.",
            customFieldColumnsWarning: "Impossible d'ajouter les colonnes de champs personnalis\u00e9s SAP. Mod\u00e8le standard t\u00e9l\u00e9charg\u00e9."
        };

        return (_isFrenchUiLanguage() ? oFrench : oEnglish)[sKey] || oEnglish[sKey] || sKey;
    }

    function _getConfiguredServiceBaseUrl() {
        return _toTrimmedString(SERVICE_CONFIG.baseUrl) || DEFAULT_SERVICE_BASE_URL;
    }

    function _buildBasicAuthToken(sUser, sPassword) {
        return window.btoa(unescape(encodeURIComponent(sUser + ":" + sPassword)));
    }

    function _extractBackendMessage(oParsedBody, sRawText) {
        var oFirstFailedResult;
        var sParsedSapMessage;
        var sCandidateMessage;

        if (oParsedBody && typeof oParsedBody === "object") {
            if (Array.isArray(oParsedBody.results) && oParsedBody.results.length) {
                oFirstFailedResult = oParsedBody.results.find(function (oResult) {
                    return oResult && oResult.success === false;
                }) || oParsedBody.results[0];

                return _getReadableHistoryMessage(oFirstFailedResult);
            }

            sParsedSapMessage = _extractSapMessageFromParsedBody(oParsedBody);

            if (sParsedSapMessage) {
                return sParsedSapMessage;
            }

            sCandidateMessage = _toTrimmedString(
                oParsedBody.error ||
                oParsedBody.message ||
                oParsedBody.userMessage ||
                oParsedBody.user_message
            );

            if (sCandidateMessage) {
                return sCandidateMessage;
            }
        }

        sParsedSapMessage = _extractSapMessageFromParsedBody(_parseJsonObjectFromText(sRawText));

        if (sParsedSapMessage) {
            return sParsedSapMessage;
        }

        return _cleanHistoryMessage(sRawText);
    }

    function withQueryParam(sUrl, sKey, sValue) {
        var sSeparator = sUrl.indexOf("?") > -1 ? "&" : "?";

        return sUrl + sSeparator + encodeURIComponent(sKey) + "=" + encodeURIComponent(sValue);
    }

    function buildServiceUrl() {
        return _getConfiguredServiceBaseUrl();
    }

    function buildResourceUrl(sResource) {
        return withQueryParam(_getConfiguredServiceBaseUrl(), "resource", sResource);
    }

    function buildRequestHeaders(oOptions) {
        // X-Filename lets backend logs and history rows refer back to the file
        // displayed in UploadPage.
        var oHeaders = LanguageHeaders.mergeWithCurrentLanguageHeaders({
            "Content-Type": "application/json",
            Accept: "application/json"
        });
        var sFileName = oOptions && _toTrimmedString(oOptions.fileName);
        var sUser = _toTrimmedString(SERVICE_CONFIG.basicAuthUser);
        var sPassword = _toTrimmedString(SERVICE_CONFIG.basicAuthPassword);

        if (sFileName) {
            oHeaders["X-Filename"] = sFileName;
        }

        // Browser cookies can support same-origin app sessions, but they do not magically provide
        // the ABAP communication-user credentials required by a protected HTTP endpoint.
        // The preferred production setup is an approuter/destination/backend proxy that handles
        // backend authentication server-side instead of exposing credentials in frontend code.
        if (SERVICE_CONFIG.useBasicAuthDevOnly && sUser && sPassword) {
            // Development-only fallback. Direct browser Basic Auth is unsafe for production because
            // the credentials end up in frontend-delivered code and browser requests.
            oHeaders.Authorization = "Basic " + _buildBasicAuthToken(sUser, sPassword);
        }

        return oHeaders;
    }

    function handleHttpError(oResponse, oParsedBody, sRawText) {
        var sBackendMessage = _extractBackendMessage(oParsedBody, sRawText);
        var sMessage;
        var oError;

        if (oResponse.status === 401 || oResponse.status === 403) {
            sMessage = "The upload service request was rejected by the backend (" + oResponse.status +
                "). This is likely a frontend authentication or proxy configuration issue, not a file-content validation issue. " +
                "Use an approuter, destination, or backend proxy for this service.";
        } else if (oResponse.status === 422) {
            sMessage = sBackendMessage || "Validation failed for one or more uploaded rows.";
        } else if (oResponse.status >= 500) {
            sMessage = sBackendMessage || "The backend service returned an internal error while processing the request.";
        } else {
            sMessage = sBackendMessage || ("HTTP " + oResponse.status + " returned from the upload service.");
        }

        oError = new Error(sMessage);
        oError.status = oResponse.status;
        oError.parsedBody = oParsedBody || {};
        oError.rawText = sRawText || "";
        oError.details = (oParsedBody && oParsedBody.details) || [];
        oError.backendMessage = sBackendMessage;
        return oError;
    }

    function _isUnsafeHttpMethod(sMethod) {
        return ["GET", "HEAD", "OPTIONS"].indexOf(String(sMethod || "GET").toUpperCase()) === -1;
    }

    function _csrfFetchOptions(sMethod, oHeaders) {
        var oTokenHeaders = Object.assign({}, oHeaders || {}, {
            "X-CSRF-Token": "Fetch"
        });

        delete oTokenHeaders["Content-Type"];

        return {
            method: sMethod,
            headers: oTokenHeaders,
            credentials: "include"
        };
    }

    function _readCsrfToken(oResponse) {
        return oResponse && (oResponse.headers.get("X-CSRF-Token") || oResponse.headers.get("x-csrf-token"));
    }

    function _fetchCsrfTokenWithGet(sUrl, oHeaders) {
        return fetch(sUrl, _csrfFetchOptions("GET", oHeaders)).then(function (oGetResponse) {
            var sToken = _readCsrfToken(oGetResponse);

            if (!sToken) {
                throw new Error("Could not fetch a CSRF token for the upload service.");
            }

            return sToken;
        });
    }

    function _fetchCsrfToken(sUrl, oHeaders) {
        return _fetchCsrfTokenWithGet(sUrl, oHeaders);
    }

    function _isCsrfTokenFailure(oResponse, sRawText) {
        var sRequiredToken = oResponse && _readCsrfToken(oResponse);
        var sText = String(sRawText || "").toLowerCase();

        return oResponse && oResponse.status === 403 && (
            String(sRequiredToken || "").toLowerCase() === "required" ||
            sText.indexOf("csrf") > -1
        );
    }

    function performJsonRequest(sUrl, oOptions) {
        var oRequestOptions = oOptions || {};
        var oFetchOptions = {
            method: oRequestOptions.method || "GET",
            headers: buildRequestHeaders({
                fileName: oRequestOptions.fileName
            }),
            // Keep browser cookies/session credentials on the request to match the previous frontend
            // behavior, while still treating them as insufficient for protected backend auth on their own.
            credentials: "include"
        };

        if (Object.prototype.hasOwnProperty.call(oRequestOptions, "body")) {
            oFetchOptions.body = JSON.stringify(oRequestOptions.body);
        }

        function fnFetchAndRead(bAllowCsrfRetry) {
            return fetch(sUrl, oFetchOptions).then(function (oResponse) {
                return oResponse.text().then(function (sRawText) {
                    var oParsedBody = _safeParseJson(sRawText);

                    if (!oResponse.ok) {
                        if (bAllowCsrfRetry && _isUnsafeHttpMethod(oFetchOptions.method) && _isCsrfTokenFailure(oResponse, sRawText)) {
                            return _fetchCsrfToken(sUrl, oFetchOptions.headers).then(function (sToken) {
                                oFetchOptions.headers["X-CSRF-Token"] = sToken;
                                return fnFetchAndRead(false);
                            });
                        }

                        throw handleHttpError(oResponse, oParsedBody, sRawText);
                    }

                    return {
                        response: oResponse,
                        data: oParsedBody,
                        rawText: sRawText
                    };
                });
            });
        }

        return fnFetchAndRead(true);
    }

    function _firstDefined() {
        var iIndex;

        for (iIndex = 0; iIndex < arguments.length; iIndex++) {
            if (arguments[iIndex] !== undefined && arguments[iIndex] !== null) {
                return arguments[iIndex];
            }
        }

        return undefined;
    }

    function inferTemplateSheet(sEntity) {
        if (sEntity === "HEADER") {
            return "PurchaseOrder";
        }

        if (sEntity === "ITEM") {
            return "PurchaseOrderItem";
        }

        return sEntity;
    }

    function _normalizeCustomFieldValueType(sValueType) {
        var sNormalized = _toTrimmedString(sValueType).toUpperCase();

        return ["STRING", "NUMBER", "BOOLEAN", "DATE"].indexOf(sNormalized) > -1 ? sNormalized : "STRING";
    }

    function _normalizeAvailableCustomField(oField) {
        var sODataName = _firstDefined(oField.odataName, oField.odata_name);
        var sEntity = _toTrimmedString(oField.entity).toUpperCase();
        var sTemplateSheet = _firstDefined(oField.templateSheet, oField.template_sheet, inferTemplateSheet(sEntity));

        return {
            entity: sEntity,
            odataName: _toTrimmedString(sODataName),
            label: _toTrimmedString(_firstDefined(oField.label, sODataName)),
            edmType: _toTrimmedString(_firstDefined(oField.edmType, oField.edm_type)),
            valueType: _normalizeCustomFieldValueType(_firstDefined(oField.valueType, oField.value_type, "STRING")),
            templateSheet: _toTrimmedString(sTemplateSheet),
            nullable: oField.nullable === true || oField.nullable === "X",
            maxLength: _toTrimmedString(_firstDefined(oField.maxLength, oField.max_length, ""))
        };
    }

    /**
     * @returns {Promise<AvailableCustomField[]>}
     */
    /**
     * Reads custom-field metadata from the upload endpoint. The upload page uses
     * this to let users add extension fields without hard-coded field lists.
     */
    function fetchAvailableCustomFields() {
        return fetch(buildResourceUrl("custom-fields"), {
            method: "GET",
            headers: Object.assign(buildRequestHeaders(), {
                Accept: "application/json",
                "X-PO-Action": "custom-fields"
            }),
            credentials: "include"
        }).then(function (oResponse) {
            if (!oResponse.ok) {
                throw new Error("Could not load custom fields");
            }

            return oResponse.json();
        }).then(function (aFields) {
            var aCustomFields = (Array.isArray(aFields) ? aFields : []).map(function (oField) {
                return _normalizeAvailableCustomField(oField);
            }).filter(function (oField) {
                return oField.odataName && (oField.entity === "HEADER" || oField.entity === "ITEM") && oField.templateSheet;
            });

            console.log("Available SAP custom fields", aCustomFields);
            return aCustomFields;
        });
    }

    function setServiceConfig(oOverrides) {
        Object.keys(oOverrides || {}).forEach(function (sKey) {
            if (Object.prototype.hasOwnProperty.call(SERVICE_CONFIG, sKey)) {
                SERVICE_CONFIG[sKey] = oOverrides[sKey];
            }
        });
    }

    function _buildFixHint(oResult) {
        return (
            oResult.fixHint ||
            oResult.fix_hint ||
            "Correct the highlighted value in the Excel template and upload again."
        );
    }

    function _normalizeBackendResult(oResult) {
        var oInclude = oResult.include || {};
        var sSourceSheet = oResult.sourceSheet || oResult.source_sheet || oInclude.sourceSheet || oInclude.source_sheet || "";
        var sSourceLine = oResult.sourceLine || oResult.source_line || oInclude.sourceLine || oInclude.source_line || "";
        var sSourceItem = oResult.sourceItem || oResult.source_item || oInclude.sourceItem || oInclude.source_item || "";
        var sReadableMessage = oResult.success ?
            (oResult.userMessage || oResult.user_message || oResult.message || "") :
            _getReadableHistoryMessage(oResult);

        return {
            id: oResult.id || "",
            success: !!oResult.success,
            action: oResult.action || "PROCESS",
            poInput: oResult.purchaseOrderInput || "",
            poCreated: oResult.purchaseOrderCreated || "",
            userMessage: sReadableMessage,
            message: sReadableMessage,
            technicalMessage: oResult.message || "",
            fixHint: _buildFixHint(oResult),
            httpStatus: oResult.httpStatus || "",
            sourceEntity: oResult.sourceEntity || oResult.source_entity || "",
            sourceField: oResult.sourceField || oResult.source_field || "",
            sourceSheet: sSourceSheet,
            sourceLine: sSourceLine,
            sourceItem: sSourceItem,
            changes: oResult.changes || oResult.Changes || "",
            changeDetails: oResult.changeDetails || oResult.changedetails || oResult.change_details || oResult.ChangeDetails || "",
            changedFields: oResult.changedFields || oResult.changedfields || oResult.changed_fields || oResult.ChangedFields || "",
            changeEntries: oResult.changeEntries || oResult.changeentries || oResult.change_entries || oResult.ChangeEntries || ""
        };
    }

    function _containsHistoryPersistenceWarning(vValue) {
        var sText;

        try {
            sText = typeof vValue === "string" ? vValue : JSON.stringify(vValue || {});
        } catch (oError) {
            sText = String(vValue || "");
        }

        return /History persistence warning|CX_SY_OPEN_SQL_DB/i.test(sText);
    }

    function _parseJsonObjectFromText(sText) {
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
    }

    function _extractSapMessageFromParsedBody(oParsed) {
        var oError = oParsed && oParsed.error;

        if (!oError) {
            return "";
        }

        if (typeof oError === "string") {
            return _cleanHistoryMessage(oError);
        }

        return _cleanHistoryMessage(
            oError.message ||
            (oError.details && oError.details[0] && oError.details[0].message) ||
            oParsed.message ||
            ""
        );
    }

    function _cleanHistoryMessage(sMessage) {
        return String(sMessage || "")
            .replace(/\s*\[SAP code:[^\]]+\]/gi, "")
            .replace(/\s*\[Target:[^\]]+\]/gi, "")
            .replace(/\s*History persistence warning:.*$/i, "")
            .trim();
    }

    function _getReadableHistoryMessage(oRow) {
        var sDirect = oRow.userMessage || oRow.user_message || "";
        var sRaw = oRow.message || oRow.technicalMessage || "";
        var oParsed = _parseJsonObjectFromText(sRaw);
        var sParsedMessage = _extractSapMessageFromParsedBody(oParsed);

        if (sDirect && sParsedMessage && (
            /faulty account assignments|\[SAP code:|\[Target:|History persistence warning:/i.test(sDirect) ||
            /SAP a détecté une erreur sur le champ|SAP detected an error on field|SAP a retourné une erreur|SAP returned an error/i.test(sDirect)
        )) {
            return sParsedMessage;
        }

        return _cleanHistoryMessage(sDirect || sParsedMessage || sRaw || "Upload failed.");
    }

    function _extractIdFromPoRef(sPoRef) {
        var oMatch = /Create ID\s+([^\s/]+)/i.exec(sPoRef || "");

        return oMatch ? oMatch[1] : "";
    }

    function _extractItemFromPoRef(sPoRef) {
        var oMatch = /Item\s+([^\s/]+)/i.exec(sPoRef || "");

        return oMatch ? oMatch[1] : "";
    }

    function _buildValidationFailureResult(oData, iStatus) {
        var aDetails = oData.details || [];

        return {
            totalProcessed: aDetails.length,
            totalSuccess: 0,
            totalErrors: aDetails.length,
            results: aDetails.map(function (oDetail) {
                return _normalizeBackendResult({
                    id: _extractIdFromPoRef(oDetail.poRef),
                    purchaseOrderInput: "",
                    purchaseOrderCreated: "",
                    action: /^update/i.test(oDetail.poRef || "") ? "UPDATE" : "CREATE",
                    success: false,
                    userMessage: oDetail.message || oData.error || "Validation failed.",
                    message: (oData.error || "Validation failed") + (oDetail.poRef ? " - " + oDetail.poRef : ""),
                    fixHint: oDetail.field ? "Check the '" + _friendlyFieldName(oDetail.field) + "' data for this group before reuploading." : "",
                    httpStatus: iStatus || 422,
                    sourceEntity: "validation",
                    sourceField: oDetail.field || "",
                    include: {
                        sourceSheet: "",
                        sourceLine: "",
                        sourceItem: _extractItemFromPoRef(oDetail.poRef)
                    }
                });
            })
        };
    }

    function _normalizeTemplateRow(oRow, oSheetConfig) {
        // Normalize each workbook row while preserving source sheet/line/item
        // diagnostics for validation messages and failed-row export.
        return Object.keys(oRow).reduce(function (oNormalized, sKey) {
            if (sKey === "__source") {
                return oNormalized;
            }
            if (sKey === "__customFieldValues") {
                oNormalized.__customFieldValues = oRow.__customFieldValues || Object.create(null);
                return oNormalized;
            }

            oNormalized[sKey] = sKey.indexOf("Date") > -1 ? _formatDate(oRow[sKey]) : _toTrimmedString(oRow[sKey]);
            return oNormalized;
        }, {
            __sheetKey: oSheetConfig.key,
            __sheetLabel: oSheetConfig.label,
            __sheetType: oSheetConfig.type,
            __requiresItem: !!oSheetConfig.requiresItem,
            __source: {
                sourceSheet: oRow.__source.sourceSheet,
                sourceLine: oRow.__source.sourceLine,
                sourceItem: oRow.__source.sourceItem
            },
            __customFieldValues: oRow.__customFieldValues || Object.create(null)
        });
    }

    function _deriveFlowType(oRow) {
        if (_toTrimmedString(oRow["Purchase Order"])) {
            return "UPDATE";
        }

        if (_toTrimmedString(oRow.ID)) {
            return "CREATE";
        }

        return "INVALID";
    }

    function _deriveGroupKey(oRow) {
        return _deriveFlowType(oRow) === "UPDATE" ? _toTrimmedString(oRow["Purchase Order"]) : _toTrimmedString(oRow.ID);
    }

    function _isPayloadEligibleRow(oRow) {
        return _deriveFlowType(oRow) !== "INVALID";
    }

    function _normalizeIdForPayload(oRow) {
        return _deriveFlowType(oRow) === "UPDATE" ? "" : _toTrimmedString(oRow.ID);
    }

    function _toSnakeCaseKey(sKey) {
        return _toTrimmedString(sKey)
            .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
            .replace(/[^A-Za-z0-9]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .toLowerCase();
    }

    function _customFieldLookup(aAvailableCustomFields) {
        return (aAvailableCustomFields || []).reduce(function (oLookup, oField) {
            if (oField && oField.odataName) {
                oLookup[oField.odataName] = true;
            }
            return oLookup;
        }, Object.create(null));
    }

    function _sheetKeyForTemplateSheet(sTemplateSheet) {
        var sResolvedSheetName = _canonicalTemplateSheetName(sTemplateSheet);

        return sResolvedSheetName && SHEET_CONFIG[sResolvedSheetName] ? SHEET_CONFIG[sResolvedSheetName].key : "";
    }

    function _normalizeBooleanCustomValue(vValue) {
        var sValue = _toTrimmedString(vValue).toLowerCase();

        if (!sValue) {
            return "";
        }

        if (["true", "x", "yes", "y", "1"].indexOf(sValue) > -1) {
            return "true";
        }

        if (["false", "no", "n", "0"].indexOf(sValue) > -1) {
            return "false";
        }

        return _toTrimmedString(vValue);
    }

    function _normalizeNumberCustomValue(vValue) {
        var sValue = _toTrimmedString(vValue);

        if (!sValue) {
            return "";
        }

        if (sValue.indexOf(",") > -1 && sValue.indexOf(".") > -1) {
            sValue = sValue.replace(/,/g, "");
        } else if (sValue.indexOf(",") > -1) {
            sValue = sValue.replace(",", ".");
        }

        return sValue.replace(/\s/g, "");
    }

    function _normalizeDateCustomValue(vValue) {
        return _formatDate(vValue);
    }

    function _normalizeCustomFieldValue(vValue, sValueType) {
        if (sValueType === "NUMBER") {
            return _normalizeNumberCustomValue(vValue);
        }

        if (sValueType === "BOOLEAN") {
            return _normalizeBooleanCustomValue(vValue);
        }

        if (sValueType === "DATE") {
            return _normalizeDateCustomValue(vValue);
        }

        return _toTrimmedString(vValue);
    }

    function _customFieldTargetText(oField) {
        if (_toTrimmedString(oField.purchaseOrder)) {
            return _formatText(_uiText("customFieldTargetUpdate"), _toTrimmedString(oField.purchaseOrder));
        }

        return _formatText(_uiText("customFieldTargetCreate"), _toTrimmedString(oField.id));
    }

    function _customFieldDuplicateKey(oField) {
        return [
            oField.entity || "",
            oField.id || "",
            oField.purchaseOrder || "",
            oField.purchaseOrderItem || "",
            oField.odataName || ""
        ].join("::");
    }

    function _customFieldValueFromRow(oRow, oMetadata) {
        var oCustomValues = oRow.__customFieldValues || {};
        var aKeys = [
            oMetadata.odataName,
            oMetadata.label
        ].filter(Boolean);
        var iIndex;
        var sKey;

        for (iIndex = 0; iIndex < aKeys.length; iIndex++) {
            sKey = aKeys[iIndex];

            if (Object.prototype.hasOwnProperty.call(oCustomValues, sKey)) {
                return oCustomValues[sKey];
            }
            if (Object.prototype.hasOwnProperty.call(oRow, sKey)) {
                return oRow[sKey];
            }
        }

        return undefined;
    }

    function _validationIssue(sSeverity, oField, sMessage) {
        return {
            severity: sSeverity,
            reference: ((oField.__source && oField.__source.sourceSheet) || "Custom Fields") +
                (((oField.__source && oField.__source.sourceLine) || "") ? " line " + oField.__source.sourceLine : ""),
            flowType: _toTrimmedString(oField.purchaseOrder) ? "UPDATE" : "CREATE",
            groupKey: _toTrimmedString(oField.purchaseOrder) || _toTrimmedString(oField.id) || "(missing)",
            message: sMessage
        };
    }

    function _validateExtractedCustomFields(aCustomFields, aAvailableCustomFields) {
        var oMetadataByName = (aAvailableCustomFields || []).reduce(function (oMap, oField) {
            if (oField && oField.odataName) {
                oMap[oField.odataName] = oField;
            }
            return oMap;
        }, Object.create(null));
        var oSeen = Object.create(null);
        var aIssues = [];

        (aCustomFields || []).forEach(function (oField) {
            var oMetadata = oMetadataByName[oField.odataName] || {};
            var sValue = _toTrimmedString(oField.value);
            var sDuplicateKey = _customFieldDuplicateKey(oField);

            if (!oField.entity) {
                aIssues.push(_validationIssue("Error", oField, "Entity is required for every custom field."));
            }
            if (!oField.odataName) {
                aIssues.push(_validationIssue("Error", oField, "OData field name is required for every custom field."));
            }
            if (!oField.valueType) {
                aIssues.push(_validationIssue("Error", oField, "Value type is required for every custom field."));
            }
            if (!sValue && oMetadata.nullable === false) {
                aIssues.push(_validationIssue("Error", oField, "Value is required for non-nullable custom field " + oField.odataName + "."));
            }
            if (oField.entity === "HEADER" && !oField.id && !oField.purchaseOrder) {
                aIssues.push(_validationIssue("Error", oField, "Header custom fields require ID or Purchase Order."));
            }
            if (oField.entity === "ITEM" && !oField.purchaseOrderItem) {
                aIssues.push(_validationIssue("Error", oField, "Item custom fields require Item Number."));
            }
            if (oField.entity === "ITEM" && !oField.id && !oField.purchaseOrder) {
                aIssues.push(_validationIssue("Error", oField, "Item custom fields require ID or Purchase Order."));
            }
            if (oField.valueType === "NUMBER" && sValue && isNaN(Number(sValue))) {
                aIssues.push(_validationIssue("Error", oField, "Number custom field " + oField.odataName + " must be numeric."));
            }
            if (oField.valueType === "BOOLEAN" && sValue && ["true", "false"].indexOf(sValue) === -1) {
                aIssues.push(_validationIssue("Error", oField, "Boolean custom field " + oField.odataName + " must be true or false."));
            }
            if (oField.valueType === "STRING" && oMetadata.maxLength && sValue.length > Number(oMetadata.maxLength)) {
                aIssues.push(_validationIssue("Error", oField, "Value for " + oField.odataName + " must be " + oMetadata.maxLength + " characters or fewer."));
            }
            if (oField.odataName && oSeen[sDuplicateKey]) {
                aIssues.push(_validationIssue("Error", oField, "Duplicate custom field for the same target: " + oField.odataName + "."));
            }
            oSeen[sDuplicateKey] = true;
        });

        return aIssues;
    }

    function _extractCustomFieldsFromRows(oRowsByKey, aAvailableCustomFields) {
        var aCustomFields = [];

        (aAvailableCustomFields || []).forEach(function (oMetadata) {
            var sSheetKey = _sheetKeyForTemplateSheet(oMetadata.templateSheet);
            var aRows = sSheetKey ? (oRowsByKey[sSheetKey] || []) : [];

            aRows.forEach(function (oRow, iIndex) {
                var sRawValue;
                var sValue;
                var oField;

                sRawValue = _customFieldValueFromRow(oRow, oMetadata);

                if (sRawValue === undefined || !_isPayloadEligibleRow(oRow)) {
                    return;
                }

                sValue = _normalizeCustomFieldValue(sRawValue, oMetadata.valueType);

                if (!sValue) {
                    return;
                }

                oField = {
                    rowId: "excel-" + oMetadata.odataName + "-" + sSheetKey + "-" + iIndex,
                    entity: oMetadata.entity,
                    id: _deriveFlowType(oRow) === "UPDATE" ? "" : _toTrimmedString(oRow.ID),
                    purchaseOrder: _toTrimmedString(oRow["Purchase Order"]),
                    purchaseOrderItem: oMetadata.entity === "ITEM" ? _toTrimmedString(oRow["Item Number"]) : "",
                    odataName: oMetadata.odataName,
                    label: oMetadata.label || oMetadata.odataName,
                    edmType: oMetadata.edmType || "",
                    value: sValue,
                    valueType: oMetadata.valueType,
                    nullable: !!oMetadata.nullable,
                    maxLength: oMetadata.maxLength || "",
                    templateSheet: oMetadata.templateSheet,
                    sourceSheet: oRow.__source && oRow.__source.sourceSheet,
                    sourceLine: oRow.__source && oRow.__source.sourceLine,
                    targetLabel: _customFieldTargetText({
                        id: _deriveFlowType(oRow) === "UPDATE" ? "" : _toTrimmedString(oRow.ID),
                        purchaseOrder: _toTrimmedString(oRow["Purchase Order"])
                    }),
                    __source: oRow.__source
                };

                aCustomFields.push(oField);
            });
        });

        console.log("Extracted customFields", aCustomFields);
        return aCustomFields;
    }

    function _mergeCustomFieldValidation(oValidation, aCustomFieldIssues) {
        var aIssues = (aCustomFieldIssues || []).map(function (oIssue) {
            return Object.assign({}, oIssue, {
                customField: true
            });
        });
        var iErrorCount = aIssues.filter(function (oIssue) {
            return oIssue.severity === "Error";
        }).length;
        var iWarningCount = aIssues.length - iErrorCount;
        var oNextValidation = Object.assign({}, oValidation || {});

        oNextValidation.errorCount = (oNextValidation.errorCount || 0) + iErrorCount;
        oNextValidation.warningCount = (oNextValidation.warningCount || 0) + iWarningCount;
        oNextValidation.issues = (oNextValidation.issues || []).concat(aIssues);
        oNextValidation.summaryText = (oNextValidation.summaryText || "") +
            (aIssues.length ? _formatText(_uiText("customFieldsSummary"), iErrorCount, iWarningCount) : "");

        return oNextValidation;
    }

    function _mergeAdditionalPayloadFields(oBasePayload, oRow, oCustomFieldLookup, oOptions) {
        var oDeniedFields = oOptions && oOptions.denyFields || {};

        Object.keys(oRow || {}).forEach(function (sKey) {
            var sPayloadKey;
            var sCanonicalPayloadKey;
            var vValue;

            if (sKey.indexOf("__") === 0) {
                return;
            }

            if (oCustomFieldLookup && oCustomFieldLookup[sKey]) {
                return;
            }

            sPayloadKey = _toSnakeCaseKey(sKey);
            sCanonicalPayloadKey = ITEM_CANONICAL_FIELD_ALIASES[sPayloadKey] || sPayloadKey;
            vValue = sKey.indexOf("Date") > -1 ? _formatDate(oRow[sKey]) : _toTrimmedString(oRow[sKey]);

            if (oDeniedFields[sCanonicalPayloadKey]) {
                return;
            }

            if (sPayloadKey === "incoterms" && oBasePayload.incoterms_classification) {
                return;
            }

            if (sPayloadKey === "tax_code") {
                vValue = _normalizeTaxCode(vValue);
            }

            if (!sCanonicalPayloadKey || !vValue || Object.prototype.hasOwnProperty.call(oBasePayload, sCanonicalPayloadKey)) {
                return;
            }

            oBasePayload[sCanonicalPayloadKey] = vValue;
        });

        return oBasePayload;
    }

    function _indexTemplateRows(oTemplateRowsByKey) {
        var oIndex = {
            createHeaders: Object.create(null),
            updateHeaders: Object.create(null),
            createItems: Object.create(null),
            updateItems: Object.create(null)
        };

        (oTemplateRowsByKey.headers || []).forEach(function (oRow) {
            var sFlowType = _deriveFlowType(oRow);
            var sGroupKey = _deriveGroupKey(oRow);

            if (!sGroupKey) {
                return;
            }

            if (sFlowType === "CREATE") {
                oIndex.createHeaders[sGroupKey] = true;
            } else if (sFlowType === "UPDATE") {
                oIndex.updateHeaders[sGroupKey] = true;
            }
        });

        (oTemplateRowsByKey.items || []).forEach(function (oRow) {
            var sFlowType = _deriveFlowType(oRow);
            var sGroupKey = _deriveGroupKey(oRow);
            var sItemNumber = _toTrimmedString(oRow["Item Number"]);

            if (!sGroupKey || !sItemNumber) {
                return;
            }

            if (sFlowType === "CREATE") {
                oIndex.createItems[sGroupKey + "::" + sItemNumber] = true;
            } else if (sFlowType === "UPDATE") {
                oIndex.updateItems[sGroupKey + "::" + sItemNumber] = true;
            }
        });

        return oIndex;
    }

    function _formatTwoDigitKey(vValue) {
        var sValue = _toTrimmedString(vValue);

        if (/^\d$/.test(sValue)) {
            return "0" + sValue;
        }

        return sValue;
    }

    function _accountAssignmentGroupKey(oRow) {
        return [
            _deriveFlowType(oRow),
            _deriveGroupKey(oRow),
            _toTrimmedString(oRow && oRow["Item Number"])
        ].join("::");
    }

    function _nextAccountAssignmentNumber(oUsedNumbers) {
        var iNumber = 1;
        var sNumber;

        do {
            sNumber = iNumber < 10 ? "0" + iNumber : String(iNumber);
            iNumber++;
        } while (oUsedNumbers[sNumber]);

        oUsedNumbers[sNumber] = true;
        return sNumber;
    }

    function _normalizeAccountAssignmentRows(aRows) {
        var oUsedByGroup = Object.create(null);

        (aRows || []).forEach(function (oRow) {
            var sGroupKey = _accountAssignmentGroupKey(oRow);
            var sNumber = _formatTwoDigitKey(oRow && oRow["Account Assignment Number"]);

            if (!oUsedByGroup[sGroupKey]) {
                oUsedByGroup[sGroupKey] = Object.create(null);
            }

            if (sNumber) {
                oUsedByGroup[sGroupKey][sNumber] = true;
            }
        });

        return (aRows || []).map(function (oRow) {
            var sGroupKey = _accountAssignmentGroupKey(oRow);
            var sNumber = _formatTwoDigitKey(oRow && oRow["Account Assignment Number"]);
            var oNextRow = Object.assign({}, oRow);

            if (!oUsedByGroup[sGroupKey]) {
                oUsedByGroup[sGroupKey] = Object.create(null);
            }

            oNextRow["Account Assignment Number"] = sNumber || _nextAccountAssignmentNumber(oUsedByGroup[sGroupKey]);
            return oNextRow;
        });
    }

    function _accountAssignmentDuplicateCounts(aRows) {
        return (aRows || []).reduce(function (oCounts, oRow) {
            var sNumber = _formatTwoDigitKey(oRow && oRow["Account Assignment Number"]);
            var sKey;

            if (!sNumber) {
                return oCounts;
            }

            sKey = _accountAssignmentGroupKey(oRow) + "::" + sNumber;
            oCounts[sKey] = (oCounts[sKey] || 0) + 1;
            return oCounts;
        }, Object.create(null));
    }

    function _buildValidationForRow(oRow, oIndex, oAccountAssignmentDuplicateCounts) {
        var sFlowType = _deriveFlowType(oRow);
        var sGroupKey = _deriveGroupKey(oRow);
        var sItemNumber = _toTrimmedString(oRow["Item Number"]);
        var sAccountAssignmentNumber = _formatTwoDigitKey(oRow["Account Assignment Number"]);
        var aErrors = [];
        var aWarnings = [];

        if (sFlowType === "INVALID") {
            aWarnings.push("Row ignored: values were filled, but no ID was provided for CREATE and no Purchase Order was provided for UPDATE.");
            return {
                flowType: sFlowType,
                groupKey: sGroupKey,
                errors: aErrors,
                warnings: aWarnings
            };
        }

        if (oRow.__sheetKey !== "headers") {
            if (sFlowType === "CREATE" && !oIndex.createHeaders[sGroupKey]) {
                aErrors.push("This CREATE child row does not match any CREATE header group with the same ID.");
            }
        }

        if (oRow.__requiresItem) {
            if (!sItemNumber) {
                aErrors.push("This row requires Item Number.");
            } else if (sFlowType === "CREATE" && !oIndex.createItems[sGroupKey + "::" + sItemNumber]) {
                aErrors.push("This CREATE child row does not match any CREATE item row with the same ID and Item Number.");
            }
        }

        if (oRow.__sheetKey === "items" && sFlowType === "UPDATE" && !sItemNumber) {
            aErrors.push("UPDATE item rows require Item Number so the existing item can be changed.");
        }

        if (oRow.__sheetKey === "account_assign" && sItemNumber && sAccountAssignmentNumber &&
            oAccountAssignmentDuplicateCounts[_accountAssignmentGroupKey(oRow) + "::" + sAccountAssignmentNumber] > 1) {
            aErrors.push("Duplicate Account Assignment Number " + sAccountAssignmentNumber + " for the same purchase order item. Use a different number such as 01, 02, 03.");
        }

        return {
            flowType: sFlowType,
            groupKey: sGroupKey,
            errors: aErrors,
            warnings: aWarnings
        };
    }

    function _decorateRowForPreview(oRow, oValidation) {
        var sValidationText = _uiText("ready");

        if (oValidation.errors.length) {
            sValidationText = _uiText("errorPrefix") + oValidation.errors.join(" ");
        } else if (oValidation.warnings.length) {
            sValidationText = _uiText("warningPrefix") + oValidation.warnings.join(" ");
        }

        return Object.assign({}, oRow, {
            Flow: oValidation.flowType,
            "Group Key": oValidation.groupKey || _uiText("missing"),
            Validation: sValidationText,
            "Backend Support": _uiText("supported")
        });
    }

    function _buildValidationSummary(oTemplateRowsByKey) {
        // Validate grouping before upload. CREATE rows must group by ID, UPDATE
        // rows by Purchase Order; child rows need a matching header/item context.
        var oIndex = _indexTemplateRows(oTemplateRowsByKey);
        var iErrorCount = 0;
        var iWarningCount = 0;
        var oSeenCreateGroups = Object.create(null);
        var oSeenUpdateGroups = Object.create(null);
        var oPreviewRows = {};
        var aIssues = [];
        var oAccountAssignmentDuplicateCounts = _accountAssignmentDuplicateCounts(oTemplateRowsByKey.account_assign || []);

        Object.keys(oTemplateRowsByKey).forEach(function (sKey) {
            oPreviewRows[sKey] = (oTemplateRowsByKey[sKey] || []).map(function (oRow) {
                var oValidation = _buildValidationForRow(oRow, oIndex, oAccountAssignmentDuplicateCounts);
                var sReference = (oRow.__source.sourceSheet || oRow.__sheetLabel || sKey) + " line " + (oRow.__source.sourceLine || "-");

                if (oValidation.errors.length) {
                    iErrorCount++;
                    oValidation.errors.forEach(function (sMessage) {
                        aIssues.push({
                            severity: "Error",
                            reference: sReference,
                            flowType: oValidation.flowType,
                            groupKey: oValidation.groupKey || "(missing)",
                            message: sMessage
                        });
                    });
                }
                if (oValidation.warnings.length) {
                    iWarningCount++;
                    oValidation.warnings.forEach(function (sMessage) {
                        aIssues.push({
                            severity: "Warning",
                            reference: sReference,
                            flowType: oValidation.flowType,
                            groupKey: oValidation.groupKey || "(missing)",
                            message: sMessage
                        });
                    });
                }
                if (oValidation.flowType === "CREATE" && oValidation.groupKey) {
                    oSeenCreateGroups[oValidation.groupKey] = true;
                }
                if (oValidation.flowType === "UPDATE" && oValidation.groupKey) {
                    oSeenUpdateGroups[oValidation.groupKey] = true;
                }

                return _decorateRowForPreview(oRow, oValidation);
            });
        });

        return {
            errorCount: iErrorCount,
            warningCount: iWarningCount,
            createGroupCount: Object.keys(oSeenCreateGroups).length,
            updateGroupCount: Object.keys(oSeenUpdateGroups).length,
            blocking: false,
            summaryText: _formatText(_uiText("validationSummary"),
                Object.keys(oSeenCreateGroups).length,
                Object.keys(oSeenUpdateGroups).length,
                iErrorCount,
                iWarningCount),
            previewRows: oPreviewRows,
            issues: aIssues
        };
    }

    function _mapHeaderRow(oRow, oCustomFieldLookup) {
        // Map friendly template column names into the snake_case request contract
        // consumed by the ABAP HTTP endpoint.
        var sPurchaseOrderType = _toTrimmedString(oRow["PO Type"]);

        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_type: sPurchaseOrderType || (_isUpdateRow(oRow) ? "" : "NB"),
            company_code: _toTrimmedString(oRow["Company Code"]),
            purchasing_organization: _toTrimmedString(oRow["Purchasing Org"]),
            purchasing_group: _toTrimmedString(oRow["Purchasing Group"]),
            supplier: _toTrimmedString(oRow.Vendor),
            document_currency: _toTrimmedString(oRow.Currency),
            purchase_order_date: _formatDate(oRow["Document Date"]),
            payment_terms: _toTrimmedString(oRow["Payment Terms"]),
            incoterms_classification: _normalizeIncotermsClassification(oRow),
            incoterms_transfer_location: _firstTrimmedRowValue(oRow, ["IncotermsTransferLocation", "Incoterms Transfer Location", "incoterms_transfer_location"]),
            incoterms_location1: _firstTrimmedRowValue(oRow, ["IncotermsLocation1", "Incoterms Location 1", "incoterms_location1"]),
            incoterms_location2: _firstTrimmedRowValue(oRow, ["IncotermsLocation2", "Incoterms Location 2", "incoterms_location2"]),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow, oCustomFieldLookup, {
            denyFields: ITEM_ONLY_PAYLOAD_FIELDS
        }), oRow, _payloadFieldsToKeep(["purchase_order", "source_sheet", "source_line", "source_item"], HEADER_CHANGE_FLAG_MAP));
    }

    function _mapItemRow(oRow, oCustomFieldLookup) {
        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]) || (_isUpdateRow(oRow) ? "" : "00010"),
            plant: _toTrimmedString(oRow.Plant),
            material: _toTrimmedString(oRow.Material),
            purchase_order_item_text: _toTrimmedString(oRow["Short Text"]),
            order_quantity: _toTrimmedString(oRow.Quantity),
            purchase_order_quantity_unit: _toTrimmedString(oRow.UoM),
            document_currency: _toTrimmedString(oRow.Currency),
            net_price_amount: _toTrimmedString(oRow["Net Price"]),
            net_price_quantity: _toTrimmedString(oRow["Price Unit"]),
            order_price_unit: _toTrimmedString(oRow["Order Price Unit"]),
            overdeliv_tolrtd_lmt_ratio_in_pct: _firstTrimmedRowValue(oRow, ["OverdelivTolrtdLmtRatioInPct", "Overdelivery Tolerance", "Overdelivery Tolerance %", "overdeliv_tolrtd_lmt_ratio_in_pct", "overdeliv_tolrtd_lmt_ratio_pct"]),
            underdeliv_tolrtd_lmt_ratio_in_pct: _firstTrimmedRowValue(oRow, ["UnderdelivTolrtdLmtRatioInPct", "Underdelivery Tolerance", "Underdelivery Tolerance %", "underdeliv_tolrtd_lmt_ratio_in_pct", "underdeliv_tolrtd_lmt_ratio_pct", "underdlv_tolrtd_lmt_ratio_pct"]),
            account_assignment_category: _toTrimmedString(oRow["Account Assignment"]),
            storage_location: _toTrimmedString(oRow["Storage Location"]),
            tax_code: _normalizeTaxCode(_firstTrimmedRowValue(oRow, ["TaxCode", "Tax Code", "tax_code"])),
            purchasing_item_is_free_of_charge: _firstTrimmedRowValue(oRow, [
                "PurchasingItemIsFreeOfCharge",
                "PurchItemIsFreeOfCharge",
                "Purchasing Item Is Free Of Charge",
                "Purch Item Is Free Of Charge",
                "purchasing_item_is_free_of_charge",
                "purch_item_is_free_of_charge",
                "FreeOfCharge",
                "Free Of Charge",
                "free_of_charge"
            ]),
            incoterms_classification: _normalizeIncotermsClassification(oRow),
            incoterms_transfer_location: _firstTrimmedRowValue(oRow, ["IncotermsTransferLocation", "Incoterms Transfer Location", "incoterms_transfer_location"]),
            incoterms_location1: _firstTrimmedRowValue(oRow, ["IncotermsLocation1", "Incoterms Location 1", "incoterms_location1"]),
            incoterms_location2: _firstTrimmedRowValue(oRow, ["IncotermsLocation2", "Incoterms Location 2", "incoterms_location2"]),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow, oCustomFieldLookup), oRow, _payloadFieldsToKeep(["purchase_order", "purchase_order_item", "source_sheet", "source_line", "source_item"], ITEM_CHANGE_FLAG_MAP));
    }

    function _mapScheduleRow(oRow, oCustomFieldLookup) {
        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]),
            schedule_line: _toTrimmedString(oRow["Schedule Line"]) || "0001",
            schedule_line_delivery_date: _formatDate(oRow["Delivery Date"]),
            schedule_line_order_quantity: _toTrimmedString(oRow["Schedule Quantity"] || oRow.Quantity),
            purchase_order_quantity_unit: _toTrimmedString(oRow.UoM),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow, oCustomFieldLookup), oRow, ["purchase_order", "purchase_order_item", "schedule_line", "source_sheet", "source_line", "source_item"]);
    }

    function _mapAccountAssignmentRow(oRow, oCustomFieldLookup) {
        return _compactUpdatePayload(_mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]),
            account_assignment_number: _formatTwoDigitKey(oRow["Account Assignment Number"]),
            cost_center: _toTrimmedString(oRow["Cost Center"]),
            gl_account: _toTrimmedString(oRow["GL Account"]),
            tax_code: _normalizeTaxCode(_firstTrimmedRowValue(oRow, ["TaxCode", "Tax Code", "tax_code"])),
            document_currency: _toTrimmedString(oRow.Currency),
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow, oCustomFieldLookup), oRow, ["purchase_order", "purchase_order_item", "account_assignment_number", "source_sheet", "source_line", "source_item"]);
    }

    function _mapPoNoteRow(oRow, oCustomFieldLookup) {
        var sTextObjectType = _normalizeTextObjectType(oRow["Text Object Type"], "F01", PO_NOTE_TEXT_OBJECT_TYPE_ALIASES);
        var sLanguage = _normalizeLanguageCode(oRow.Language) || "EN";
        var sPlainLongText = _toTrimmedString(oRow["Long Text"] || oRow.PlainLongText);

        return _mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            text_object_type: sTextObjectType,
            language: sLanguage,
            plain_long_text: sPlainLongText,
            TextObjectType: sTextObjectType,
            Language: sLanguage,
            PlainLongText: sPlainLongText,
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow, oCustomFieldLookup);
    }

    function _mapItemNoteRow(oRow, oCustomFieldLookup) {
        var sTextObjectType = _normalizeTextObjectType(oRow["Text Object Type"], "F02", ITEM_NOTE_TEXT_OBJECT_TYPE_ALIASES);
        var sLanguage = _normalizeLanguageCode(oRow.Language) || "EN";
        var sPlainLongText = _toTrimmedString(oRow["Long Text"] || oRow.PlainLongText);

        return _mergeAdditionalPayloadFields({
            id: _normalizeIdForPayload(oRow),
            purchase_order: _toTrimmedString(oRow["Purchase Order"]),
            purchase_order_item: _toTrimmedString(oRow["Item Number"]),
            text_object_type: sTextObjectType,
            language: sLanguage,
            plain_long_text: sPlainLongText,
            TextObjectType: sTextObjectType,
            Language: sLanguage,
            PlainLongText: sPlainLongText,
            source_sheet: oRow.__source.sourceSheet,
            source_line: oRow.__source.sourceLine,
            source_item: oRow.__source.sourceItem
        }, oRow, oCustomFieldLookup);
    }

    function _groupNotesByPoReference(aNotes, bItemNotes) {
        return (aNotes || []).reduce(function (oLookup, oNote) {
            var sKey = oNote.purchase_order || oNote.id;
            var oODataNote;

            if (!sKey || !oNote.plain_long_text) {
                return oLookup;
            }

            oODataNote = {
                TextObjectType: oNote.TextObjectType || oNote.text_object_type,
                Language: oNote.Language || oNote.language,
                PlainLongText: oNote.PlainLongText || oNote.plain_long_text
            };

            if (bItemNotes) {
                oODataNote.PurchaseOrderItem = oNote.purchase_order_item;
            }

            if (!oLookup[sKey]) {
                oLookup[sKey] = [];
            }

            oLookup[sKey].push(oODataNote);
            return oLookup;
        }, {});
    }

    function _attachODataNotesToPayload(oRequestBody) {
        var oHeaderNotesByRef = _groupNotesByPoReference(oRequestBody.po_notes, false);
        var oItemNotesByRef = _groupNotesByPoReference(oRequestBody.item_notes, true);

        oRequestBody.headers.forEach(function (oHeader) {
            var sHeaderRef = oHeader.purchase_order || oHeader.id;
            var aHeaderNotes = oHeaderNotesByRef[sHeaderRef] || [];

            if (aHeaderNotes.length) {
                oHeader._PurchaseOrderNote = aHeaderNotes;
            }
        });

        oRequestBody.items.forEach(function (oItem) {
            var sItemRef = oItem.purchase_order || oItem.id;
            var aItemNotes = (oItemNotesByRef[sItemRef] || []).filter(function (oNote) {
                return !oNote.PurchaseOrderItem || oNote.PurchaseOrderItem === oItem.purchase_order_item;
            }).map(function (oNote) {
                return {
                    TextObjectType: oNote.TextObjectType,
                    Language: oNote.Language,
                    PlainLongText: oNote.PlainLongText
                };
            });

            if (aItemNotes.length) {
                oItem._PurchaseOrderItemNote = aItemNotes;
            }
        });

        return oRequestBody;
    }

    function _sapODataItemPayloadPreview(oItem) {
        return Object.keys(oItem || {}).reduce(function (oPayload, sKey) {
            var sODataKey = ITEM_SAP_ODATA_PROPERTY_BY_PAYLOAD_KEY[sKey];

            if (sODataKey) {
                oPayload[sODataKey] = oItem[sKey];
            }

            return oPayload;
        }, {});
    }

    function _logSapItemPayloadKeys(oItems) {
        var aKeyGroups = (oItems || []).map(function (oItem) {
            return Object.keys(_sapODataItemPayloadPreview(oItem));
        });

        window.__lastSapItemPayloadKeys = aKeyGroups;
        console.log("SAP OData item payload keys", aKeyGroups);
    }

    function _deepClone(oValue) {
        return JSON.parse(JSON.stringify(oValue || {}));
    }

    function _headerOriginalRowKey(oRow) {
        return _toTrimmedString(oRow && (oRow.purchase_order || oRow.id));
    }

    function _itemOriginalRowKey(oRow) {
        var oItemRow = canonicalizeItemRow(oRow || {});

        return _toTrimmedString(oItemRow.purchase_order) + "::" + _toTrimmedString(oItemRow.purchase_order_item);
    }

    function _originalRowsByKey(aRows, fnKey) {
        return (aRows || []).reduce(function (oLookup, oRow) {
            var sKey = fnKey(oRow);

            if (sKey.replace(/:/g, "")) {
                oLookup[sKey] = _deepClone(oRow);
            }

            return oLookup;
        }, Object.create(null));
    }

    function _attachOriginalRows(oPayload) {
        var oHeaderOriginalRows = _originalRowsByKey(oPayload.headers, _headerOriginalRowKey);
        var oItemOriginalRows = _originalRowsByKey(oPayload.items, _itemOriginalRowKey);

        oPayload.headers = (oPayload.headers || []).map(function (oRow) {
            var sKey = _headerOriginalRowKey(oRow);

            return Object.assign({}, oRow, {
                __originalRow: _deepClone(oHeaderOriginalRows[sKey] || oRow)
            });
        });

        oPayload.items = (oPayload.items || []).map(function (oRow) {
            var sKey = _itemOriginalRowKey(oRow);

            return Object.assign({}, oRow, {
                __originalRow: _deepClone(oItemOriginalRows[sKey] || oRow)
            });
        });

        oPayload.__originalRowsByKey = {
            headers: oHeaderOriginalRows,
            items: oItemOriginalRows
        };

        return oPayload;
    }

    function _buildFlatPayload(oTemplateRowsByKey, aAvailableCustomFields) {
        var oCustomFieldLookup = _customFieldLookup(aAvailableCustomFields);

        return _attachOriginalRows({
            headers: (oTemplateRowsByKey.headers || []).filter(_isPayloadEligibleRow).map(function (oRow) {
                return _mapHeaderRow(oRow, oCustomFieldLookup);
            }),
            items: (oTemplateRowsByKey.items || []).filter(_isPayloadEligibleRow).map(function (oRow) {
                return _mapItemRow(oRow, oCustomFieldLookup);
            }),
            schedule_lines: (oTemplateRowsByKey.schedule_lines || []).filter(_isPayloadEligibleRow).map(function (oRow) {
                return _mapScheduleRow(oRow, oCustomFieldLookup);
            }),
            account_assign: (oTemplateRowsByKey.account_assign || []).filter(_isPayloadEligibleRow).map(function (oRow) {
                return _mapAccountAssignmentRow(oRow, oCustomFieldLookup);
            }),
            po_notes: (oTemplateRowsByKey.po_notes || []).filter(_isPayloadEligibleRow).map(function (oRow) {
                return _mapPoNoteRow(oRow, oCustomFieldLookup);
            }),
            item_notes: (oTemplateRowsByKey.item_notes || []).filter(_isPayloadEligibleRow).map(function (oRow) {
                return _mapItemNoteRow(oRow, oCustomFieldLookup);
            })
        });
    }

    function _clonePayload(oPayload) {
        return _deepClone(oPayload);
    }

    /**
     * @param {object} oPayload
     * @param {SelectedCustomField[]} aCustomFields
     * @returns {object}
     */
    /**
     * Merges manually entered custom fields into a parsed upload payload. Header
     * and item custom fields are attached to the row they target before import.
     */
    function buildPayloadWithCustomFields(oPayload, aCustomFields) {
        var oNextPayload = _clonePayload(oPayload);

        oNextPayload.customFields = (aCustomFields || []).map(function (oField) {
            return {
                entity: oField.entity,
                id: _toTrimmedString(oField.id),
                purchaseOrder: _toTrimmedString(oField.purchaseOrder),
                purchaseOrderItem: _toTrimmedString(oField.purchaseOrderItem),
                odataName: _toTrimmedString(oField.odataName),
                value: _normalizeCustomFieldValue(oField.value, oField.valueType),
                valueType: _normalizeCustomFieldValueType(oField.valueType)
            };
        }).filter(function (oField) {
            return oField.entity && oField.odataName && oField.valueType && oField.value;
        });
        console.log("Final payload before POST", oNextPayload);
        return oNextPayload;
    }

    function _payloadRowWithChangeFlags(oRow, oFieldMap, mOptions, oOriginalRowsByKey, fnOriginalKey) {
        var oOriginalRow = oRow && oRow.__originalRow;
        var sOriginalKey;
        var oNextRow;

        if (!oOriginalRow && oOriginalRowsByKey && fnOriginalKey) {
            sOriginalKey = fnOriginalKey(oRow);
            oOriginalRow = oOriginalRowsByKey[sOriginalKey];
        }

        oNextRow = addChangeFlags(oRow, oOriginalRow || oRow || {}, oFieldMap, mOptions);

        delete oNextRow.__originalRow;
        return oNextRow;
    }

    /**
     * Produces a copy of the parsed payload with update change flags applied to
     * headers and items while preserving create rows and untouched sections.
     */
    function buildPayloadWithChangeFlags(oPayload, mOptions) {
        var oNextPayload = _clonePayload(oPayload);
        var oOriginalRowsByKey = oNextPayload.__originalRowsByKey || {};

        oNextPayload.headers = (oNextPayload.headers || []).map(function (oRow) {
            return _payloadRowWithChangeFlags(oRow, HEADER_CHANGE_FLAG_MAP, Object.assign({
                aliases: ITEM_CANONICAL_FIELD_ALIASES
            }, mOptions || {}), oOriginalRowsByKey.headers, _headerOriginalRowKey);
        });
        oNextPayload.items = (oNextPayload.items || []).map(function (oRow) {
            return _payloadRowWithChangeFlags(oRow, ITEM_CHANGE_FLAG_MAP, Object.assign({
                aliases: ITEM_CANONICAL_FIELD_ALIASES
            }, mOptions || {}), oOriginalRowsByKey.items, _itemOriginalRowKey);
        });

        delete oNextPayload.__originalRowsByKey;
        return oNextPayload;
    }

    function _parseTemplatePayload(oTemplateRowsByKey, aAvailableCustomFields) {
        // Convert parsed workbook sheets into normalized rows, validation
        // details, and the flat backend payload arrays.
        var oNormalizedRowsByKey = {};
        var oConfigByKey = Object.keys(SHEET_CONFIG).reduce(function (oMap, sSheetName) {
            oMap[SHEET_CONFIG[sSheetName].key] = SHEET_CONFIG[sSheetName];
            return oMap;
        }, {});
        var aCustomFields;
        var aCustomFieldIssues;
        var oValidation;

        Object.keys(oTemplateRowsByKey).forEach(function (sKey) {
            oNormalizedRowsByKey[sKey] = (oTemplateRowsByKey[sKey] || []).map(function (oRow) {
                return _normalizeTemplateRow(oRow, oConfigByKey[sKey]);
            });
        });

        oNormalizedRowsByKey.account_assign = _normalizeAccountAssignmentRows(oNormalizedRowsByKey.account_assign || []);

        aCustomFields = _extractCustomFieldsFromRows(oNormalizedRowsByKey, aAvailableCustomFields || []);
        aCustomFieldIssues = _validateExtractedCustomFields(aCustomFields, aAvailableCustomFields || []);
        oValidation = _mergeCustomFieldValidation(_buildValidationSummary(oNormalizedRowsByKey), aCustomFieldIssues);

        return {
            rowsByKey: oNormalizedRowsByKey,
            customFields: aCustomFields,
            validation: oValidation,
            payload: _buildFlatPayload(oNormalizedRowsByKey, aAvailableCustomFields || [])
        };
    }

    function _buildGenericPayload(aRows, aAvailableCustomFields) {
        return _parseTemplatePayload({
            headers: aRows.map(function (oRow) {
                return Object.assign({}, oRow, {
                    __sheetKey: "headers",
                    __sheetLabel: "Flat File",
                    __sheetType: "header",
                    __requiresItem: false
                });
            }),
            items: [],
            schedule_lines: [],
            account_assign: [],
            po_notes: [],
            item_notes: []
        }, aAvailableCustomFields || []);
    }

    function _loadAvailableCustomFieldsForImport() {
        return fetchAvailableCustomFields().then(function (aFields) {
            return {
                fields: aFields,
                warning: ""
            };
        }).catch(function () {
            return {
                fields: [],
                warning: _uiText("customFieldsLoadWarning")
            };
        });
    }

    /**
     * Entry point for upload preview. It validates the extension, reads the
     * selected file, detects template versus generic format, validates
     * relationships, and returns payload plus preview model data.
     */
    function parseFile(oFile) {
        // Public parse entry point used by UploadPage. It returns the backend
        // payload and the preview model from the same normalized row set.
        var sExtension = _validateExtension(oFile.name);

        _validateFileSize(oFile);

        if (!oFile || !oFile.size) {
            throw new Error(EMPTY_UPLOAD_FILE_MESSAGE);
        }

        if (sExtension === "csv") {
            return Promise.all([
                _readFileAsText(oFile),
                _loadAvailableCustomFieldsForImport()
            ]).then(function (aResults) {
                var sContent = aResults[0];
                var oCustomFieldResult = aResults[1];
                var aRows = _parseCsv(sContent);
                var oParsed = _buildGenericPayload(aRows, oCustomFieldResult.fields);

                return {
                    payload: oParsed.payload,
                    validation: oParsed.validation,
                    customFields: oParsed.customFields,
                    availableCustomFields: oCustomFieldResult.fields,
                    customFieldsWarning: oCustomFieldResult.warning,
                    preview: PreviewModelBuilder.buildGenericPreview("CSV preview", oParsed.rowsByKey.headers, oParsed.validation),
                    meta: {
                        rowCount: aRows.length,
                        mode: "generic",
                        validationSummary: oParsed.validation.summaryText
                    }
                };
            });
        }

        return Promise.all([
            _parseExcel(oFile),
            _loadAvailableCustomFieldsForImport()
        ]).then(function (aResults) {
            var oExcelResult = aResults[0];
            var oCustomFieldResult = aResults[1];
            var oParsed;

            if (oExcelResult.mode === "generic") {
                oParsed = _buildGenericPayload(oExcelResult.rows, oCustomFieldResult.fields);
                return {
                    payload: oParsed.payload,
                    validation: oParsed.validation,
                    customFields: oParsed.customFields,
                    availableCustomFields: oCustomFieldResult.fields,
                    customFieldsWarning: oCustomFieldResult.warning,
                    preview: PreviewModelBuilder.buildGenericPreview(oExcelResult.sheetName || "Excel preview", oParsed.rowsByKey.headers, oParsed.validation),
                    meta: {
                        rowCount: oExcelResult.rows.length,
                        mode: "generic",
                        validationSummary: oParsed.validation.summaryText
                    }
                };
            }

            oParsed = _parseTemplatePayload(oExcelResult.sheets, oCustomFieldResult.fields);
            return {
                payload: oParsed.payload,
                validation: oParsed.validation,
                customFields: oParsed.customFields,
                availableCustomFields: oCustomFieldResult.fields,
                customFieldsWarning: oCustomFieldResult.warning,
                preview: PreviewModelBuilder.buildTemplatePreview(oParsed.rowsByKey, SHEET_CONFIG, oParsed.validation),
                meta: {
                    rowCount: Object.keys(oParsed.rowsByKey).reduce(function (iTotal, sKey) {
                        return iTotal + (oParsed.rowsByKey[sKey] || []).length;
                    }, 0),
                    mode: "template",
                    validationSummary: oParsed.validation.summaryText
                }
            };
        });
    }

    /**
     * Sends a normalized payload to the ABAP upload endpoint and returns
     * UI-ready success/error rows with totals and original row references.
     */
    function uploadPurchaseOrders(oPayload, sFileName) {
        // Public upload entry point. It posts the already-previewed payload and
        // normalizes backend row results for display/export/navigation.
        var oRequestBody;
        var iPayloadRowCount = ["headers", "items", "schedule_lines", "account_assign", "po_notes", "item_notes"].reduce(function (iTotal, sKey) {
            return iTotal + ((oPayload[sKey] || []).length);
        }, 0);

        if (!iPayloadRowCount) {
            return Promise.reject(new Error("No rows were found to upload."));
        }

        oPayload = buildPayloadWithChangeFlags(oPayload);
        oRequestBody = _attachODataNotesToPayload({
            headers: oPayload.headers || [],
            items: oPayload.items || [],
            schedule_lines: oPayload.schedule_lines || [],
            account_assign: oPayload.account_assign || [],
            po_notes: oPayload.po_notes || [],
            item_notes: oPayload.item_notes || []
        });

        if ((oPayload.customFields || []).length) {
            oRequestBody.customFields = oPayload.customFields;
        }

        window.__lastUploadRequestBody = oRequestBody;
        _logSapItemPayloadKeys(oRequestBody.items);
        console.log("UPLOAD REQUEST BODY", JSON.stringify(oRequestBody, null, 2));

        return performJsonRequest(buildServiceUrl(""), {
            method: "POST",
            fileName: sFileName || "po-upload.xlsx",
            body: oRequestBody
        })
            .then(function (oRequestResult) {
                var oData = oRequestResult.data || {};
                var aResults = (oData.results || []).map(_normalizeBackendResult);

                return {
                    totalProcessed: oData.totalProcessed || aResults.length,
                    totalSuccess: oData.totalSuccess || 0,
                    totalErrors: oData.totalErrors || 0,
                    results: aResults,
                    historyPersistenceWarning: _containsHistoryPersistenceWarning(oData)
                };
            })
            .catch(function (oError) {
                if (oError.parsedBody && Array.isArray(oError.parsedBody.results) && oError.parsedBody.results.length) {
                    var aResults = oError.parsedBody.results.map(_normalizeBackendResult);

                    return {
                        totalProcessed: oError.parsedBody.totalProcessed || aResults.length,
                        totalSuccess: oError.parsedBody.totalSuccess || 0,
                        totalErrors: oError.parsedBody.totalErrors || aResults.filter(function (oRow) {
                            return !oRow.success;
                        }).length,
                        results: aResults,
                        historyPersistenceWarning: _containsHistoryPersistenceWarning(oError.parsedBody)
                    };
                }

                if (oError.status === 422 && Array.isArray(oError.details)) {
                    return _buildValidationFailureResult(oError.parsedBody, oError.status);
                }

                throw oError;
            });
    }

    function _templateExportFileName(sOriginalFileName) {
        return (sOriginalFileName || "PO_Upload")
            .replace(/\.(xlsx|xls|csv)$/i, "")
            .replace(/[\\/:*?"<>|]+/g, "_") + "_Failed_Rows.xlsx";
    }

    function _templateAssetUrl() {
        if (window.sap && sap.ui && sap.ui.require && sap.ui.require.toUrl) {
            return sap.ui.require.toUrl("com/universap/po/purchaseorderpfe/" + TEMPLATE_PATH);
        }

        return window.location.origin + "/" + TEMPLATE_PATH;
    }

    function _templateSheetAliases(sSheetName) {
        var sTrimmed = _toTrimmedString(sSheetName);
        var sResolved = _canonicalTemplateSheetName(sTrimmed) || sTrimmed;
        var sUnnumbered = sResolved.replace(/^\d+\s*-\s*/, "");
        var aAliases = [sTrimmed, sResolved, sUnnumbered];

        return aAliases.filter(function (sAlias, iIndex) {
            return sAlias && aAliases.indexOf(sAlias) === iIndex;
        });
    }

    function _templateSheetMatches(sWorkbookSheetName, sTemplateSheet) {
        var aWorkbookAliases = _templateSheetAliases(sWorkbookSheetName);
        var aTemplateAliases = _templateSheetAliases(sTemplateSheet);

        return aWorkbookAliases.some(function (sWorkbookAlias) {
            return aTemplateAliases.indexOf(sWorkbookAlias) > -1;
        });
    }

    function _failureLookupKey(sSheetName, vLine) {
        return _toTrimmedString(sSheetName) + "::" + _toTrimmedString(vLine);
    }

    function _buildFailureLookup(aFailedRows) {
        return (aFailedRows || []).reduce(function (oLookup, oRow) {
            _templateSheetAliases(oRow.sourceSheet || oRow.source_sheet).forEach(function (sSheetName) {
                var sLine = oRow.sourceLine || oRow.source_line;

                if (sLine) {
                    oLookup[_failureLookupKey(sSheetName, sLine)] = true;
                }
            });
            return oLookup;
        }, Object.create(null));
    }

    function _sheetKeyMatchesFailedEntity(sSheetKey, oFailedRow) {
        var sEntity = _toTrimmedString(oFailedRow.sourceEntity || oFailedRow.source_entity).toLowerCase();

        if (!sEntity) {
            return true;
        }

        if (sEntity.indexOf("schedule") > -1) {
            return sSheetKey === "schedule_lines";
        }
        if (sEntity.indexOf("account") > -1) {
            return sSheetKey === "account_assign";
        }
        if (sEntity.indexOf("itemnote") > -1 || sEntity.indexOf("item note") > -1) {
            return sSheetKey === "item_notes";
        }
        if (sEntity.indexOf("ponote") > -1 || sEntity.indexOf("po note") > -1) {
            return sSheetKey === "po_notes";
        }
        if (sEntity.indexOf("item") > -1) {
            return sSheetKey === "items";
        }
        if (sEntity.indexOf("header") > -1 || sEntity.indexOf("purchaseorder") > -1) {
            return sSheetKey === "headers";
        }

        return true;
    }

    function _failedRowMatchesPayloadRow(oFailedRow, oPayloadRow) {
        var sFailedId = _toTrimmedString(oFailedRow.id);
        var sPayloadId = _toTrimmedString(oPayloadRow.id);
        var sFailedPo = _toTrimmedString(oFailedRow.poInput || oFailedRow.purchaseOrderInput || oFailedRow.purchase_order);
        var sPayloadPo = _toTrimmedString(oPayloadRow.purchase_order);
        var sFailedItem = _toTrimmedString(oFailedRow.sourceItem || oFailedRow.source_item);
        var sPayloadItem = _toTrimmedString(oPayloadRow.source_item || oPayloadRow.purchase_order_item);

        if (sFailedItem && sPayloadItem && sFailedItem !== sPayloadItem) {
            return false;
        }

        if (sFailedPo) {
            return sPayloadPo === sFailedPo;
        }

        if (sFailedId) {
            return sPayloadId === sFailedId;
        }

        return false;
    }

    function _payloadRowGroupKeys(oPayloadRow) {
        var aKeys = [];
        var sId = _toTrimmedString(oPayloadRow && oPayloadRow.id);
        var sPurchaseOrder = _toTrimmedString(oPayloadRow && oPayloadRow.purchase_order);

        if (sId) {
            aKeys.push("ID::" + sId);
        }
        if (sPurchaseOrder) {
            aKeys.push("PO::" + sPurchaseOrder);
        }

        return aKeys;
    }

    function _failedRowGroupKeys(oFailedRow) {
        var aKeys = [];
        var sId = _toTrimmedString(oFailedRow && oFailedRow.id);
        var sPurchaseOrder = _toTrimmedString(
            oFailedRow && (
                oFailedRow.poInput ||
                oFailedRow.purchaseOrderInput ||
                oFailedRow.purchase_order ||
                oFailedRow.poNumber ||
                oFailedRow.poCreated ||
                oFailedRow.purchaseOrderCreated
            )
        );

        if (sId) {
            aKeys.push("ID::" + sId);
        }
        if (sPurchaseOrder) {
            aKeys.push("PO::" + sPurchaseOrder);
        }

        return aKeys;
    }

    function _payloadRowHasFailureSource(oFailureLookup, oPayloadRow) {
        var sSourceSheet = oPayloadRow && oPayloadRow.source_sheet;
        var sSourceLine = oPayloadRow && oPayloadRow.source_line;

        if (!sSourceSheet || !sSourceLine) {
            return false;
        }

        return _templateSheetAliases(sSourceSheet).some(function (sAlias) {
            return !!oFailureLookup[_failureLookupKey(sAlias, sSourceLine)];
        });
    }

    function _addPayloadRowSourceToLookup(oFailureLookup, oPayloadRow) {
        var sSourceSheet = oPayloadRow && oPayloadRow.source_sheet;
        var sSourceLine = oPayloadRow && oPayloadRow.source_line;

        if (!sSourceSheet || !sSourceLine) {
            return;
        }

        _templateSheetAliases(sSourceSheet).forEach(function (sAlias) {
            oFailureLookup[_failureLookupKey(sAlias, sSourceLine)] = true;
        });
    }

    function _payloadRowsBySheet(oPayload) {
        return ["headers", "items", "schedule_lines", "account_assign", "po_notes", "item_notes"].map(function (sSheetKey) {
            return {
                sheetKey: sSheetKey,
                rows: (oPayload[sSheetKey] || [])
            };
        });
    }

    function _addPayloadMatchedFailuresToLookup(oFailureLookup, oPayload, aFailedRows) {
        var oFailedGroups = Object.create(null);

        (aFailedRows || []).forEach(function (oFailedRow) {
            _failedRowGroupKeys(oFailedRow).forEach(function (sGroupKey) {
                oFailedGroups[sGroupKey] = true;
            });
        });

        _payloadRowsBySheet(oPayload || {}).forEach(function (oSheet) {
            oSheet.rows.forEach(function (oPayloadRow) {
                if (_payloadRowHasFailureSource(oFailureLookup, oPayloadRow)) {
                    _payloadRowGroupKeys(oPayloadRow).forEach(function (sGroupKey) {
                        oFailedGroups[sGroupKey] = true;
                    });
                }

                (aFailedRows || []).forEach(function (oFailedRow) {
                    if (!_sheetKeyMatchesFailedEntity(oSheet.sheetKey, oFailedRow) || !_failedRowMatchesPayloadRow(oFailedRow, oPayloadRow)) {
                        return;
                    }

                    _payloadRowGroupKeys(oPayloadRow).forEach(function (sGroupKey) {
                        oFailedGroups[sGroupKey] = true;
                    });
                });
            });
        });

        _payloadRowsBySheet(oPayload || {}).forEach(function (oSheet) {
            oSheet.rows.forEach(function (oPayloadRow) {
                var bSameFailedGroup = _payloadRowGroupKeys(oPayloadRow).some(function (sGroupKey) {
                    return !!oFailedGroups[sGroupKey];
                });

                if (bSameFailedGroup) {
                    _addPayloadRowSourceToLookup(oFailureLookup, oPayloadRow);
                }
            });
        });

        return oFailureLookup;
    }

    function _payloadValueForTemplateHeader(oRow, sApiHeader, sLabelHeader) {
        var aKeys = [
            sApiHeader,
            sLabelHeader,
            _normalizeHeaderName(sApiHeader),
            _normalizeHeaderName(sLabelHeader),
            _toSnakeCaseKey(sApiHeader),
            _toSnakeCaseKey(sLabelHeader),
            _toSnakeCaseKey(_normalizeHeaderName(sApiHeader)),
            _toSnakeCaseKey(_normalizeHeaderName(sLabelHeader))
        ];
        var i;
        var sKey;
        var sCanonicalKey;
        var aRowKeys;

        for (i = 0; i < aKeys.length; i++) {
            sKey = aKeys[i];
            if (sKey && Object.prototype.hasOwnProperty.call(oRow, sKey)) {
                return oRow[sKey];
            }
        }

        aRowKeys = Object.keys(oRow || {});
        for (i = 0; i < aKeys.length; i++) {
            sCanonicalKey = _canonicalizeHeaderKey(aKeys[i]);
            sKey = aRowKeys.find(function (sRowKey) {
                return sCanonicalKey && _canonicalizeHeaderKey(sRowKey) === sCanonicalKey;
            });

            if (sKey) {
                return oRow[sKey];
            }
        }

        return "";
    }

    function _sheetCellDisplayValue(XLSX, oSheet, iRow, iColumn) {
        var oCell = oSheet[XLSX.utils.encode_cell({
            r: iRow,
            c: iColumn
        })];

        if (!oCell) {
            return "";
        }

        return _toTrimmedString(oCell.w !== undefined ? oCell.w :
            (XLSX.utils.format_cell ? XLSX.utils.format_cell(oCell) : oCell.v));
    }

    function _clearTemplateDataRows(XLSX, oSheet, oRange) {
        var iRow;
        var iColumn;

        for (iRow = 7; iRow <= oRange.e.r; iRow++) {
            for (iColumn = oRange.s.c; iColumn <= oRange.e.c; iColumn++) {
                delete oSheet[XLSX.utils.encode_cell({
                    r: iRow,
                    c: iColumn
                })];
            }
        }
    }

    function _styleForTemplateDataCell(XLSX, oSheet, iColumn) {
        var sAddress = XLSX.utils.encode_cell({
            r: 7,
            c: iColumn
        });

        return oSheet[sAddress] && oSheet[sAddress].s ? oSheet[sAddress].s : null;
    }

    function _writeFailedRowsToTemplateSheet(XLSX, oSheet, aRows) {
        var oRange;
        var aColumns;
        var iLastColumn;
        var iColumn;

        if (!oSheet || !oSheet["!ref"]) {
            return;
        }

        oRange = XLSX.utils.decode_range(oSheet["!ref"]);
        iLastColumn = oRange.e.c;
        aColumns = [];

        for (iColumn = oRange.s.c; iColumn <= iLastColumn; iColumn++) {
            aColumns.push({
                column: iColumn,
                apiHeader: _sheetCellDisplayValue(XLSX, oSheet, 3, iColumn),
                labelHeader: _sheetCellDisplayValue(XLSX, oSheet, 4, iColumn),
                style: _styleForTemplateDataCell(XLSX, oSheet, iColumn)
            });
        }

        _clearTemplateDataRows(XLSX, oSheet, oRange);

        (aRows || []).forEach(function (oRow, iIndex) {
            var iRow = 7 + iIndex;

            aColumns.forEach(function (oColumn) {
                var vValue = _payloadValueForTemplateHeader(oRow, oColumn.apiHeader, oColumn.labelHeader);
                var sAddress;

                if (vValue === undefined || vValue === null || vValue === "") {
                    return;
                }

                vValue = _templateExportCellValue(vValue);
                sAddress = XLSX.utils.encode_cell({
                    r: iRow,
                    c: oColumn.column
                });
                oSheet[sAddress] = {
                    t: "s",
                    v: _toTrimmedString(vValue)
                };
                if (oColumn.style) {
                    oSheet[sAddress].s = oColumn.style;
                }
            });
        });

        oRange.e.r = Math.max(6, 6 + (aRows || []).length);
        oSheet["!ref"] = XLSX.utils.encode_range(oRange);
    }

    function _templateExportCellValue(vValue) {
        if (vValue instanceof Date && !Number.isNaN(vValue.getTime())) {
            return vValue.toISOString().slice(0, 10);
        }

        if (typeof vValue === "boolean") {
            return vValue ? "TRUE" : "FALSE";
        }

        if (typeof vValue === "string" && /^\d{4}-\d{2}-\d{2}T/.test(vValue)) {
            return vValue.slice(0, 10);
        }

        return vValue;
    }

    function _templateExportRowEntity(sSheetKey) {
        return sSheetKey === "headers" ? "HEADER" :
            (sSheetKey === "items" ? "ITEM" : "");
    }

    function _customFieldMatchesPayloadRow(oField, oRow, sSheetKey) {
        var sEntity = _templateExportRowEntity(sSheetKey);
        var sFieldId;
        var sRowId;
        var sFieldPo;
        var sRowPo;

        if (!sEntity || oField.entity !== sEntity) {
            return false;
        }

        sFieldId = _toTrimmedString(oField.id);
        sRowId = _toTrimmedString(oRow.id);
        sFieldPo = _toTrimmedString(oField.purchaseOrder);
        sRowPo = _toTrimmedString(oRow.purchase_order);

        if (sEntity === "ITEM" && _toTrimmedString(oField.purchaseOrderItem) !== _toTrimmedString(oRow.purchase_order_item)) {
            return false;
        }

        return (!!sFieldId && sFieldId === sRowId) || (!!sFieldPo && sFieldPo === sRowPo);
    }

    function _withCustomFieldValuesForTemplateExport(oRow, sSheetKey, aCustomFields) {
        return (aCustomFields || []).reduce(function (oNextRow, oField) {
            if (_customFieldMatchesPayloadRow(oField, oRow, sSheetKey) && oField.odataName) {
                oNextRow[oField.odataName] = oField.value;
            }
            return oNextRow;
        }, Object.assign({}, oRow));
    }

    function _isTemplateSheetName(sSheetName) {
        return _templateSheetAliases(sSheetName).some(function (sAlias) {
            return !!SHEET_CONFIG[SHEET_NAME_BY_TEMPLATE_NAME[sAlias] || sAlias];
        });
    }

    function _setWorksheetDimensionBounds(oXml, iMaxColumnIndex, iMaxRowNumber) {
        var oDimension = oXml.getElementsByTagNameNS("*", "dimension")[0];
        var sStart;

        if (!oDimension || iMaxColumnIndex < 0) {
            return;
        }

        sStart = ((oDimension.getAttribute("ref") || "A1").split(":")[0] || "A1");
        oDimension.setAttribute("ref", sStart + ":" + _columnIndexToName(iMaxColumnIndex) + Math.max(1, iMaxRowNumber));
    }

    function _renumberWorksheetRow(oRow, iRowNumber) {
        oRow.setAttribute("r", String(iRowNumber));

        _directChildElementsByName(oRow, "c").forEach(function (oCell) {
            var sRef = oCell.getAttribute("r") || "";
            var oMatch = /^([A-Z]+)\d+$/i.exec(sRef);

            if (oMatch) {
                oCell.setAttribute("r", oMatch[1].toUpperCase() + iRowNumber);
            }
        });
    }

    function _filterWorksheetXmlToFailedRows(sSheetXml, sSheetName, oFailureLookup) {
        var oXml = _parseXml(sSheetXml);
        var oSheetData = oXml.getElementsByTagNameNS("*", "sheetData")[0];
        var aRows = Array.prototype.slice.call(oSheetData ? oSheetData.getElementsByTagNameNS("*", "row") : []);
        var aFailedRows = [];
        var iMaxColumnIndex = _worksheetMaxColumnIndex(oXml);

        if (!oSheetData) {
            return {
                xml: sSheetXml,
                copied: 0
            };
        }

        aRows.forEach(function (oRow) {
            var iOriginalRowNumber = Number(oRow.getAttribute("r")) || 0;
            var bFailed;

            if (iOriginalRowNumber < 8) {
                return;
            }

            bFailed = _templateSheetAliases(sSheetName).some(function (sAlias) {
                return !!oFailureLookup[_failureLookupKey(sAlias, iOriginalRowNumber)];
            });

            if (bFailed) {
                aFailedRows.push(oRow.cloneNode(true));
            }

            oSheetData.removeChild(oRow);
        });

        aFailedRows.forEach(function (oRow, iIndex) {
            _renumberWorksheetRow(oRow, 8 + iIndex);
            oSheetData.appendChild(oRow);
        });

        _setWorksheetDimensionBounds(oXml, iMaxColumnIndex, 7 + aFailedRows.length);

        return {
            xml: _serializeXml(oXml),
            copied: aFailedRows.length
        };
    }

    function _worksheetCellByRowAndColumn(oXml, iRowNumber, iColumnIndex) {
        var oRow = Array.prototype.find.call(oXml.getElementsByTagNameNS("*", "row"), function (oCandidate) {
            return Number(oCandidate.getAttribute("r")) === iRowNumber;
        });

        return oRow && _rowCellByColumnIndex(oRow, iColumnIndex);
    }

    function _removeWorksheetRowsFrom(oXml, iFirstRowNumber) {
        var oSheetData = oXml.getElementsByTagNameNS("*", "sheetData")[0];

        if (!oSheetData) {
            return;
        }

        Array.prototype.slice.call(oSheetData.getElementsByTagNameNS("*", "row")).forEach(function (oRow) {
            if ((Number(oRow.getAttribute("r")) || 0) >= iFirstRowNumber) {
                oSheetData.removeChild(oRow);
            }
        });
    }

    function _templateWorksheetColumns(oXml, aSharedStrings) {
        var oApiHeaderRow = _ensureWorksheetRow(oXml, 4);
        var oLabelHeaderRow = _ensureWorksheetRow(oXml, 5);
        var oDataStyleRow = _ensureWorksheetRow(oXml, 8);
        var iMaxColumnIndex = Math.max(
            _worksheetMaxColumnIndex(oXml),
            _rowMaxColumnIndex(oApiHeaderRow),
            _rowMaxColumnIndex(oLabelHeaderRow)
        );
        var aColumns = [];
        var iColumnIndex;
        var oStyleCell;

        _ensureStyledRowThroughColumn(oXml, oDataStyleRow, 8, iMaxColumnIndex);

        for (iColumnIndex = 0; iColumnIndex <= iMaxColumnIndex; iColumnIndex++) {
            oStyleCell = _worksheetCellByRowAndColumn(oXml, 8, iColumnIndex) ||
                _worksheetCellByRowAndColumn(oXml, 7, iColumnIndex);
            aColumns.push({
                column: iColumnIndex,
                apiHeader: _cellText(_rowCellByColumnIndex(oApiHeaderRow, iColumnIndex), aSharedStrings),
                labelHeader: _cellText(_rowCellByColumnIndex(oLabelHeaderRow, iColumnIndex), aSharedStrings),
                style: oStyleCell && oStyleCell.getAttribute("s") || ""
            });
        }

        return aColumns;
    }

    function _appendBlankCell(oXml, oRow, iColumnIndex, iRowNumber, sStyle) {
        var sCellRef = _columnIndexToName(iColumnIndex) + iRowNumber;
        var sStyleAttribute = sStyle ? ' s="' + _escapeXml(sStyle) + '"' : "";
        var oCellXml = _parseXml(
            '<c xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" r="' + sCellRef + '"' +
            sStyleAttribute + ' />'
        );

        oRow.appendChild(oXml.importNode(oCellXml.documentElement, true));
    }

    function _writePayloadRowsToTemplateWorksheetXml(sSheetXml, aRows, aSharedStrings) {
        var oXml = _parseXml(sSheetXml);
        var oSheetData = oXml.getElementsByTagNameNS("*", "sheetData")[0];
        var aColumns;

        if (!oSheetData) {
            return sSheetXml;
        }

        aColumns = _templateWorksheetColumns(oXml, aSharedStrings);
        _removeWorksheetRowsFrom(oXml, 8);

        (aRows || []).forEach(function (oPayloadRow, iIndex) {
            var iRowNumber = 8 + iIndex;
            var oRow = oXml.createElementNS(oSheetData.namespaceURI, "row");

            oRow.setAttribute("r", String(iRowNumber));
            aColumns.forEach(function (oColumn) {
                var vValue = _templateExportCellValue(_payloadValueForTemplateHeader(oPayloadRow, oColumn.apiHeader, oColumn.labelHeader));

                if (vValue === undefined || vValue === null || vValue === "") {
                    _appendBlankCell(oXml, oRow, oColumn.column, iRowNumber, oColumn.style);
                    return;
                }

                _appendInlineStringCell(oXml, oRow, oColumn.column, iRowNumber, _toTrimmedString(vValue), oColumn.style);
            });
            oSheetData.appendChild(oRow);
        });

        _setWorksheetDimensionBounds(oXml, aColumns.length - 1, 7 + (aRows || []).length);
        return _serializeXml(oXml);
    }

    function _downloadPayloadRowsFromTemplateZip(JSZip, oBuffer, oPayload, sFileName) {
        return JSZip.loadAsync(oBuffer).then(function (oZip) {
            return Promise.all([
                oZip.file("xl/workbook.xml").async("string"),
                oZip.file("xl/_rels/workbook.xml.rels").async("string"),
                oZip.file("xl/sharedStrings.xml") ? oZip.file("xl/sharedStrings.xml").async("string") : Promise.resolve("")
            ]).then(function (aXmlParts) {
                var oSheetPathsByName = _worksheetPathsBySheetName(aXmlParts[0], aXmlParts[1]);
                var aSharedStrings = _sharedStringsFromXml(aXmlParts[2]);
                var aTemplateSheets = Object.keys(oSheetPathsByName).map(function (sWorkbookSheetName) {
                    var sCanonicalSheetName = Object.keys(SHEET_CONFIG).find(function (sSheetName) {
                        return _templateSheetMatches(sWorkbookSheetName, sSheetName);
                    });

                    return {
                        path: oSheetPathsByName[sWorkbookSheetName],
                        config: sCanonicalSheetName && SHEET_CONFIG[sCanonicalSheetName]
                    };
                }).filter(function (oSheet) {
                    return oSheet.path && oSheet.config && oZip.file(oSheet.path);
                });

                return Promise.all(aTemplateSheets.map(function (oSheet) {
                    return oZip.file(oSheet.path).async("string").then(function (sSheetXml) {
                        oZip.file(oSheet.path, _writePayloadRowsToTemplateWorksheetXml(sSheetXml, oPayload[oSheet.config.key] || [], aSharedStrings));
                    });
                })).then(function () {
                    return oZip.generateAsync({
                        type: "blob",
                        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    }).then(function (oBlob) {
                        _downloadBlob(oBlob, sFileName);
                    });
                });
            });
        });
    }

    function _downloadFailedRowsFromWorkbookZip(JSZip, oBuffer, oFailureLookup, sFileName) {
        return JSZip.loadAsync(oBuffer).then(function (oZip) {
            return Promise.all([
                oZip.file("xl/workbook.xml").async("string"),
                oZip.file("xl/_rels/workbook.xml.rels").async("string")
            ]).then(function (aXmlParts) {
                var oSheetPathsByName = _worksheetPathsBySheetName(aXmlParts[0], aXmlParts[1]);
                var iCopiedRows = 0;
                var aWork = Object.keys(oSheetPathsByName).map(function (sSheetName) {
                    var sPath = oSheetPathsByName[sSheetName];

                    if (!_isTemplateSheetName(sSheetName) || !sPath || !oZip.file(sPath)) {
                        return Promise.resolve();
                    }

                    return oZip.file(sPath).async("string").then(function (sSheetXml) {
                        var oResult = _filterWorksheetXmlToFailedRows(sSheetXml, sSheetName, oFailureLookup);

                        iCopiedRows += oResult.copied;
                        oZip.file(sPath, oResult.xml);
                    });
                });

                return Promise.all(aWork).then(function () {
                    if (!iCopiedRows) {
                        throw new Error("No failed source rows were found in the workbook.");
                    }

                    return oZip.generateAsync({
                        type: "blob",
                        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    }).then(function (oBlob) {
                        _downloadBlob(oBlob, sFileName);
                    });
                });
            });
        });
    }

    function _exportPayloadFailedRowsFromTemplateAsset(XLSX, oPayload, oFailureLookup, sFileName) {
        var sUrl = _templateAssetUrl();

        return Promise.all([
            fetchAvailableCustomFields().catch(function () {
                return [];
            }),
            fetch(sUrl, {
                method: "GET",
                credentials: "same-origin"
            })
        ]).then(function (aResults) {
            var aAvailableCustomFields = aResults[0];
            var oResponse = aResults[1];

            if (!oResponse.ok) {
                throw new Error("HTTP " + oResponse.status);
            }

            return oResponse.blob().then(function (oBlob) {
                return _arrayBufferFromBlob(oBlob).then(function (oBuffer) {
                    var oWorkbook = XLSX.read(new Uint8Array(oBuffer), {
                        type: "array",
                        cellDates: true,
                        cellStyles: true
                    });

                    _appendCustomFieldsToTemplateWorkbook(XLSX, oWorkbook, aAvailableCustomFields);

                    Object.keys(SHEET_CONFIG).forEach(function (sSheetName) {
                        var sKey = SHEET_CONFIG[sSheetName].key;
                        var sWorkbookSheetName = _findWorkbookSheetName(oWorkbook, sSheetName);
                        var aRows = (oPayload[sKey] || []).filter(function (oRow) {
                            return _templateSheetAliases(oRow.source_sheet).some(function (sAlias) {
                                return !!oFailureLookup[_failureLookupKey(sAlias, oRow.source_line)];
                            });
                        }).map(function (oRow) {
                            return _withCustomFieldValuesForTemplateExport(oRow, sKey, oPayload.customFields || []);
                        });

                        if (sWorkbookSheetName) {
                            _writeFailedRowsToTemplateSheet(XLSX, oWorkbook.Sheets[sWorkbookSheetName], aRows);
                        }
                    });

                    XLSX.writeFile(oWorkbook, sFileName);
                });
            });
        });
    }

    /**
     * Rebuilds the user's source file shape with only failed rows. Template
     * uploads stay workbook-shaped; generic uploads fall back to CSV export.
     */
    function exportFailedRowsAsTemplate(oFile, oPayload, aFailedRows, sOriginalFileName) {
        // Prefer the uploaded workbook so user-entered values and custom columns
        // remain exactly as imported; fall back to the static template if needed.
        var oFailureLookup = _addPayloadMatchedFailuresToLookup(_buildFailureLookup(aFailedRows), oPayload || {}, aFailedRows);
        var sFileName = _templateExportFileName(sOriginalFileName || (oFile && oFile.name));

        if (oFile) {
            return Promise.all([
                _loadJsZipLibrary(),
                _readFileAsArrayBuffer(oFile)
            ]).then(function (aResults) {
                return _downloadFailedRowsFromWorkbookZip(aResults[0], aResults[1], oFailureLookup, sFileName);
            }).catch(function () {
                return _loadXlsxLibrary().then(function (XLSX) {
                    return _exportPayloadFailedRowsFromTemplateAsset(XLSX, oPayload || {}, oFailureLookup, sFileName);
                });
            });
        }

        return _loadXlsxLibrary().then(function (XLSX) {
            return _exportPayloadFailedRowsFromTemplateAsset(XLSX, oPayload || {}, oFailureLookup, sFileName);
        });
    }

    var READ_ONLY_TEMPLATE_EXPORT_FIELDS = {
        "@odata.context": true,
        "@odata.etag": true,
        "@odata.metadataEtag": true,
        CreatedByUser: true,
        CreationDate: true,
        PurchaseOrderType: true,
        CompanyCode: true,
        PurchasingOrganization: true,
        Supplier: true,
        DocumentCurrency: true,
        PurchaseOrderDate: true,
        Material: true,
        Plant: true,
        AccountAssignmentCategory: true,
        PurchaseOrderItemCategory: true,
        ItemCategory: true,
        LastChangeDateTime: true,
        PurchasingProcessingStatus: true,
        PurchasingCompletenessStatus: true,
        PurchasingDocumentOrigin: true,
        PurchasingDocumentProcessCode: true,
        PurchaseOrderDeletionCode: true,
        PurchasingDocumentDeletionCode: true,
        NetAmount: true,
        GrossAmount: true,
        EffectiveAmount: true,
        PurgDocNetAmount: true
    };
    var TEMPLATE_EXPORT_VALUE_FIELDS = {
        PurchaseOrder_Type: [
            "PurchaseOrderSubtype",
            "ValidityStartDate",
            "ValidityEndDate",
            "Language",
            "MsgOnGoodsReceiptIsRequested",
            "PurchasingGroup",
            "SupplierRespSalesPersonName",
            "SupplierPhoneNumber",
            "ExchangeRate",
            "ExchangeRateIsFixed",
            "PaymentTerms",
            "CashDiscount1Days",
            "CashDiscount1Percent",
            "CashDiscount2Days",
            "CashDiscount2Percent",
            "NetPaymentDays",
            "DownPaymentType",
            "DownPaymentPercentageOfTotAmt",
            "DownPaymentAmount",
            "DownPaymentDueDate",
            "IncotermsClassification",
            "IncotermsTransferLocation",
            "IncotermsVersion",
            "IncotermsLocation1",
            "IncotermsLocation2",
            "TaxReturnCountry",
            "VATRegistrationCountry"
        ],
        PurchaseOrderItem_Type: [
            "PurchasingDocumentDeletionCode",
            "MaterialGroup",
            "PurchaseOrderItemText",
            "ProductTypeCode",
            "SupplierMaterialNumber",
            "StorageLocation",
            "OrderQuantity",
            "PurchaseOrderQuantityUnit",
            "BaseUnit",
            "NetPriceAmount",
            "NetPriceQuantity",
            "OrderPriceUnit",
            "PricingDateControl",
            "GoodsReceiptIsExpected",
            "InvoiceIsExpected",
            "InvoiceIsGoodsReceiptBased",
            "GoodsReceiptIsNonValuated",
            "IsCompletelyDelivered",
            "IsFinallyInvoiced",
            "IsOrderAcknRqd",
            "OverdelivTolrtdLmtRatioInPct",
            "UnderdelivTolrtdLmtRatioInPct",
            "MultipleAcctAssgmtDistribution",
            "ProfitCenter",
            "IncotermsClassification",
            "IncotermsLocation1",
            "IncotermsLocation2",
            "PurchaseContract",
            "PurchaseContractItem",
            "PurchaseRequisition",
            "PurchaseRequisitionItem",
            "TaxCode",
            "TaxCountry",
            "TaxDeterminationDate",
            "Batch",
            "IsReturnsItem",
            "PurchasingItemIsFreeOfCharge",
            "DownPaymentType",
            "DownPaymentPercentageOfTotAmt",
            "DownPaymentAmount",
            "DownPaymentDueDate"
        ],
        PurchaseOrderScheduleLine_Type: [
            "ScheduleLineDeliveryDate",
            "ScheduleLineOrderQuantity",
            "PurchaseOrderQuantityUnit"
        ],
        PurchaseOrderAccountAssignment_Type: [
            "CostCenter",
            "GLAccount",
            "TaxCode",
            "DocumentCurrency"
        ],
        PurchaseOrderNote_Type: [
            "PlainLongText"
        ],
        PurchaseOrderItemNote_Type: [
            "PlainLongText"
        ]
    };

    function _templateEditablePropertyMap(sEntityType) {
        return (TEMPLATE_EXPORT_VALUE_FIELDS[sEntityType] || []).reduce(function (oMap, sProperty) {
            if (!READ_ONLY_TEMPLATE_EXPORT_FIELDS[sProperty]) {
                oMap[sProperty] = true;
            }
            return oMap;
        }, {});
    }

    function _copyTemplateExportProperties(oSource, sEntityType, aKeyFields, oForcedValues) {
        var oEditableProperties = _templateEditablePropertyMap(sEntityType);
        var oRow = {};

        (aKeyFields || []).forEach(function (sKey) {
            var vValue = oForcedValues && Object.prototype.hasOwnProperty.call(oForcedValues, sKey) ? oForcedValues[sKey] : oSource && oSource[sKey];

            if (vValue !== undefined && vValue !== null && vValue !== "") {
                oRow[sKey] = vValue;
            }
        });

        Object.keys(oSource || {}).forEach(function (sKey) {
            if (oEditableProperties[sKey] && sKey.charAt(0) !== "_" && sKey.charAt(0) !== "@" && oRow[sKey] === undefined) {
                oRow[sKey] = oSource[sKey];
            }
        });

        return oRow;
    }

    function _templatePayloadFromPurchaseOrders(aPurchaseOrders) {
        var oPayload = {
            headers: [],
            items: [],
            schedule_lines: [],
            account_assign: [],
            po_notes: [],
            item_notes: []
        };

        (aPurchaseOrders || []).forEach(function (oPurchaseOrder) {
            var sPurchaseOrder = _toTrimmedString(oPurchaseOrder && oPurchaseOrder.PurchaseOrder);

            if (!sPurchaseOrder) {
                return;
            }

            oPayload.headers.push(_copyTemplateExportProperties(
                oPurchaseOrder,
                "PurchaseOrder_Type",
                ["PurchaseOrder"]
            ));

            (oPurchaseOrder._PurchaseOrderItem || []).forEach(function (oItem) {
                var sPurchaseOrderItem = _toTrimmedString(oItem && oItem.PurchaseOrderItem);

                oPayload.items.push(_copyTemplateExportProperties(Object.assign({
                    PurchaseOrder: sPurchaseOrder
                }, oItem), "PurchaseOrderItem_Type", ["PurchaseOrder", "PurchaseOrderItem"]));

                (oItem._PurchaseOrderScheduleLineTP || []).forEach(function (oScheduleLine) {
                    oPayload.schedule_lines.push(_copyTemplateExportProperties(Object.assign({
                        PurchaseOrder: sPurchaseOrder,
                        PurchaseOrderItem: sPurchaseOrderItem
                    }, oScheduleLine), "PurchaseOrderScheduleLine_Type", ["PurchaseOrder", "PurchaseOrderItem", "ScheduleLine"]));
                });

                (oItem._PurOrdAccountAssignment || []).forEach(function (oAccountAssignment) {
                    oPayload.account_assign.push(_copyTemplateExportProperties(Object.assign({
                        PurchaseOrder: sPurchaseOrder,
                        PurchaseOrderItem: sPurchaseOrderItem
                    }, oAccountAssignment), "PurchaseOrderAccountAssignment_Type", ["PurchaseOrder", "PurchaseOrderItem", "AccountAssignmentNumber"]));
                });

                (oItem._PurchaseOrderItemNote || []).forEach(function (oItemNote) {
                    oPayload.item_notes.push(_copyTemplateExportProperties(Object.assign({
                        PurchaseOrder: sPurchaseOrder,
                        PurchaseOrderItem: sPurchaseOrderItem
                    }, oItemNote), "PurchaseOrderItemNote_Type", ["PurchaseOrder", "PurchaseOrderItem", "TextObjectType", "Language"]));
                });
            });

            (oPurchaseOrder._PurchaseOrderNote || []).forEach(function (oNote) {
                oPayload.po_notes.push(_copyTemplateExportProperties(Object.assign({
                    PurchaseOrder: sPurchaseOrder
                }, oNote), "PurchaseOrderNote_Type", ["PurchaseOrder", "TextObjectType", "Language"]));
            });
        });

        return oPayload;
    }

    function _exportPayloadRowsFromTemplateAsset(JSZip, oPayload, sFileName, sLanguage) {
        var sUrl = _templateAssetUrl();

        return Promise.all([
            fetchAvailableCustomFields().catch(function () {
                return [];
            }),
            fetch(sUrl, {
                method: "GET",
                credentials: "same-origin"
            })
        ]).then(function (aResults) {
            var aAvailableCustomFields = aResults[0];
            var oResponse = aResults[1];

            if (!oResponse.ok) {
                throw new Error("HTTP " + oResponse.status);
            }

            return oResponse.blob().then(function (oBlob) {
                return _arrayBufferFromBlob(oBlob).then(function (oBuffer) {
                    return _localizeTemplateZip(JSZip, oBuffer, sLanguage)
                        .then(function (oLocalizedBuffer) {
                            return _appendCustomFieldsToTemplateZip(JSZip, oLocalizedBuffer, aAvailableCustomFields, sLanguage);
                        })
                        .then(function (oTemplateResult) {
                            return _arrayBufferFromBlob(oTemplateResult.blob);
                        })
                        .then(function (oTemplateBuffer) {
                            return _downloadPayloadRowsFromTemplateZip(JSZip, oTemplateBuffer, oPayload || {}, sFileName || TEMPLATE_FILENAME);
                        });
                });
            });
        });
    }

    /**
     * Exports selected purchase orders into the official upload workbook shape,
     * using the active UI language for template labels where available.
     */
    function exportPurchaseOrdersAsTemplate(aPurchaseOrders, sFileName, sLanguage) {
        var oPayload = _templatePayloadFromPurchaseOrders(aPurchaseOrders || []);

        return _loadJsZipLibrary().then(function (JSZip) {
            return _exportPayloadRowsFromTemplateAsset(JSZip, oPayload, sFileName || "Selected_Purchase_Orders_Template.xlsx", sLanguage);
        });
    }

    function _arrayBufferFromBlob(oBlob) {
        if (oBlob.arrayBuffer) {
            return oBlob.arrayBuffer();
        }

        return new Promise(function (resolve, reject) {
            var oReader = new FileReader();

            oReader.onload = function (oEvent) {
                resolve(oEvent.target.result);
            };
            oReader.onerror = function () {
                reject(new Error("Could not read the template."));
            };
            oReader.readAsArrayBuffer(oBlob);
        });
    }

    function _downloadBlob(oBlob, sFileName) {
        var sBlobUrl = window.URL.createObjectURL(oBlob);
        var oLink = document.createElement("a");

        oLink.href = sBlobUrl;
        oLink.download = sFileName || TEMPLATE_FILENAME;
        oLink.style.display = "none";
        document.body.appendChild(oLink);
        oLink.click();
        setTimeout(function () {
            document.body.removeChild(oLink);
            window.URL.revokeObjectURL(sBlobUrl);
        }, 100);
    }

    function _escapeXml(sValue) {
        return _toTrimmedString(sValue)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&apos;");
    }

    function _columnIndexToName(iColumnIndex) {
        var sName = "";
        var iIndex = iColumnIndex;

        while (iIndex >= 0) {
            sName = String.fromCharCode((iIndex % 26) + 65) + sName;
            iIndex = Math.floor(iIndex / 26) - 1;
        }

        return sName;
    }

    function _columnNameToIndex(sColumnName) {
        return _toTrimmedString(sColumnName).toUpperCase().split("").reduce(function (iTotal, sChar) {
            return (iTotal * 26) + sChar.charCodeAt(0) - 64;
        }, 0) - 1;
    }

    function _cellColumnIndex(sCellRef) {
        var oMatch = /^([A-Z]+)/i.exec(_toTrimmedString(sCellRef));

        return oMatch ? _columnNameToIndex(oMatch[1]) : -1;
    }

    function _parseXml(sXml) {
        return new window.DOMParser().parseFromString(sXml, "application/xml");
    }

    function _serializeXml(oXml) {
        return new window.XMLSerializer().serializeToString(oXml);
    }

    function _directChildElementsByName(oNode, sLocalName) {
        return Array.prototype.filter.call(oNode ? oNode.childNodes : [], function (oChild) {
            return oChild.nodeType === 1 && oChild.localName === sLocalName;
        });
    }

    function _sharedStringsFromXml(sXml) {
        if (!sXml) {
            return [];
        }

        return Array.prototype.map.call(_parseXml(sXml).getElementsByTagNameNS("*", "si"), function (oSi) {
            return Array.prototype.map.call(oSi.getElementsByTagNameNS("*", "t"), function (oText) {
                return oText.textContent || "";
            }).join("");
        });
    }

    function _normalizeTemplateLanguage(sLanguage) {
        return _toTrimmedString(sLanguage).toLowerCase().split(/[-_]/)[0];
    }

    function _templateFileNameForLanguage(sLanguage) {
        return _normalizeTemplateLanguage(sLanguage) === "fr" ? TEMPLATE_FR_FILENAME : TEMPLATE_FILENAME;
    }

    function _templateFrenchTypeText(sText) {
        return sText
            .replace(/\bString\b/g, "Texte")
            .replace(/\bDecimal\b/g, "Nombre")
            .replace(/\bBoolean\b/g, "Booleen")
            .replace(/\bTimeOfDay\b/g, "Heure")
            .replace(/\bmax\b/g, "max");
    }

    function _templateFrenchHintText(sText) {
        return sText
            .replace(/^Text  \(same identifier across sheets, e\.g\. A or B\)$/g, "Texte  (meme identifiant entre les feuilles, ex. A ou B)")
            .replace(/^Text  \(max ([0-9]+) characters\)$/g, "Texte  (max $1 caracteres)")
            .replace(/^Text$/g, "Texte")
            .replace(/^Number  \(use \. for decimals\)$/g, "Nombre  (utilisez . pour les decimales)")
            .replace(/^Date  \(YYYY-MM-DD\)$/g, "Date  (YYYY-MM-DD)")
            .replace(/^Time  \(HH:MM:SS\)$/g, "Heure  (HH:MM:SS)")
            .replace(/^true  or  false$/g, "true  ou  false");
    }

    function _templateFrenchText(sText) {
        var sValue = _toTrimmedString(sText);
        var sMapped = TEMPLATE_FR_EXACT_TEXTS[sValue];
        var sPrefix = "";
        var sBase = sValue;

        if (sMapped) {
            return sMapped;
        }

        if (sValue.indexOf("\ud83d\udd11 ") === 0) {
            sPrefix = "\ud83d\udd11 ";
            sBase = sValue.slice(3);
        } else if (sValue.indexOf("* ") === 0) {
            sPrefix = "* ";
            sBase = sValue.slice(2);
        }

        if (TEMPLATE_FR_FIELD_LABELS[sBase]) {
            return sPrefix + TEMPLATE_FR_FIELD_LABELS[sBase];
        }

        if (sPrefix && TEMPLATE_FR_EXACT_TEXTS[sBase]) {
            return sPrefix + TEMPLATE_FR_EXACT_TEXTS[sBase];
        }

        if (/^\d+\s+fields$/.test(sValue)) {
            return sValue.replace("fields", "champs");
        }

        if (sValue.indexOf("UniversAP") === 0) {
            return sValue
                .replace("Purchase Order Header", "En-tete commande d'achat")
                .replace("Purchase Order Item", "Poste commande d'achat")
                .replace("Schedule Line", "Echeance")
                .replace("Account Assignment", "Imputation")
                .replace("PO Header Note", "Texte d'en-tete commande")
                .replace("PO Item Note", "Texte de poste commande")
                .replace("Supplier Address", "Adresse fournisseur")
                .replace("fields", "champs")
                .replace(/\s+\u00b7\s+/g, "  -  ");
        }

        if (sValue.indexOf("\ud83d\udd11 Blue = Key field") === 0) {
            return "\ud83d\udd11 Bleu = Champ cle (a renseigner sur chaque ligne)   * Ambre = Obligatoire   Blanc = Optionnel   Dates : YYYY-MM-DD   Booleens : true / false";
        }

        if (/^(String|Decimal|Boolean|Date|TimeOfDay)/.test(sValue)) {
            return _templateFrenchTypeText(sValue);
        }

        return _templateFrenchHintText(sValue);
    }

    function _templateTextForLanguage(sText, sLanguage) {
        var sValue = sText === undefined || sText === null ? "" : String(sText);
        var oMatch = /^(\s*)([\s\S]*?)(\s*)$/.exec(sValue);
        var sLeading = oMatch ? oMatch[1] : "";
        var sCore = oMatch ? oMatch[2] : sValue;
        var sTrailing = oMatch ? oMatch[3] : "";
        var sTranslated;

        if (_normalizeTemplateLanguage(sLanguage) !== "fr" || !sCore) {
            return sValue;
        }

        sTranslated = _templateFrenchText(sCore);
        return sTranslated && sTranslated !== sCore ? sLeading + sTranslated + sTrailing : sValue;
    }

    function _setSharedStringText(oXml, oSi, sValue) {
        var aChildren = Array.prototype.slice.call(oSi.childNodes);
        var oText = oXml.createElementNS(oSi.namespaceURI, "t");

        aChildren.forEach(function (oChild) {
            oSi.removeChild(oChild);
        });
        oText.textContent = sValue;
        oSi.appendChild(oText);
    }

    function _localizeSharedStringsXml(sXml, sLanguage) {
        var oXml;
        var bChanged = false;

        if (_normalizeTemplateLanguage(sLanguage) !== "fr" || !sXml) {
            return sXml;
        }

        oXml = _parseXml(sXml);
        Array.prototype.forEach.call(oXml.getElementsByTagNameNS("*", "si"), function (oSi) {
            var sCurrent = Array.prototype.map.call(oSi.getElementsByTagNameNS("*", "t"), function (oText) {
                return oText.textContent || "";
            }).join("");
            var sNext = _templateTextForLanguage(sCurrent, sLanguage);

            if (sNext && sNext !== sCurrent) {
                _setSharedStringText(oXml, oSi, sNext);
                bChanged = true;
            }
        });

        return bChanged ? _serializeXml(oXml) : sXml;
    }

    function _localizeWorksheetStringsXml(sXml, sLanguage) {
        var oXml;
        var bChanged = false;

        if (_normalizeTemplateLanguage(sLanguage) !== "fr" || !sXml) {
            return sXml;
        }

        oXml = _parseXml(sXml);
        Array.prototype.forEach.call(oXml.getElementsByTagNameNS("*", "c"), function (oCell) {
            var sType = oCell.getAttribute("t");
            var oTextNode;
            var sCurrent;
            var sNext;

            if (sType === "inlineStr") {
                oTextNode = oCell.getElementsByTagNameNS("*", "t")[0];
            } else if (sType === "str") {
                oTextNode = oCell.getElementsByTagNameNS("*", "v")[0];
            }

            if (!oTextNode) {
                return;
            }

            sCurrent = oTextNode.textContent || "";
            sNext = _templateTextForLanguage(sCurrent, sLanguage);

            if (sNext && sNext !== sCurrent) {
                oTextNode.textContent = sNext;
                bChanged = true;
            }
        });

        return bChanged ? _serializeXml(oXml) : sXml;
    }

    function _localizeWorkbookSheetNamesXml(sXml, sLanguage) {
        var oXml;
        var bChanged = false;

        if (_normalizeTemplateLanguage(sLanguage) !== "fr" || !sXml) {
            return sXml;
        }

        oXml = _parseXml(sXml);
        Array.prototype.forEach.call(oXml.getElementsByTagNameNS("*", "sheet"), function (oSheet) {
            var sName = oSheet.getAttribute("name");
            var sTranslated = TEMPLATE_FR_SHEET_NAMES[sName];

            if (sTranslated && sTranslated !== sName) {
                oSheet.setAttribute("name", sTranslated);
                bChanged = true;
            }
        });

        return bChanged ? _serializeXml(oXml) : sXml;
    }

    function _localizeTemplateZip(JSZip, oBuffer, sLanguage) {
        if (_normalizeTemplateLanguage(sLanguage) !== "fr") {
            return Promise.resolve(oBuffer);
        }

        return JSZip.loadAsync(oBuffer).then(function (oZip) {
            var oSharedStringsFile = oZip.file("xl/sharedStrings.xml");
            var oWorkbookFile = oZip.file("xl/workbook.xml");
            var oWorkbookRelsFile = oZip.file("xl/_rels/workbook.xml.rels");
            var aUpdates = [];

            if (oSharedStringsFile) {
                aUpdates.push(oSharedStringsFile.async("string").then(function (sXml) {
                    oZip.file("xl/sharedStrings.xml", _localizeSharedStringsXml(sXml, sLanguage));
                }));
            }

            if (oWorkbookFile) {
                aUpdates.push(oWorkbookFile.async("string").then(function (sXml) {
                    oZip.file("xl/workbook.xml", _localizeWorkbookSheetNamesXml(sXml, sLanguage));
                }));
            }

            if (oWorkbookFile && oWorkbookRelsFile) {
                aUpdates.push(Promise.all([
                    oWorkbookFile.async("string"),
                    oWorkbookRelsFile.async("string")
                ]).then(function (aXmlParts) {
                    var oSheetPathsByName = _worksheetPathsBySheetName(aXmlParts[0], aXmlParts[1]);

                    return Promise.all(Object.keys(oSheetPathsByName).map(function (sSheetName) {
                        var sPath = oSheetPathsByName[sSheetName];
                        var oSheetFile = sPath && oZip.file(sPath);

                        if (!oSheetFile) {
                            return Promise.resolve();
                        }

                        return oSheetFile.async("string").then(function (sXml) {
                            oZip.file(sPath, _localizeWorksheetStringsXml(sXml, sLanguage));
                        });
                    }));
                }));
            }

            if (!aUpdates.length) {
                return oBuffer;
            }

            return Promise.all(aUpdates).then(function () {
                return oZip.generateAsync({
                    type: "arraybuffer",
                    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                });
            });
        });
    }

    function _cellText(oCell, aSharedStrings) {
        var sType = oCell && oCell.getAttribute("t");
        var oValue;

        if (!oCell) {
            return "";
        }

        if (sType === "inlineStr") {
            oValue = oCell.getElementsByTagNameNS("*", "t")[0];
            return _toTrimmedString(oValue && oValue.textContent);
        }

        oValue = oCell.getElementsByTagNameNS("*", "v")[0];
        if (sType === "s") {
            return _toTrimmedString(aSharedStrings[Number(oValue && oValue.textContent)] || "");
        }

        return _toTrimmedString(oValue && oValue.textContent);
    }

    function _sheetXmlPathFromTarget(sTarget) {
        var sCleanTarget = _toTrimmedString(sTarget).replace(/^\/+/, "");

        if (!sCleanTarget) {
            return "";
        }

        if (sCleanTarget.indexOf("xl/") === 0) {
            return sCleanTarget;
        }

        return "xl/" + sCleanTarget;
    }

    function _worksheetPathsBySheetName(sWorkbookXml, sWorkbookRelsXml) {
        var oWorkbook = _parseXml(sWorkbookXml);
        var oRels = _parseXml(sWorkbookRelsXml);
        var oTargetsById = {};

        Array.prototype.forEach.call(oRels.getElementsByTagNameNS("*", "Relationship"), function (oRel) {
            oTargetsById[oRel.getAttribute("Id")] = _sheetXmlPathFromTarget(oRel.getAttribute("Target"));
        });

        return Array.prototype.reduce.call(oWorkbook.getElementsByTagNameNS("*", "sheet"), function (oMap, oSheet) {
            var sRelationshipId = oSheet.getAttribute("r:id") || oSheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
            var sSheetName = oSheet.getAttribute("name");

            if (sSheetName && oTargetsById[sRelationshipId]) {
                oMap[sSheetName] = oTargetsById[sRelationshipId];
            }

            return oMap;
        }, {});
    }

    function _ensureWorksheetRow(oXml, iRowNumber) {
        var oSheetData = oXml.getElementsByTagNameNS("*", "sheetData")[0];
        var aRows = Array.prototype.slice.call(oXml.getElementsByTagNameNS("*", "row"));
        var oExisting = aRows.find(function (oRow) {
            return Number(oRow.getAttribute("r")) === iRowNumber;
        });
        var oNextRow;
        var oRow;

        if (oExisting) {
            return oExisting;
        }

        oRow = oXml.createElementNS(oSheetData.namespaceURI, "row");
        oRow.setAttribute("r", String(iRowNumber));
        oNextRow = aRows.find(function (oCandidate) {
            return Number(oCandidate.getAttribute("r")) > iRowNumber;
        });

        if (oNextRow) {
            oSheetData.insertBefore(oRow, oNextRow);
        } else {
            oSheetData.appendChild(oRow);
        }

        return oRow;
    }

    function _worksheetMaxColumnIndex(oXml) {
        return Array.prototype.reduce.call(oXml.getElementsByTagNameNS("*", "c"), function (iMax, oCell) {
            return Math.max(iMax, _cellColumnIndex(oCell.getAttribute("r")));
        }, -1);
    }

    function _worksheetMaxRowNumber(oXml) {
        return Array.prototype.reduce.call(oXml.getElementsByTagNameNS("*", "row"), function (iMax, oRow) {
            return Math.max(iMax, Number(oRow.getAttribute("r")) || 0);
        }, 0);
    }

    function _rowMaxColumnIndex(oRow) {
        return _directChildElementsByName(oRow, "c").reduce(function (iMax, oCell) {
            return Math.max(iMax, _cellColumnIndex(oCell.getAttribute("r")));
        }, -1);
    }

    function _lastCellStyle(oRow) {
        var aCells = _directChildElementsByName(oRow, "c");
        var oLastCell = aCells.reverse().find(function (oCell) {
            return oCell.getAttribute("s");
        });

        return oLastCell ? oLastCell.getAttribute("s") : "";
    }

    function _backfillMissingRowStyles(oRow) {
        var sLastStyle = "";

        _directChildElementsByName(oRow, "c").forEach(function (oCell) {
            var sStyle = oCell.getAttribute("s");

            if (sStyle) {
                sLastStyle = sStyle;
            } else if (sLastStyle) {
                oCell.setAttribute("s", sLastStyle);
            }
        });
    }

    function _rowCellByColumnIndex(oRow, iColumnIndex) {
        return _directChildElementsByName(oRow, "c").find(function (oCell) {
            return _cellColumnIndex(oCell.getAttribute("r")) === iColumnIndex;
        });
    }

    function _insertBlankStyledCell(oXml, oRow, iColumnIndex, iRowNumber, sStyle) {
        var sCellRef = _columnIndexToName(iColumnIndex) + iRowNumber;
        var sStyleAttribute = sStyle ? ' s="' + _escapeXml(sStyle) + '"' : "";
        var oCellXml = _parseXml(
            '<c xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" r="' + sCellRef + '"' +
            sStyleAttribute + ' />'
        );
        var oCell = oXml.importNode(oCellXml.documentElement, true);
        var oNextCell = _directChildElementsByName(oRow, "c").find(function (oCandidate) {
            return _cellColumnIndex(oCandidate.getAttribute("r")) > iColumnIndex;
        });

        if (oNextCell) {
            oRow.insertBefore(oCell, oNextCell);
        } else {
            oRow.appendChild(oCell);
        }
    }

    function _ensureStyledRowThroughColumn(oXml, oRow, iRowNumber, iMaxColumnIndex) {
        var sLastStyle;
        var iColumnIndex;
        var oCell;
        var sStyle;

        if (iMaxColumnIndex < 0) {
            return;
        }

        _backfillMissingRowStyles(oRow);
        sLastStyle = _lastCellStyle(oRow);

        if (!sLastStyle) {
            return;
        }

        for (iColumnIndex = 0; iColumnIndex <= iMaxColumnIndex; iColumnIndex++) {
            oCell = _rowCellByColumnIndex(oRow, iColumnIndex);

            if (!oCell) {
                _insertBlankStyledCell(oXml, oRow, iColumnIndex, iRowNumber, sLastStyle);
                continue;
            }

            sStyle = oCell.getAttribute("s");
            if (sStyle) {
                sLastStyle = sStyle;
            } else {
                oCell.setAttribute("s", sLastStyle);
            }
        }
    }

    function _normalizeWorksheetHeaderBands(oXml, iMaxColumnIndex) {
        [1, 2, 3, 4, 5, 6, 7].forEach(function (iRowNumber) {
            _ensureStyledRowThroughColumn(oXml, _ensureWorksheetRow(oXml, iRowNumber), iRowNumber, iMaxColumnIndex);
        });
    }

    function _normalizeWorksheetFillRows(oXml, iMaxColumnIndex) {
        var iMaxRowNumber = _worksheetMaxRowNumber(oXml);
        var iRowNumber;
        var oRow;

        for (iRowNumber = 8; iRowNumber <= iMaxRowNumber; iRowNumber++) {
            oRow = Array.prototype.find.call(oXml.getElementsByTagNameNS("*", "row"), function (oCandidate) {
                return Number(oCandidate.getAttribute("r")) === iRowNumber;
            });

            if (oRow) {
                _ensureStyledRowThroughColumn(oXml, oRow, iRowNumber, iMaxColumnIndex);
            }
        }
    }

    function _normalizeWorksheetTemplateStyles(oXml, iMaxColumnIndex) {
        _normalizeWorksheetHeaderBands(oXml, iMaxColumnIndex);
        _normalizeWorksheetFillRows(oXml, iMaxColumnIndex);
    }

    function _customFieldLabel(oField, sLanguage) {
        var sLabel = oField.label || oField.odataName;

        return _templateTextForLanguage(sLabel, sLanguage);
    }

    function _customFieldTypeSummary(oField, sLanguage) {
        var sType = oField.valueType || "STRING";
        var aParts = [sType.charAt(0) + sType.slice(1).toLowerCase()];

        if (oField.maxLength) {
            aParts.push("max " + oField.maxLength);
        }

        if (oField.edmType) {
            aParts.push(oField.edmType);
        }

        return _templateTextForLanguage(aParts.join("  "), sLanguage);
    }

    function _customFieldInputHint(oField, sLanguage) {
        var sType = oField.valueType || "STRING";
        var aParts;

        if (sType === "DATE") {
            aParts = ["Date  (YYYY-MM-DD)"];
        } else if (sType === "BOOLEAN") {
            aParts = ["true  or  false"];
        } else if (sType === "NUMBER") {
            aParts = ["Number"];
        } else {
            aParts = [oField.maxLength ? "Text  (max " + oField.maxLength + " characters)" : "Text"];
        }

        return _templateTextForLanguage(aParts.join("  -  "), sLanguage);
    }

    function _customFieldColumnWidth(oField, sLanguage) {
        var iLongestText = [
            oField.odataName,
            _customFieldLabel(oField, sLanguage),
            _customFieldTypeSummary(oField, sLanguage),
            _customFieldInputHint(oField, sLanguage)
        ].reduce(function (iLongest, sText) {
            return Math.max(iLongest, _toTrimmedString(sText).length);
        }, 0);

        return Math.min(CUSTOM_FIELD_MAX_COLUMN_WIDTH, Math.max(CUSTOM_FIELD_MIN_COLUMN_WIDTH, Math.ceil(iLongestText * 0.9)));
    }

    function _labelRowStyle(oRow, aSharedStrings, bNullable) {
        var aCells = _directChildElementsByName(oRow, "c");
        var oPreferred = aCells.find(function (oCell) {
            var sText = _cellText(oCell, aSharedStrings);

            return !bNullable && oCell.getAttribute("s") && sText.indexOf("*") === 0;
        });

        return oPreferred ? oPreferred.getAttribute("s") : _lastCellStyle(oRow);
    }

    function _appendInlineStringCell(oXml, oRow, iColumnIndex, iRowNumber, sValue, sStyle) {
        var sCellRef = _columnIndexToName(iColumnIndex) + iRowNumber;
        var sStyleAttribute = sStyle ? ' s="' + _escapeXml(sStyle) + '"' : "";
        var oCellXml = _parseXml(
            '<c xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" r="' + sCellRef + '"' +
            sStyleAttribute + ' t="inlineStr"><is><t>' + _escapeXml(sValue) + '</t></is></c>'
        );
        var oCell = oXml.importNode(oCellXml.documentElement, true);

        oRow.appendChild(oCell);
    }

    function _ensureWorksheetColsNode(oXml) {
        var oWorksheet = oXml.documentElement;
        var oCols = oXml.getElementsByTagNameNS("*", "cols")[0];
        var oSheetData;
        var oSheetFormatPr;

        if (oCols) {
            return oCols;
        }

        oCols = oXml.createElementNS(oWorksheet.namespaceURI, "cols");
        oSheetData = oXml.getElementsByTagNameNS("*", "sheetData")[0];
        oSheetFormatPr = oXml.getElementsByTagNameNS("*", "sheetFormatPr")[0];

        if (oSheetData) {
            oWorksheet.insertBefore(oCols, oSheetData);
        } else if (oSheetFormatPr && oSheetFormatPr.nextSibling) {
            oWorksheet.insertBefore(oCols, oSheetFormatPr.nextSibling);
        } else {
            oWorksheet.appendChild(oCols);
        }

        return oCols;
    }

    function _setWorksheetColumnWidth(oXml, iColumnIndex, fWidth) {
        var iColumnNumber = iColumnIndex + 1;
        var oCols = _ensureWorksheetColsNode(oXml);
        var aColumns = _directChildElementsByName(oCols, "col");
        var oExisting = aColumns.find(function (oColumn) {
            var iMin = Number(oColumn.getAttribute("min")) || 0;
            var iMax = Number(oColumn.getAttribute("max")) || iMin;

            return iMin <= iColumnNumber && iColumnNumber <= iMax;
        });
        var oNextColumn;

        if (!oExisting) {
            oExisting = oXml.createElementNS(oCols.namespaceURI, "col");
            oExisting.setAttribute("min", String(iColumnNumber));
            oExisting.setAttribute("max", String(iColumnNumber));
            oNextColumn = aColumns.find(function (oColumn) {
                return Number(oColumn.getAttribute("min")) > iColumnNumber;
            });

            if (oNextColumn) {
                oCols.insertBefore(oExisting, oNextColumn);
            } else {
                oCols.appendChild(oExisting);
            }
        }

        oExisting.setAttribute("width", String(fWidth));
        oExisting.setAttribute("customWidth", "1");
    }

    function _updateWorksheetDimension(oXml, iMaxColumnIndex) {
        var oDimension = oXml.getElementsByTagNameNS("*", "dimension")[0];
        var sRef;
        var aParts;
        var sStart;
        var sEnd;
        var oEndMatch;

        if (!oDimension || iMaxColumnIndex < 0) {
            return;
        }

        sRef = oDimension.getAttribute("ref") || "A1";
        aParts = sRef.split(":");
        sStart = aParts[0] || "A1";
        sEnd = aParts[1] || sStart;
        oEndMatch = /^([A-Z]+)(\d+)$/i.exec(sEnd);

        if (oEndMatch) {
            sEnd = _columnIndexToName(Math.max(_columnNameToIndex(oEndMatch[1]), iMaxColumnIndex)) + oEndMatch[2];
            oDimension.setAttribute("ref", sStart + ":" + sEnd);
        }
    }

    function _appendCustomFieldColumnsToWorksheetXml(sSheetXml, aFields, aSharedStrings, sLanguage) {
        var oXml = _parseXml(sSheetXml);
        var iOriginalMaxColumn = _worksheetMaxColumnIndex(oXml);
        var oApiHeaderRow = _ensureWorksheetRow(oXml, 4);
        var oLabelHeaderRow = _ensureWorksheetRow(oXml, 5);
        var oTypeRow = _ensureWorksheetRow(oXml, 6);
        var oHintRow = _ensureWorksheetRow(oXml, 7);
        var oExistingHeaders = {};
        var iNextColumn = Math.max(
            _worksheetMaxColumnIndex(oXml),
            _rowMaxColumnIndex(oApiHeaderRow),
            _rowMaxColumnIndex(oLabelHeaderRow),
            _rowMaxColumnIndex(oTypeRow),
            _rowMaxColumnIndex(oHintRow)
        ) + 1;
        var sApiHeaderStyle;
        var sTypeStyle;
        var sHintStyle;
        var iAdded = 0;

        _normalizeWorksheetTemplateStyles(oXml, iOriginalMaxColumn);
        sApiHeaderStyle = _lastCellStyle(oApiHeaderRow);
        sTypeStyle = _lastCellStyle(oTypeRow);
        sHintStyle = _lastCellStyle(oHintRow);

        _directChildElementsByName(oApiHeaderRow, "c").forEach(function (oCell) {
            var sText = _cellText(oCell, aSharedStrings);

            if (sText) {
                oExistingHeaders[sText] = true;
            }
        });

        (aFields || []).forEach(function (oField) {
            if (!oField.odataName || oExistingHeaders[oField.odataName]) {
                return;
            }

            _appendInlineStringCell(oXml, oApiHeaderRow, iNextColumn, 4, oField.odataName, sApiHeaderStyle);
            _appendInlineStringCell(oXml, oLabelHeaderRow, iNextColumn, 5, _customFieldLabel(oField, sLanguage), _labelRowStyle(oLabelHeaderRow, aSharedStrings, oField.nullable));
            _appendInlineStringCell(oXml, oTypeRow, iNextColumn, 6, _customFieldTypeSummary(oField, sLanguage), sTypeStyle);
            _appendInlineStringCell(oXml, oHintRow, iNextColumn, 7, _customFieldInputHint(oField, sLanguage), sHintStyle);
            _setWorksheetColumnWidth(oXml, iNextColumn, _customFieldColumnWidth(oField, sLanguage));
            oExistingHeaders[oField.odataName] = true;
            iNextColumn++;
            iAdded++;
        });

        _normalizeWorksheetTemplateStyles(oXml, iNextColumn - 1);
        _updateWorksheetDimension(oXml, iNextColumn - 1);

        return {
            xml: _serializeXml(oXml),
            added: iAdded
        };
    }

    function _findWorkbookSheetName(oWorkbook, sTemplateSheet) {
        var sRequested = _toTrimmedString(sTemplateSheet);
        var sResolved = _canonicalTemplateSheetName(sRequested) || sRequested;

        if (oWorkbook.Sheets[sResolved]) {
            return sResolved;
        }

        return oWorkbook.SheetNames.find(function (sName) {
            var sCanonicalName = _canonicalTemplateSheetName(sName);

            return sName === sRequested ||
                sName.replace(/^\d+\s*-\s*/, "") === sRequested ||
                (sCanonicalName && sCanonicalName === sResolved);
        }) || "";
    }

    function _sheetCellStyleBefore(XLSX, oSheet, iRow, iColumn) {
        var iCurrentColumn;
        var oCell;

        for (iCurrentColumn = iColumn - 1; iCurrentColumn >= 0; iCurrentColumn--) {
            oCell = oSheet[XLSX.utils.encode_cell({
                r: iRow,
                c: iCurrentColumn
            })];

            if (oCell && oCell.s) {
                return oCell.s;
            }
        }

        return null;
    }

    function _backfillMissingSheetRowStyles(XLSX, oSheet, iRow, iLastColumn) {
        var iCurrentColumn;
        var vLastStyle = null;
        var oCell;

        for (iCurrentColumn = 0; iCurrentColumn <= iLastColumn; iCurrentColumn++) {
            oCell = oSheet[XLSX.utils.encode_cell({
                r: iRow,
                c: iCurrentColumn
            })];

            if (!oCell) {
                continue;
            }

            if (oCell.s) {
                vLastStyle = oCell.s;
            } else if (vLastStyle) {
                oCell.s = vLastStyle;
            }
        }
    }

    function _ensureStyledSheetRowThroughColumn(XLSX, oSheet, iRow, iLastColumn) {
        var iCurrentColumn;
        var vLastStyle = _sheetCellStyleBefore(XLSX, oSheet, iRow, iLastColumn + 1);
        var sAddress;
        var oCell;

        if (!vLastStyle) {
            return;
        }

        for (iCurrentColumn = 0; iCurrentColumn <= iLastColumn; iCurrentColumn++) {
            sAddress = XLSX.utils.encode_cell({
                r: iRow,
                c: iCurrentColumn
            });
            oCell = oSheet[sAddress];

            if (!oCell) {
                oSheet[sAddress] = {
                    t: "z",
                    s: vLastStyle
                };
                continue;
            }

            if (oCell.s) {
                vLastStyle = oCell.s;
            } else {
                oCell.s = vLastStyle;
            }
        }
    }

    function _normalizeSheetHeaderBands(XLSX, oSheet, iLastColumn) {
        [0, 1, 2, 3, 4, 5, 6].forEach(function (iRow) {
            _backfillMissingSheetRowStyles(XLSX, oSheet, iRow, iLastColumn);
            _ensureStyledSheetRowThroughColumn(XLSX, oSheet, iRow, iLastColumn);
        });
    }

    function _normalizeSheetFillRows(XLSX, oSheet, iLastColumn, iLastRow) {
        var iRow;

        for (iRow = 7; iRow <= iLastRow; iRow++) {
            _backfillMissingSheetRowStyles(XLSX, oSheet, iRow, iLastColumn);
            _ensureStyledSheetRowThroughColumn(XLSX, oSheet, iRow, iLastColumn);
        }
    }

    function _normalizeSheetTemplateStyles(XLSX, oSheet, oRange) {
        _normalizeSheetHeaderBands(XLSX, oSheet, oRange.e.c);
        _normalizeSheetFillRows(XLSX, oSheet, oRange.e.c, oRange.e.r);
    }

    function _setSheetColumnWidth(oSheet, iColumnIndex, fWidth) {
        if (!oSheet["!cols"]) {
            oSheet["!cols"] = [];
        }

        oSheet["!cols"][iColumnIndex] = Object.assign({}, oSheet["!cols"][iColumnIndex] || {}, {
            wch: fWidth
        });
    }

    function _appendCustomFieldColumnsToSheet(XLSX, oSheet, aFields, sLanguage) {
        var oRange;
        var iHeaderRow = 3;
        var iLabelRow = 4;
        var iTypeRow = 5;
        var iHintRow = 6;
        var iNextColumn;
        var oExistingHeaders = Object.create(null);

        if (!oSheet || !oSheet["!ref"]) {
            return 0;
        }

        oRange = XLSX.utils.decode_range(oSheet["!ref"]);
        _normalizeSheetTemplateStyles(XLSX, oSheet, oRange);

        for (iNextColumn = oRange.s.c; iNextColumn <= oRange.e.c; iNextColumn++) {
            var oHeaderCell = oSheet[XLSX.utils.encode_cell({
                r: iHeaderRow,
                c: iNextColumn
            })];
            var sHeader = _toTrimmedString(oHeaderCell && (oHeaderCell.w !== undefined ? oHeaderCell.w : oHeaderCell.v));

            if (sHeader) {
                oExistingHeaders[sHeader] = true;
            }
        }

        iNextColumn = oRange.e.c + 1;

        var iAddedColumns = (aFields || []).reduce(function (iAdded, oField) {
            var sHeaderAddress;
            var sLabelAddress;
            var sTypeAddress;
            var sHintAddress;
            var vPreviousHeaderStyle;
            var vPreviousLabelStyle;
            var vPreviousTypeStyle;
            var vPreviousHintStyle;
            var aCommentParts;

            if (!oField.odataName || oExistingHeaders[oField.odataName]) {
                return iAdded;
            }

            sHeaderAddress = XLSX.utils.encode_cell({
                r: iHeaderRow,
                c: iNextColumn
            });
            sLabelAddress = XLSX.utils.encode_cell({
                r: iLabelRow,
                c: iNextColumn
            });
            sTypeAddress = XLSX.utils.encode_cell({
                r: iTypeRow,
                c: iNextColumn
            });
            sHintAddress = XLSX.utils.encode_cell({
                r: iHintRow,
                c: iNextColumn
            });
            vPreviousHeaderStyle = _sheetCellStyleBefore(XLSX, oSheet, iHeaderRow, iNextColumn);
            vPreviousLabelStyle = _sheetCellStyleBefore(XLSX, oSheet, iLabelRow, iNextColumn);
            vPreviousTypeStyle = _sheetCellStyleBefore(XLSX, oSheet, iTypeRow, iNextColumn);
            vPreviousHintStyle = _sheetCellStyleBefore(XLSX, oSheet, iHintRow, iNextColumn);
            aCommentParts = [
                _customFieldLabel(oField, sLanguage) || oField.odataName,
                _templateTextForLanguage("Type: " + (oField.valueType || "STRING"), sLanguage),
                oField.maxLength ? _templateTextForLanguage("Max length: " + oField.maxLength, sLanguage) : ""
            ].filter(Boolean);

            oSheet[sHeaderAddress] = {
                t: "s",
                v: oField.odataName,
                c: [{
                    a: "SAP",
                    t: aCommentParts.join("\n")
                }]
            };
            if (vPreviousHeaderStyle) {
                oSheet[sHeaderAddress].s = vPreviousHeaderStyle;
            }
            oSheet[sLabelAddress] = {
                t: "s",
                v: _customFieldLabel(oField, sLanguage)
            };
            if (vPreviousLabelStyle) {
                oSheet[sLabelAddress].s = vPreviousLabelStyle;
            }
            oSheet[sTypeAddress] = {
                t: "s",
                v: _customFieldTypeSummary(oField, sLanguage)
            };
            if (vPreviousTypeStyle) {
                oSheet[sTypeAddress].s = vPreviousTypeStyle;
            }
            oSheet[sHintAddress] = {
                t: "s",
                v: _customFieldInputHint(oField, sLanguage)
            };
            if (vPreviousHintStyle) {
                oSheet[sHintAddress].s = vPreviousHintStyle;
            }
            _setSheetColumnWidth(oSheet, iNextColumn, _customFieldColumnWidth(oField, sLanguage));
            oExistingHeaders[oField.odataName] = true;
            oRange.e.c = Math.max(oRange.e.c, iNextColumn);
            iNextColumn++;
            return iAdded + 1;
        }, 0);

        _normalizeSheetTemplateStyles(XLSX, oSheet, oRange);
        oSheet["!ref"] = XLSX.utils.encode_range(oRange);
        return iAddedColumns;
    }

    function _appendCustomFieldsToTemplateWorkbook(XLSX, oWorkbook, aAvailableCustomFields, sLanguage) {
        var oFieldsBySheet = (aAvailableCustomFields || []).reduce(function (oMap, oField) {
            var sWorkbookSheetName = _findWorkbookSheetName(oWorkbook, oField.templateSheet);

            if (!sWorkbookSheetName) {
                return oMap;
            }

            if (!oMap[sWorkbookSheetName]) {
                oMap[sWorkbookSheetName] = [];
            }
            oMap[sWorkbookSheetName].push(oField);
            return oMap;
        }, {});

        return oWorkbook.SheetNames.reduce(function (iTotal, sSheetName) {
            var oSheet = oWorkbook.Sheets[sSheetName];
            var iAdded = _appendCustomFieldColumnsToSheet(XLSX, oSheet, oFieldsBySheet[sSheetName] || [], sLanguage);

            return iTotal + iAdded;
        }, 0);
    }

    function _appendCustomFieldsToTemplateZip(JSZip, oBuffer, aAvailableCustomFields, sLanguage) {
        return JSZip.loadAsync(oBuffer).then(function (oZip) {
            return Promise.all([
                oZip.file("xl/workbook.xml").async("string"),
                oZip.file("xl/_rels/workbook.xml.rels").async("string"),
                oZip.file("xl/sharedStrings.xml") ? oZip.file("xl/sharedStrings.xml").async("string") : Promise.resolve("")
            ]).then(function (aXmlParts) {
                var oSheetPathsByName = _worksheetPathsBySheetName(aXmlParts[0], aXmlParts[1]);
                var aSharedStrings = _sharedStringsFromXml(aXmlParts[2]);
                var oFieldsByPath = (aAvailableCustomFields || []).reduce(function (oMap, oField) {
                    var sWorkbookSheetName = Object.keys(oSheetPathsByName).find(function (sSheetName) {
                        return _templateSheetMatches(sSheetName, oField.templateSheet);
                    });
                    var sPath = sWorkbookSheetName && oSheetPathsByName[sWorkbookSheetName];

                    if (!sPath) {
                        return oMap;
                    }

                    if (!oMap[sPath]) {
                        oMap[sPath] = [];
                    }
                    oMap[sPath].push(oField);
                    return oMap;
                }, {});
                var aWorksheetPaths = Object.keys(oSheetPathsByName).reduce(function (aPaths, sSheetName) {
                    var sPath = oSheetPathsByName[sSheetName];

                    if (sPath && aPaths.indexOf(sPath) === -1) {
                        aPaths.push(sPath);
                    }

                    return aPaths;
                }, []);

                return Promise.all(aWorksheetPaths.map(function (sPath) {
                    return oZip.file(sPath).async("string").then(function (sSheetXml) {
                        var oResult = _appendCustomFieldColumnsToWorksheetXml(sSheetXml, oFieldsByPath[sPath] || [], aSharedStrings, sLanguage);

                        oZip.file(sPath, oResult.xml);
                        return oResult.added;
                    });
                })).then(function (aAddedCounts) {
                    var iAddedCustomFields = aAddedCounts.reduce(function (iTotal, iCount) {
                        return iTotal + iCount;
                    }, 0);

                    return oZip.generateAsync({
                        type: "blob",
                        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    }).then(function (oBlob) {
                        return {
                            blob: oBlob,
                            customFieldCount: iAddedCustomFields
                        };
                    });
                });
            });
        });
    }

    function _downloadStaticTemplateLink(sUrl, sFileName) {
        var oLink = document.createElement("a");

        oLink.href = sUrl;
        oLink.download = sFileName || TEMPLATE_FILENAME;
        oLink.target = "_blank";
        oLink.style.display = "none";
        document.body.appendChild(oLink);
        oLink.click();
        setTimeout(function () {
            document.body.removeChild(oLink);
        }, 100);
    }

    /**
     * Downloads the official empty upload template, selecting the localized
     * workbook variant when the active system language supports one.
     */
    function downloadTemplate(sLanguage) {
        var sUrl = _templateAssetUrl();
        var sFileName = _templateFileNameForLanguage(sLanguage);
        var aAvailableCustomFields = [];
        var sWarning = "";

        return fetchAvailableCustomFields()
            .then(function (aFields) {
                aAvailableCustomFields = aFields;
            })
            .catch(function () {
                sWarning = _uiText("customFieldsLoadWarning");
                aAvailableCustomFields = [];
            })
            .then(function () {
                return Promise.all([
                    _loadJsZipLibrary(),
                    fetch(sUrl, {
                        method: "GET",
                        credentials: "same-origin"
                    })
                ]);
            })
            .then(function (aResults) {
                var JSZip = aResults[0];
                var oResponse = aResults[1];

                if (!oResponse.ok) {
                    throw new Error("HTTP " + oResponse.status);
                }

                return oResponse.blob().then(function (oBlob) {
                    return _arrayBufferFromBlob(oBlob).then(function (oBuffer) {
                        return _localizeTemplateZip(JSZip, oBuffer, sLanguage).then(function (oLocalizedBuffer) {
                            return _appendCustomFieldsToTemplateZip(JSZip, oLocalizedBuffer, aAvailableCustomFields, sLanguage);
                        }).then(function (oResult) {
                            _downloadBlob(oResult.blob, sFileName);

                            return {
                                customFieldCount: oResult.customFieldCount,
                                availableCustomFieldCount: aAvailableCustomFields.length,
                                language: _normalizeTemplateLanguage(sLanguage) || "en",
                                fileName: sFileName,
                                warning: sWarning
                            };
                        });
                    });
                });
            })
            .catch(function (oError) {
                _downloadStaticTemplateLink(sUrl, sFileName);
                return {
                    customFieldCount: 0,
                    availableCustomFieldCount: 0,
                    language: _normalizeTemplateLanguage(sLanguage) || "en",
                    fileName: sFileName,
                    warning: sWarning || _uiText("customFieldColumnsWarning")
                };
            });
    }

    function readLocalBulkEditHistory() {
        var sRaw;
        var aRecords;

        try {
            sRaw = window.localStorage.getItem(BULK_HISTORY_STORAGE_KEY);
            aRecords = sRaw ? JSON.parse(sRaw) : [];
        } catch (oError) {
            aRecords = [];
        }

        return Array.isArray(aRecords) ? aRecords : [];
    }

    /**
     * Stores bulk-edit history locally so the History page can show recent
     * changes even when the backend history endpoint has no matching rows yet.
     */
    function appendBulkEditHistory(oRecord) {
        var aRecords = readLocalBulkEditHistory();

        if (!oRecord) {
            return;
        }

        aRecords.unshift(oRecord);
        aRecords = aRecords.slice(0, 100);

        try {
            window.localStorage.setItem(BULK_HISTORY_STORAGE_KEY, JSON.stringify(aRecords));
        } catch (oError) {
            // Audit history should not block a successful SAP update.
        }
    }

    /**
     * Stores upload fallback history locally. Backend history wins later when a
     * row with the same identity is available.
     */
    function appendUploadHistory(oUploadResult, sFileName) {
        var aRecords = readLocalBulkEditHistory();
        var sSessionId = (oUploadResult && oUploadResult.localHistorySessionId) || "local-upload-" + Date.now();
        var sTimestamp = new Date().toISOString();
        var aResults = (oUploadResult && oUploadResult.results) || [];

        if (aRecords.some(function (oRecord) {
            return oRecord && oRecord.sessionId === sSessionId;
        })) {
            return;
        }

        if (oUploadResult) {
            oUploadResult.localHistorySessionId = sSessionId;
        }

        aResults.forEach(function (oRow, iIndex) {
            var sMessage = _getReadableHistoryMessage(oRow);

            aRecords.unshift({
                sessionId: sSessionId,
                resultNo: String(iIndex + 1),
                timestamp: sTimestamp,
                uploadedBy: "Current user",
                fileName: sFileName || "",
                totalProcessed: oUploadResult.totalProcessed || aResults.length,
                totalSuccess: oUploadResult.totalSuccess || 0,
                totalErrors: oUploadResult.totalErrors || 0,
                purchaseOrderInput: oRow.poInput || "",
                purchaseOrderResult: oRow.poCreated || "",
                action: oRow.action || "",
                success: !!oRow.success,
                localHistoryKind: "uploadFallback",
                userMessage: sMessage,
                message: sMessage,
                sourceEntity: oRow.sourceEntity || "",
                sourceField: oRow.sourceField || "",
                sourceSheet: oRow.sourceSheet || "",
                sourceLine: oRow.sourceLine || "",
                sourceItem: oRow.sourceItem || "",
                changes: oRow.changes || "",
                changeDetails: oRow.changeDetails || "",
                changedFields: oRow.changedFields || "",
                changeEntries: oRow.changeEntries || ""
            });
        });

        aRecords = aRecords.slice(0, 100);

        try {
            window.localStorage.setItem(BULK_HISTORY_STORAGE_KEY, JSON.stringify(aRecords));
        } catch (oError) {
            // Local history fallback should not block the completed upload.
        }
    }

    function _normalizeHistorySessions(aSessions) {
        return (aSessions || []).map(HistoryFormatter.normalizeHistoryRecord).sort(function (oLeft, oRight) {
            return (oRight.timestampSort || 0) - (oLeft.timestampSort || 0);
        }).map(function (oSession, iIndex) {
            oSession.sessionKey = encodeURIComponent([
                oSession.sessionId || "session",
                oSession.resultNo || String(iIndex),
                oSession.timestampRaw || oSession.timestamp || "",
                oSession.action || "",
                oSession.purchaseOrderInput || "",
                oSession.purchaseOrderResult || ""
            ].join("|"));
            return oSession;
        });
    }

    function _getHistoryRows(oData) {
        var vRows;
        var aKeys = [
            "sessions",
            "results",
            "history",
            "entries",
            "value",
            "d"
        ];
        var i;
        var sKey;

        function fnCanonical(sValue) {
            return String(sValue || "").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
        }

        function fnLooksLikeHistoryRows(aRows) {
            var oFirst = aRows && aRows[0];

            if (!Array.isArray(aRows)) {
                return false;
            }

            if (!aRows.length) {
                return false;
            }

            return !!(oFirst && typeof oFirst === "object" && Object.keys(oFirst).some(function (sRowKey) {
                return [
                    "sessionid",
                    "resultno",
                    "sessiontimestamp",
                    "uploadedby",
                    "filename",
                    "purchaseorderinput",
                    "purchaseorderresult",
                    "changes"
                ].indexOf(fnCanonical(sRowKey)) > -1;
            }));
        }

        if (Array.isArray(oData)) {
            return oData;
        }

        if (!oData || typeof oData !== "object") {
            return [];
        }

        for (i = 0; i < aKeys.length; i++) {
            sKey = Object.keys(oData).find(function (sCandidate) {
                return sCandidate.toLowerCase() === aKeys[i];
            });

            if (!sKey) {
                continue;
            }

            vRows = oData[sKey];

            if (Array.isArray(vRows) && (!vRows.length || fnLooksLikeHistoryRows(vRows))) {
                return vRows;
            }

            if (vRows && typeof vRows === "object") {
                if (Array.isArray(vRows.results)) {
                    return vRows.results;
                }

                vRows = _getHistoryRows(vRows);
                if (vRows.length) {
                    return vRows;
                }
            }
        }

        sKey = Object.keys(oData).find(function (sCandidate) {
            return fnLooksLikeHistoryRows(oData[sCandidate]);
        });

        if (sKey) {
            return oData[sKey];
        }

        for (i = 0; i < Object.keys(oData).length; i++) {
            vRows = oData[Object.keys(oData)[i]];
            if (vRows && typeof vRows === "object" && !Array.isArray(vRows)) {
                vRows = _getHistoryRows(vRows);
                if (vRows.length) {
                    return vRows;
                }
            }
        }

        return [];
    }

    function _isLocalUploadFallback(oRow) {
        return oRow && (
            oRow.localHistoryKind === "uploadFallback" ||
            String(oRow.sessionId || oRow.session_id || "").indexOf("local-upload-") === 0
        );
    }

    function _historyMatchValue(oRow, aKeys) {
        var i;
        var vValue;

        for (i = 0; i < aKeys.length; i++) {
            vValue = oRow && oRow[aKeys[i]];

            if (vValue !== undefined && vValue !== null && String(vValue).trim()) {
                return String(vValue).trim();
            }
        }

        return "";
    }

    function _historyIdentity(oRow) {
        return [
            _historyMatchValue(oRow, ["fileName", "filename", "file_name"]),
            _historyMatchValue(oRow, ["action"]).toUpperCase(),
            _historyMatchValue(oRow, ["purchaseOrderResult", "purchaseorderresult", "purchase_order_result"]),
            _historyMatchValue(oRow, ["purchaseOrderInput", "purchaseorderinput", "purchase_order_input"])
        ].join("|");
    }

    function _mergeBackendAndLocalHistory(aBackendRows, aLocalRows) {
        var oBackendIdentities = (aBackendRows || []).reduce(function (oLookup, oRow) {
            var sKey = _historyIdentity(oRow);

            if (sKey.replace(/\|/g, "")) {
                oLookup[sKey] = true;
            }

            return oLookup;
        }, {});

        return (aBackendRows || []).concat((aLocalRows || []).filter(function (oRow) {
            if (!_isLocalUploadFallback(oRow)) {
                return true;
            }

            return !oBackendIdentities[_historyIdentity(oRow)];
        }));
    }

    /**
     * Loads history from the backend, merges local fallback rows, and returns
     * normalized session summaries with success/error counters.
     */
    function fetchHistory() {
        return performJsonRequest(buildServiceUrl(), {
            method: "GET"
        }).then(function (oRequestResult) {
            var oData = oRequestResult.data || {};
            var aBackendRows = _getHistoryRows(oData);
            var aLocalRows = readLocalBulkEditHistory();

            window.__lastHistoryFetch = {
                backendRowCount: aBackendRows.length,
                localRowCount: aLocalRows.length,
                raw: oData
            };

            return {
                sessions: _normalizeHistorySessions(_mergeBackendAndLocalHistory(aBackendRows, aLocalRows))
            };
        }).catch(function (oError) {
            var aLocalSessions = readLocalBulkEditHistory();

            window.__lastHistoryFetch = {
                error: oError && (oError.message || String(oError)),
                localRowCount: aLocalSessions.length
            };

            if (!aLocalSessions.length) {
                throw oError;
            }

            return {
                sessions: _normalizeHistorySessions(aLocalSessions)
            };
        }).then(function (oResult) {
            return {
                sessions: oResult.sessions,
                successCount: oResult.sessions.filter(function (oItem) {
                    return oItem.success;
                }).length,
                failureCount: oResult.sessions.filter(function (oItem) {
                    return !oItem.success;
                }).length
            };
        });
    }

    return {
        downloadTemplate: downloadTemplate,
        parseFile: parseFile,
        fetchAvailableCustomFields: fetchAvailableCustomFields,
        normalizeValue: normalizeValue,
        hasChanged: hasChanged,
        canonicalizeItemRow: canonicalizeItemRow,
        addDirtyFlags: addDirtyFlags,
        addChangeFlags: addChangeFlags,
        addHeaderChangeFlags: addHeaderChangeFlags,
        addItemChangeFlags: addItemChangeFlags,
        buildPayloadWithChangeFlags: buildPayloadWithChangeFlags,
        buildPayloadWithCustomFields: buildPayloadWithCustomFields,
        uploadPurchaseOrders: uploadPurchaseOrders,
        fetchHistory: fetchHistory,
        appendBulkEditHistory: appendBulkEditHistory,
        appendUploadHistory: appendUploadHistory,
        exportFailedRowsAsTemplate: exportFailedRowsAsTemplate,
        exportPurchaseOrdersAsTemplate: exportPurchaseOrdersAsTemplate,
        serviceConfig: SERVICE_CONFIG,
        setServiceConfig: setServiceConfig,
        buildServiceUrl: buildServiceUrl
    };
});
