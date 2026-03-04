export interface SignatureFieldMap {
    [placeholderKey: string]: string;
}

export interface BrandingConfig {
    primaryColor?: string;
    secondaryColor?: string;
    logoDataUrl?: string;
    logoPosition?: "left" | "right";
    logoWidth?: number;
    logoHeight?: number;
    fontSize?: number;
}

export interface LayoutRow {
    label: string;
    field: string;
    type?: "text" | "datetime" | "number" | "signature";
    align?: "left" | "center" | "right";
}

export interface LayoutSection {
    title: string;
    rows: LayoutRow[];
}

export interface PdfLayoutTemplate {
    title?: string;
    subtitle?: string;
    sections: LayoutSection[];
    footerText?: string;
}

export interface TemplateRecord {
    id?: string;
    name?: string;
    layoutJson?: string;
    brandingJson?: string;
    fileNamePattern?: string;
    logoDataUrl?: string;
}

export interface TemplateSummary {
    id: string;
    name: string;
}

export interface ResolvedPdfConfig {
    layout: PdfLayoutTemplate;
    branding: BrandingConfig;
    signatureMap: SignatureFieldMap;
    fileNamePattern: string;
}