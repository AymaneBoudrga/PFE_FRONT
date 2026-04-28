export type CustomFieldEntity = "HEADER" | "ITEM";

export type CustomFieldValueType = "STRING" | "NUMBER" | "BOOLEAN" | "DATE";

export type AvailableCustomField = {
    entity: CustomFieldEntity;
    odataName: string;
    label: string;
    edmType?: string;
    valueType: CustomFieldValueType;
    templateSheet: string;
    nullable?: boolean;
    maxLength?: string;
};

export type SelectedCustomField = {
    entity: CustomFieldEntity;
    id: string;
    purchaseOrder: string;
    purchaseOrderItem: string;
    odataName: string;
    value: string;
    valueType: CustomFieldValueType;
};
