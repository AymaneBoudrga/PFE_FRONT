export type AvailableCustomField = {
    entity: "HEADER" | "ITEM";
    odataName: string;
    label: string;
    edmType?: string;
    valueType: "STRING" | "NUMBER" | "BOOLEAN" | "DATE";
    nullable?: boolean;
    maxLength?: string;
};

export type SelectedCustomField = {
    entity: "HEADER" | "ITEM";
    id: string;
    purchaseOrder: string;
    purchaseOrderItem: string;
    odataName: string;
    value: string;
    valueType: "STRING" | "NUMBER" | "BOOLEAN" | "DATE";
};
