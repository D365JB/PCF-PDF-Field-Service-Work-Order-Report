/*
*This is auto generated from the ControlManifest.Input.xml file
*/

// Define IInputs and IOutputs Type. They should match with ControlManifest.
export interface IInputs {
    hostValue: ComponentFramework.PropertyTypes.StringProperty;
    fieldsCsv: ComponentFramework.PropertyTypes.StringProperty;
    layoutJson: ComponentFramework.PropertyTypes.StringProperty;
    brandingJson: ComponentFramework.PropertyTypes.StringProperty;
    signatureFieldMapJson: ComponentFramework.PropertyTypes.StringProperty;
    fileNamePattern: ComponentFramework.PropertyTypes.StringProperty;
    exportButtonLabel: ComponentFramework.PropertyTypes.StringProperty;
    templateTableLogicalName: ComponentFramework.PropertyTypes.StringProperty;
    templateId: ComponentFramework.PropertyTypes.StringProperty;
    uiMode: ComponentFramework.PropertyTypes.StringProperty;
    configJson: ComponentFramework.PropertyTypes.StringProperty;
}
export interface IOutputs {
    hostValue?: string;
}
