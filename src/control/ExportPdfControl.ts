import { IInputs, IOutputs } from "../generated/ManifestTypes";
import { DataverseService } from "../services/dataverseService";
import { PdfService } from "../services/pdfService";
import {
    BrandingConfig,
    LayoutRow,
    PdfLayoutTemplate,
    ResolvedPdfConfig,
    SignatureFieldMap,
    TemplateSummary,
    TemplateRecord
} from "../types";

const DEFAULT_LAYOUT: PdfLayoutTemplate = {
    title: "Field Service Export",
    subtitle: "Record Summary",
    sections: [
        {
            title: "Details",
            rows: []
        }
    ],
    footerText: "Generated {{now}}"
};

const DEFAULT_BRANDING: BrandingConfig = {
    primaryColor: "#005A9C",
    secondaryColor: "#333333"
};

export class ExportPdfControlView {
    private container!: HTMLDivElement;
    private builderPanel!: HTMLDivElement;
    private templateRow!: HTMLDivElement;
    private templateSelect!: HTMLSelectElement;
    private refreshTemplatesButton!: HTMLButtonElement;
    private duplicateTemplateButton!: HTMLButtonElement;
    private button!: HTMLButtonElement;
    private previewButton!: HTMLButtonElement;
    private saveButton!: HTMLButtonElement;
    private status!: HTMLDivElement;
    private rowsList!: HTMLDivElement;

    private titleInput!: HTMLInputElement;
    private subtitleInput!: HTMLInputElement;
    private footerInput!: HTMLInputElement;
    private fileNameInput!: HTMLInputElement;
    private primaryColorInput!: HTMLInputElement;
    private secondaryColorInput!: HTMLInputElement;
    private logoInput!: HTMLTextAreaElement;
    private signatureMapInput!: HTMLTextAreaElement;
    private configJsonInput!: HTMLTextAreaElement;
    private applyConfigJsonButton!: HTMLButtonElement;
    private copyConfigJsonButton!: HTMLButtonElement;

    private rowSectionInput!: HTMLSelectElement;
    private rowLabelInput!: HTMLInputElement;
    private rowFieldInput!: HTMLSelectElement;
    private rowTypeInput!: HTMLSelectElement;
    private rowAlignInput!: HTMLSelectElement;
    private addRowButton!: HTMLButtonElement;

    private onDownloadClick?: () => void;
    private onPreviewClick?: () => void;
    private onSaveClick?: () => void;
    private onRefreshTemplatesClick?: () => void;
    private onTemplateChange?: () => void;
    private onDuplicateTemplateClick?: () => void;
    private onAddRowClick?: () => void;
    private onApplyConfigJsonClick?: () => void;
    private onCopyConfigJsonClick?: () => void;

    private dataverseService: DataverseService;
    private pdfService: PdfService;
    private context!: ComponentFramework.Context<IInputs>;

    private builderLayout: PdfLayoutTemplate = JSON.parse(JSON.stringify(DEFAULT_LAYOUT)) as PdfLayoutTemplate;
    private availableFields: string[] = [];
    private templates: TemplateSummary[] = [];
    private selectedTemplateId = "";
    private builderInitialized = false;
    private builderInitializing = false;
    private templatesLoading = false;

    constructor() {
        this.dataverseService = new DataverseService();
        this.pdfService = new PdfService();
    }

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void,
        state: ComponentFramework.Dictionary,
        container: HTMLDivElement
    ): void {
        this.context = context;
        this.container = container;

        this.container.style.width = "100%";
        this.container.style.minHeight = "420px";
        this.container.style.boxSizing = "border-box";

        this.container.classList.add("pdf-export-root");

        this.builderPanel = document.createElement("div");
        this.builderPanel.classList.add("pdf-builder-panel");
        this.container.appendChild(this.builderPanel);

        this.buildBuilderUi();

        const actionsContainer = document.createElement("div");
        actionsContainer.classList.add("pdf-export-actions");

        this.button = document.createElement("button");
        this.button.classList.add("pdf-export-button");
        this.onDownloadClick = () => {
            void this.onActionClicked("download");
        };
        this.button.addEventListener("click", this.onDownloadClick);
        actionsContainer.appendChild(this.button);

        this.previewButton = document.createElement("button");
        this.previewButton.classList.add("pdf-export-button", "pdf-export-preview-button");
        this.onPreviewClick = () => {
            void this.onActionClicked("preview");
        };
        this.previewButton.addEventListener("click", this.onPreviewClick);
        actionsContainer.appendChild(this.previewButton);

        this.saveButton = document.createElement("button");
        this.saveButton.classList.add("pdf-export-button", "pdf-save-button");
        this.onSaveClick = () => {
            void this.onSaveLayoutClicked();
        };
        this.saveButton.addEventListener("click", this.onSaveClick);
        actionsContainer.appendChild(this.saveButton);

        this.status = document.createElement("div");
        this.status.classList.add("pdf-export-status");

        this.container.appendChild(actionsContainer);
        this.container.appendChild(this.status);

        this.render();
    }

    public updateView(context: ComponentFramework.Context<IInputs>): void {
        this.context = context;
        this.render();
    }

    public getOutputs(): IOutputs {
        return {};
    }

    public destroy(): void {
        if (this.onDownloadClick) {
            this.button.removeEventListener("click", this.onDownloadClick);
        }

        if (this.onPreviewClick) {
            this.previewButton.removeEventListener("click", this.onPreviewClick);
        }

        if (this.onSaveClick) {
            this.saveButton.removeEventListener("click", this.onSaveClick);
        }

        if (this.onRefreshTemplatesClick) {
            this.refreshTemplatesButton.removeEventListener("click", this.onRefreshTemplatesClick);
        }

        if (this.onTemplateChange) {
            this.templateSelect.removeEventListener("change", this.onTemplateChange);
        }

        if (this.onDuplicateTemplateClick) {
            this.duplicateTemplateButton.removeEventListener("click", this.onDuplicateTemplateClick);
        }

        if (this.onApplyConfigJsonClick) {
            this.applyConfigJsonButton.removeEventListener("click", this.onApplyConfigJsonClick);
        }

        if (this.onCopyConfigJsonClick) {
            this.copyConfigJsonButton.removeEventListener("click", this.onCopyConfigJsonClick);
        }

        if (this.onAddRowClick) {
            this.addRowButton.removeEventListener("click", this.onAddRowClick);
        }
    }

    private render(): void {
        const uiMode = this.getUiMode();
        const hasTemplateTable = this.hasTemplateTableConfigured();
        const label = this.getParamValue("exportButtonLabel").trim() || (uiMode === "launch" ? "Generate PDF" : "Export PDF");
        this.button.textContent = label;
        this.previewButton.textContent = "Preview PDF";
        this.saveButton.textContent = "Save Layout";
        this.availableFields = this.parseCsv(this.getParamValue("fieldsCsv"));
        this.renderFieldOptions();

        this.builderPanel.style.display = uiMode === "builder" ? "block" : "none";
        this.previewButton.style.display = uiMode === "builder" ? "inline-block" : "none";
        this.saveButton.style.display = uiMode === "builder" && hasTemplateTable ? "inline-block" : "none";
        this.templateRow.style.display = uiMode === "builder" && hasTemplateTable ? "grid" : "none";
        this.container.style.minHeight = uiMode === "builder" ? "420px" : "120px";

        if (uiMode === "builder" && !this.builderInitialized && !this.builderInitializing) {
            void this.initializeBuilderFromConfig();
        }

        if (uiMode === "builder" && hasTemplateTable && !this.templatesLoading && this.templates.length === 0) {
            void this.loadTemplates();
        }

        if (!this.status.textContent) {
            this.status.textContent = "Ready";
        }
    }

    private async onActionClicked(mode: "download" | "preview"): Promise<void> {
        try {
            const uiMode = this.getUiMode();
            const effectiveMode = uiMode === "launch" ? "download" : mode;
            this.setStatus(mode === "preview" ? "Preparing preview..." : "Preparing export...");

            if (uiMode === "builder" && !this.builderInitialized && !this.builderInitializing) {
                await this.initializeBuilderFromConfig();
            }

            const config = uiMode === "builder" ? this.getBuilderConfig() : await this.resolveConfig();
            const fields = this.collectAllFields(config);
            const record = await this.dataverseService.getCurrentRecord(this.context, fields);

            const fileNamePattern = this.resolveTokens(config.fileNamePattern, record);
            const request = {
                fileName: this.sanitizeFileName(fileNamePattern),
                layout: this.withResolvedLayoutTokens(config.layout, record),
                branding: config.branding,
                record,
                signatureMap: config.signatureMap
            };

            if (effectiveMode === "preview") {
                this.pdfService.previewPdf(request);
                this.setStatus("Preview opened in a new tab.");
            } else {
                this.pdfService.exportPdf(request);
                this.setStatus("PDF exported.");
            }
        } catch (error) {
            this.setStatus(`Export failed: ${this.asErrorMessage(error)}`);
        }
    }

    private async onSaveLayoutClicked(): Promise<void> {
        try {
            if (!this.builderInitialized && !this.builderInitializing) {
                await this.initializeBuilderFromConfig();
            }

            const config = this.getBuilderConfig();
            const brandingPayload = {
                ...config.branding,
                signatureMap: config.signatureMap
            };

            await this.dataverseService.saveTemplateRecord(this.context, {
                layoutJson: JSON.stringify(config.layout, null, 2),
                brandingJson: JSON.stringify(brandingPayload, null, 2),
                fileNamePattern: config.fileNamePattern,
                logoDataUrl: config.branding.logoDataUrl
            }, this.selectedTemplateId);

            this.setStatus("Layout saved to template record.");
        } catch (error) {
            this.setStatus(`Save failed: ${this.asErrorMessage(error)}`);
        }
    }

    private async loadTemplates(forceRefresh = false): Promise<void> {
        if (this.templatesLoading) {
            return;
        }

        this.templatesLoading = true;
        try {
            const rows = await this.dataverseService.listTemplateRecords(this.context);
            this.templates = rows;
            this.renderTemplateOptions();

            if (forceRefresh) {
                this.setStatus(`Loaded ${rows.length} template(s).`);
            }
        } catch (error) {
            this.setStatus(`Template load failed: ${this.asErrorMessage(error)}`);
        } finally {
            this.templatesLoading = false;
        }
    }

    private renderTemplateOptions(): void {
        if (!this.templateSelect) {
            return;
        }

        const currentValue = this.selectedTemplateId || this.templateSelect.value || "";
        this.templateSelect.innerHTML = "";

        const defaultOption = document.createElement("option");
        defaultOption.value = "";
        defaultOption.textContent = "Default (form properties)";
        this.templateSelect.appendChild(defaultOption);

        this.templates.forEach((template) => {
            const option = document.createElement("option");
            option.value = template.id;
            option.textContent = template.name;
            this.templateSelect.appendChild(option);
        });

        const fallbackFromProperty = this.getParamValue("templateId").replace(/[{}]/g, "").trim();
        const nextValue = currentValue || fallbackFromProperty;
        if (nextValue && this.templates.some((template) => template.id === nextValue)) {
            this.templateSelect.value = nextValue;
            this.selectedTemplateId = nextValue;
        }
    }

    private async onTemplateSelected(): Promise<void> {
        const selectedId = (this.templateSelect.value || "").trim();
        this.selectedTemplateId = selectedId;

        this.builderInitialized = false;
        await this.initializeBuilderFromConfig();
        this.setStatus(selectedId ? "Template loaded." : "Using form properties.");
    }

    private async onDuplicateTemplateClicked(): Promise<void> {
        try {
            const selectedId = (this.templateSelect.value || this.selectedTemplateId || "").trim();
            if (!selectedId) {
                this.setStatus("Select a template first, then click Duplicate Template.");
                return;
            }

            const selectedName = this.templates.find((template) => template.id === selectedId)?.name || "Template";
            const newName = window.prompt("New template name", `${selectedName} (Copy)`);
            if (!newName || !newName.trim()) {
                this.setStatus("Duplicate canceled.");
                return;
            }

            this.setStatus("Duplicating template...");
            const newId = await this.dataverseService.duplicateTemplateRecord(this.context, selectedId, newName.trim());
            await this.loadTemplates(true);

            if (newId && this.templates.some((template) => template.id === newId)) {
                this.templateSelect.value = newId;
                this.selectedTemplateId = newId;
                await this.onTemplateSelected();
            }

            this.setStatus("Template duplicated and loaded.");
        } catch (error) {
            this.setStatus(`Duplicate failed: ${this.asErrorMessage(error)}`);
        }
    }

    private buildBuilderUi(): void {
        this.builderPanel.appendChild(this.createSectionHeading("Template"));

        this.templateRow = document.createElement("div");
        this.templateRow.classList.add("pdf-template-row");

        this.templateSelect = document.createElement("select");
        this.templateSelect.innerHTML = "<option value=\"\">Default (form properties)</option>";
        this.onTemplateChange = () => {
            void this.onTemplateSelected();
        };
        this.templateSelect.addEventListener("change", this.onTemplateChange);

        this.refreshTemplatesButton = document.createElement("button");
        this.refreshTemplatesButton.classList.add("pdf-export-button", "pdf-refresh-button");
        this.refreshTemplatesButton.textContent = "Refresh Templates";
        this.onRefreshTemplatesClick = () => {
            void this.loadTemplates(true);
        };
        this.refreshTemplatesButton.addEventListener("click", this.onRefreshTemplatesClick);

        this.duplicateTemplateButton = document.createElement("button");
        this.duplicateTemplateButton.classList.add("pdf-export-button", "pdf-duplicate-button");
        this.duplicateTemplateButton.textContent = "Duplicate Template";
        this.onDuplicateTemplateClick = () => {
            void this.onDuplicateTemplateClicked();
        };
        this.duplicateTemplateButton.addEventListener("click", this.onDuplicateTemplateClick);

        this.templateRow.appendChild(this.wrapField("Template", this.templateSelect));
        this.templateRow.appendChild(this.wrapField("", this.refreshTemplatesButton));
        this.templateRow.appendChild(this.wrapField("", this.duplicateTemplateButton));
        this.builderPanel.appendChild(this.templateRow);

        this.builderPanel.appendChild(this.createSectionHeading("Layout & Branding"));

        const brandingGrid = document.createElement("div");
        brandingGrid.classList.add("pdf-builder-grid");

        this.titleInput = this.createInput("text", "PDF Title");
        this.subtitleInput = this.createInput("text", "Subtitle");
        this.footerInput = this.createInput("text", "Footer Text");
        this.fileNameInput = this.createInput("text", "File Name Pattern");
        this.primaryColorInput = this.createInput("color", "Primary Color") as HTMLInputElement;
        this.secondaryColorInput = this.createInput("color", "Secondary Color") as HTMLInputElement;

        this.logoInput = document.createElement("textarea");
        this.logoInput.rows = 3;
        this.logoInput.placeholder = "Logo Data URL (data:image/png;base64,...)";

        this.signatureMapInput = document.createElement("textarea");
        this.signatureMapInput.rows = 3;
        this.signatureMapInput.placeholder = '{"techSignature":"new_techniciansignature"}';

        brandingGrid.appendChild(this.wrapField("Title", this.titleInput));
        brandingGrid.appendChild(this.wrapField("Subtitle", this.subtitleInput));
        brandingGrid.appendChild(this.wrapField("Footer", this.footerInput));
        brandingGrid.appendChild(this.wrapField("File Name", this.fileNameInput));
        brandingGrid.appendChild(this.wrapField("Primary Color", this.primaryColorInput));
        brandingGrid.appendChild(this.wrapField("Secondary Color", this.secondaryColorInput));
        brandingGrid.appendChild(this.wrapField("Logo Data URL", this.logoInput));
        brandingGrid.appendChild(this.wrapField("Signature Map JSON", this.signatureMapInput));

        this.builderPanel.appendChild(brandingGrid);

        this.builderPanel.appendChild(this.createSectionHeading("One-JSON Config (No Table)"));
        const configJsonPanel = document.createElement("div");
        configJsonPanel.classList.add("pdf-config-panel");

        this.configJsonInput = document.createElement("textarea");
        this.configJsonInput.rows = 8;
        this.configJsonInput.placeholder = "Paste config JSON here, then click Apply Config JSON.";

        this.applyConfigJsonButton = document.createElement("button");
        this.applyConfigJsonButton.classList.add("pdf-export-button", "pdf-config-button");
        this.applyConfigJsonButton.textContent = "Apply Config JSON";
        this.onApplyConfigJsonClick = () => {
            this.applyConfigJsonFromEditor();
        };
        this.applyConfigJsonButton.addEventListener("click", this.onApplyConfigJsonClick);

        this.copyConfigJsonButton = document.createElement("button");
        this.copyConfigJsonButton.classList.add("pdf-export-button", "pdf-config-button");
        this.copyConfigJsonButton.textContent = "Copy Current Config JSON";
        this.onCopyConfigJsonClick = () => {
            void this.copyCurrentConfigJson();
        };
        this.copyConfigJsonButton.addEventListener("click", this.onCopyConfigJsonClick);

        const configActions = document.createElement("div");
        configActions.classList.add("pdf-config-actions");
        configActions.appendChild(this.applyConfigJsonButton);
        configActions.appendChild(this.copyConfigJsonButton);

        configJsonPanel.appendChild(this.configJsonInput);
        configJsonPanel.appendChild(configActions);
        this.builderPanel.appendChild(configJsonPanel);

        this.builderPanel.appendChild(this.createSectionHeading("Field Layout"));
        const rowComposer = document.createElement("div");
        rowComposer.classList.add("pdf-row-composer");

        this.rowSectionInput = document.createElement("select");
        this.rowSectionInput.innerHTML = "<option value=\"Details\">Details</option><option value=\"Signatures\">Signatures</option>";

        this.rowLabelInput = this.createInput("text", "Label");
        this.rowFieldInput = document.createElement("select");
        this.rowTypeInput = document.createElement("select");
        this.rowTypeInput.innerHTML =
            "<option value=\"text\">Text</option><option value=\"datetime\">Date/Time</option><option value=\"number\">Number</option><option value=\"signature\">Signature</option>";
        this.rowAlignInput = document.createElement("select");
        this.rowAlignInput.innerHTML =
            "<option value=\"left\">Left</option><option value=\"center\">Center</option><option value=\"right\">Right</option>";

        this.addRowButton = document.createElement("button");
        this.addRowButton.classList.add("pdf-export-button", "pdf-add-row-button");
        this.addRowButton.textContent = "Add Field";
        this.onAddRowClick = () => {
            this.addRowFromComposer();
        };
        this.addRowButton.addEventListener("click", this.onAddRowClick);

        rowComposer.appendChild(this.wrapField("Section", this.rowSectionInput));
        rowComposer.appendChild(this.wrapField("Label", this.rowLabelInput));
        rowComposer.appendChild(this.wrapField("Field", this.rowFieldInput));
        rowComposer.appendChild(this.wrapField("Type", this.rowTypeInput));
        rowComposer.appendChild(this.wrapField("Align", this.rowAlignInput));
        rowComposer.appendChild(this.wrapField("", this.addRowButton));

        this.builderPanel.appendChild(rowComposer);

        this.rowsList = document.createElement("div");
        this.rowsList.classList.add("pdf-rows-list");
        this.builderPanel.appendChild(this.rowsList);
    }

    private createSectionHeading(text: string): HTMLHeadingElement {
        const heading = document.createElement("h4");
        heading.classList.add("pdf-builder-heading");
        heading.textContent = text;
        return heading;
    }

    private createInput(type: string, placeholder: string): HTMLInputElement {
        const input = document.createElement("input");
        input.type = type;
        input.placeholder = placeholder;
        return input;
    }

    private wrapField(label: string, element: HTMLElement): HTMLDivElement {
        const wrapper = document.createElement("div");
        wrapper.classList.add("pdf-field-wrapper");
        if (label) {
            const labelEl = document.createElement("label");
            labelEl.textContent = label;
            wrapper.appendChild(labelEl);
        }

        wrapper.appendChild(element);
        return wrapper;
    }

    private renderFieldOptions(): void {
        if (!this.rowFieldInput) {
            return;
        }

        const existingSelection = this.rowFieldInput.value;
        this.rowFieldInput.innerHTML = "";

        if (this.availableFields.length === 0) {
            this.rowFieldInput.innerHTML = "<option value=\"\">No fields in fieldsCsv</option>";
            return;
        }

        for (const field of this.availableFields) {
            const option = document.createElement("option");
            option.value = field;
            option.textContent = field;
            this.rowFieldInput.appendChild(option);
        }

        if (existingSelection && this.availableFields.includes(existingSelection)) {
            this.rowFieldInput.value = existingSelection;
        }
    }

    private async initializeBuilderFromConfig(): Promise<void> {
        this.builderInitializing = true;
        try {
            const config = await this.resolveConfig();
            this.applyConfigToBuilder(config);

            this.builderInitialized = true;
            this.renderRows();
        } finally {
            this.builderInitializing = false;
        }
    }

    private addRowFromComposer(): void {
        const field = this.rowFieldInput.value;
        if (!field) {
            this.setStatus("Set fieldsCsv first so the field dropdown can be populated.");
            return;
        }

        const sectionName = this.rowSectionInput.value || "Details";
        const label = this.rowLabelInput.value.trim() || field;
        const row: LayoutRow = {
            label,
            field,
            type: (this.rowTypeInput.value as LayoutRow["type"]) || "text",
            align: (this.rowAlignInput.value as LayoutRow["align"]) || "left"
        };

        const section = this.getOrCreateSection(sectionName);
        section.rows.push(row);

        this.rowLabelInput.value = "";
        this.renderRows();
        this.refreshConfigJsonEditor();
        this.setStatus("Field added to layout.");
    }

    private getOrCreateSection(name: string): { title: string; rows: LayoutRow[] } {
        let section = this.builderLayout.sections.find((candidate) => candidate.title === name);
        if (!section) {
            section = { title: name, rows: [] };
            this.builderLayout.sections.push(section);
        }

        return section;
    }

    private renderRows(): void {
        this.rowsList.innerHTML = "";

        let hasRows = false;
        for (const section of this.builderLayout.sections) {
            if (!section.rows || section.rows.length === 0) {
                continue;
            }

            hasRows = true;
            const sectionBlock = document.createElement("div");
            sectionBlock.classList.add("pdf-rows-section");

            const title = document.createElement("div");
            title.classList.add("pdf-rows-section-title");
            title.textContent = section.title;
            sectionBlock.appendChild(title);

            section.rows.forEach((row, rowIndex) => {
                const rowEl = document.createElement("div");
                rowEl.classList.add("pdf-row-item");

                const text = document.createElement("span");
                text.textContent = `${row.label} (${row.field}) • ${row.type || "text"} • ${row.align || "left"}`;
                rowEl.appendChild(text);

                const upBtn = document.createElement("button");
                upBtn.classList.add("pdf-row-action");
                upBtn.textContent = "↑";
                upBtn.addEventListener("click", () => this.moveRow(section.title, rowIndex, -1));
                rowEl.appendChild(upBtn);

                const downBtn = document.createElement("button");
                downBtn.classList.add("pdf-row-action");
                downBtn.textContent = "↓";
                downBtn.addEventListener("click", () => this.moveRow(section.title, rowIndex, 1));
                rowEl.appendChild(downBtn);

                const removeBtn = document.createElement("button");
                removeBtn.classList.add("pdf-row-action", "pdf-row-remove");
                removeBtn.textContent = "Remove";
                removeBtn.addEventListener("click", () => this.removeRow(section.title, rowIndex));
                rowEl.appendChild(removeBtn);

                sectionBlock.appendChild(rowEl);
            });

            this.rowsList.appendChild(sectionBlock);
        }

        if (!hasRows) {
            const empty = document.createElement("div");
            empty.classList.add("pdf-rows-empty");
            empty.textContent = "No fields added yet. Use the dropdowns above and click Add Field.";
            this.rowsList.appendChild(empty);
        }
    }

    private moveRow(sectionTitle: string, rowIndex: number, direction: -1 | 1): void {
        const section = this.builderLayout.sections.find((candidate) => candidate.title === sectionTitle);
        if (!section) {
            return;
        }

        const newIndex = rowIndex + direction;
        if (newIndex < 0 || newIndex >= section.rows.length) {
            return;
        }

        const [row] = section.rows.splice(rowIndex, 1);
        section.rows.splice(newIndex, 0, row);
        this.renderRows();
        this.refreshConfigJsonEditor();
    }

    private removeRow(sectionTitle: string, rowIndex: number): void {
        const section = this.builderLayout.sections.find((candidate) => candidate.title === sectionTitle);
        if (!section) {
            return;
        }

        section.rows.splice(rowIndex, 1);
        this.renderRows();
        this.refreshConfigJsonEditor();
    }

    private getBuilderConfig(): ResolvedPdfConfig {
        const signatureMap = this.parseJson<SignatureFieldMap>(this.signatureMapInput.value, {});
        const layout: PdfLayoutTemplate = {
            title: this.titleInput.value.trim() || "Field Service Export",
            subtitle: this.subtitleInput.value.trim() || "",
            footerText: this.footerInput.value.trim() || "",
            sections: this.builderLayout.sections.filter((section) => section.rows && section.rows.length > 0)
        };

        const branding: BrandingConfig = {
            primaryColor: this.primaryColorInput.value,
            secondaryColor: this.secondaryColorInput.value,
            logoDataUrl: this.logoInput.value.trim() || undefined
        };

        return {
            layout,
            branding,
            signatureMap,
            fileNamePattern: this.fileNameInput.value.trim() || "FieldService-{{msdyn_name}}.pdf"
        };
    }

    private applyConfigToBuilder(config: ResolvedPdfConfig): void {
        this.builderLayout = this.cloneLayout(config.layout);
        this.titleInput.value = config.layout.title || "";
        this.subtitleInput.value = config.layout.subtitle || "";
        this.footerInput.value = config.layout.footerText || "";
        this.fileNameInput.value = config.fileNamePattern;
        this.primaryColorInput.value = this.ensureColor(config.branding.primaryColor, "#005a9c");
        this.secondaryColorInput.value = this.ensureColor(config.branding.secondaryColor, "#333333");
        this.logoInput.value = config.branding.logoDataUrl || "";
        this.signatureMapInput.value = JSON.stringify(config.signatureMap, null, 2);
        this.refreshConfigJsonEditor();
    }

    private applyConfigJsonFromEditor(): void {
        const raw = this.configJsonInput.value?.trim();
        if (!raw) {
            this.setStatus("Paste config JSON first.");
            return;
        }

        let parsed: {
            layout?: PdfLayoutTemplate;
            branding?: BrandingConfig;
            signatureMap?: SignatureFieldMap;
            fileNamePattern?: string;
            fieldsCsv?: string;
        };

        try {
            parsed = JSON.parse(raw) as {
                layout?: PdfLayoutTemplate;
                branding?: BrandingConfig;
                signatureMap?: SignatureFieldMap;
                fileNamePattern?: string;
                fieldsCsv?: string;
            };
        } catch {
            this.setStatus("Invalid config JSON.");
            return;
        }

        const current = this.getBuilderConfig();
        const merged: ResolvedPdfConfig = {
            layout: parsed.layout
                ? {
                    ...current.layout,
                    ...parsed.layout,
                    sections: parsed.layout.sections ?? current.layout.sections
                }
                : current.layout,
            branding: parsed.branding ? { ...current.branding, ...parsed.branding } : current.branding,
            signatureMap: parsed.signatureMap ? { ...current.signatureMap, ...parsed.signatureMap } : current.signatureMap,
            fileNamePattern: parsed.fileNamePattern || current.fileNamePattern
        };

        this.applyConfigToBuilder(merged);
        if (parsed.fieldsCsv && parsed.fieldsCsv.trim()) {
            this.availableFields = this.parseCsv(parsed.fieldsCsv);
            this.renderFieldOptions();
        }

        this.renderRows();
        this.setStatus("Config JSON applied.");
    }

    private async copyCurrentConfigJson(): Promise<void> {
        const text = this.buildSingleConfigJson(this.getBuilderConfig());
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                window.prompt("Copy configuration JSON", text);
            }

            this.setStatus("Config JSON copied.");
        } catch {
            window.prompt("Copy configuration JSON", text);
            this.setStatus("Config JSON ready to copy.");
        }
    }

    private refreshConfigJsonEditor(): void {
        if (!this.configJsonInput) {
            return;
        }

        this.configJsonInput.value = this.buildSingleConfigJson(this.getBuilderConfig());
    }

    private buildSingleConfigJson(config: ResolvedPdfConfig): string {
        return JSON.stringify(
            {
                fieldsCsv: this.getParamValue("fieldsCsv"),
                fileNamePattern: config.fileNamePattern,
                layout: config.layout,
                branding: config.branding,
                signatureMap: config.signatureMap
            },
            null,
            2
        );
    }

    private async resolveConfig(): Promise<ResolvedPdfConfig> {
        const template = await this.dataverseService.getTemplateRecord(this.context, this.selectedTemplateId);
        const jsonConfig = this.parseJson<{
            layout?: PdfLayoutTemplate;
            branding?: BrandingConfig;
            signatureMap?: SignatureFieldMap;
            fileNamePattern?: string;
        }>(this.getParamValue("configJson"), {});

        const baseLayout = this.resolveLayout(template);
        const layout = jsonConfig.layout
            ? {
                ...baseLayout,
                ...jsonConfig.layout,
                sections: jsonConfig.layout.sections ?? baseLayout.sections
            }
            : baseLayout;

        const baseBranding = this.resolveBranding(template);
        const branding = jsonConfig.branding ? { ...baseBranding, ...jsonConfig.branding } : baseBranding;

        const signatureMap = {
            ...this.resolveTemplateSignatureMap(template),
            ...this.parseJson<SignatureFieldMap>(this.getParamValue("signatureFieldMapJson"), {}),
            ...(jsonConfig.signatureMap || {})
        };

        const fileNamePattern =
            jsonConfig.fileNamePattern ||
            template?.fileNamePattern ||
            this.getParamValue("fileNamePattern") ||
            "FieldService-{{msdyn_name}}.pdf";

        this.ensureLayoutHasRows(layout);

        return {
            layout,
            branding,
            signatureMap,
            fileNamePattern
        };
    }

    private resolveTemplateSignatureMap(template?: TemplateRecord): SignatureFieldMap {
        if (!template?.brandingJson) {
            return {};
        }

        const parsed = this.parseJson<Record<string, unknown>>(template.brandingJson, {});
        const value = parsed["signatureMap"];

        if (typeof value === "object" && value !== null) {
            return value as SignatureFieldMap;
        }

        return {};
    }

    private resolveLayout(template?: TemplateRecord): PdfLayoutTemplate {
        const raw = template?.layoutJson || this.getParamValue("layoutJson");
        const parsed = this.parseJson<PdfLayoutTemplate>(raw, this.cloneLayout(DEFAULT_LAYOUT));

        if (!parsed.sections || parsed.sections.length === 0) {
            parsed.sections = [...DEFAULT_LAYOUT.sections];
        }

        return parsed;
    }

    private resolveBranding(template?: TemplateRecord): BrandingConfig {
        const fromProperty = this.parseJson<BrandingConfig>(this.getParamValue("brandingJson"), {});
        const fromTemplate = this.parseJson<BrandingConfig>(template?.brandingJson, {});

        return {
            ...DEFAULT_BRANDING,
            ...fromProperty,
            ...fromTemplate,
            logoDataUrl: template?.logoDataUrl || fromTemplate.logoDataUrl || fromProperty.logoDataUrl
        };
    }

    private ensureLayoutHasRows(layout: PdfLayoutTemplate): void {
        const hasRows = layout.sections.some((section) => section.rows && section.rows.length > 0);
        if (hasRows) {
            return;
        }

        const fieldFallback = this.parseCsv(this.getParamValue("fieldsCsv"));
        if (fieldFallback.length === 0) {
            return;
        }

        layout.sections = [
            {
                title: "Details",
                rows: fieldFallback.map((field) => ({
                    label: field,
                    field,
                    type: "text",
                    align: "left"
                }))
            }
        ];
    }

    private collectAllFields(config: ResolvedPdfConfig): string[] {
        const fields = new Set<string>();
        const csvFields = this.parseCsv(this.getParamValue("fieldsCsv"));

        csvFields.forEach((field) => fields.add(field));

        for (const section of config.layout.sections) {
            for (const row of section.rows) {
                if (row.type === "signature") {
                    const mapped = config.signatureMap[row.field] || row.field;
                    fields.add(mapped);
                } else {
                    fields.add(row.field);
                }
            }
        }

        return Array.from(fields);
    }

    private withResolvedLayoutTokens(layout: PdfLayoutTemplate, record: Record<string, unknown>): PdfLayoutTemplate {
        return {
            ...layout,
            title: this.resolveTokens(layout.title || "Field Service Export", record),
            subtitle: this.resolveTokens(layout.subtitle || "", record),
            footerText: this.resolveTokens(layout.footerText || "", record)
        };
    }

    private resolveTokens(template: string, record: Record<string, unknown>): string {
        return template.replace(/\{\{(.*?)\}\}/g, (_token, keyRaw: string) => {
            const key = keyRaw.trim();
            if (key === "now") {
                return new Date().toLocaleString();
            }

            const formatted = record[`${key}@OData.Community.Display.V1.FormattedValue`];
            if (formatted !== undefined && formatted !== null) {
                return String(formatted);
            }

            const value = record[key];
            return value === undefined || value === null ? "" : String(value);
        });
    }

    private sanitizeFileName(fileName: string): string {
        const safe = fileName.replace(/[<>:"/\\|?*]+/g, "-").trim();
        if (!safe) {
            return "field-service-export.pdf";
        }

        return safe.toLowerCase().endsWith(".pdf") ? safe : `${safe}.pdf`;
    }

    private parseCsv(value?: string | null): string[] {
        return (value || "")
            .split(",")
            .map((part) => part.trim())
            .filter((part) => part.length > 0);
    }

    private parseJson<T>(value: string | undefined | null, fallback: T): T {
        if (!value || !value.trim()) {
            return fallback;
        }

        try {
            return JSON.parse(value) as T;
        } catch {
            return fallback;
        }
    }

    private cloneLayout(layout: PdfLayoutTemplate): PdfLayoutTemplate {
        return JSON.parse(JSON.stringify(layout)) as PdfLayoutTemplate;
    }

    private ensureColor(value: string | undefined, fallback: string): string {
        if (!value) {
            return fallback;
        }

        const normalized = value.trim();
        const isHex = /^#([0-9a-fA-F]{6})$/.test(normalized);
        return isHex ? normalized : fallback;
    }

    private asErrorMessage(error: unknown): string {
        if (error instanceof Error) {
            return error.message;
        }

        if (typeof error === "string" && error.trim().length > 0) {
            return error;
        }

        if (typeof error === "object" && error !== null) {
            const candidate = error as {
                message?: unknown;
                error?: { message?: unknown };
                details?: { message?: unknown };
                responseText?: unknown;
                statusText?: unknown;
            };

            const nestedMessage =
                candidate.message ??
                candidate.error?.message ??
                candidate.details?.message ??
                candidate.responseText ??
                candidate.statusText;

            if (typeof nestedMessage === "string" && nestedMessage.trim().length > 0) {
                return nestedMessage;
            }

            try {
                return JSON.stringify(error);
            } catch {
                // Fall through to default string conversion.
            }
        }

        return String(error);
    }

    private setStatus(message: string): void {
        this.status.textContent = message;
    }

    private getParamValue(name: keyof IInputs): string {
        const param = (this.context.parameters as unknown as Record<string, { raw?: unknown }>)[name as string];
        if (!param || param.raw === null || param.raw === undefined) {
            return "";
        }

        return String(param.raw);
    }

    private getUiMode(): "launch" | "builder" {
        const rawMode = this.getParamValue("uiMode").trim().toLowerCase();
        return rawMode === "builder" ? "builder" : "launch";
    }

    private hasTemplateTableConfigured(): boolean {
        return this.getParamValue("templateTableLogicalName").trim().length > 0;
    }
}