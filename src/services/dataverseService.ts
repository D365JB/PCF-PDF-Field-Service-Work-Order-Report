import { IInputs } from "../generated/ManifestTypes";
import { TemplateRecord, TemplateSummary } from "../types";

const DEFAULT_TEMPLATE_COLUMNS = {
    layoutJson: "new_layoutjson",
    brandingJson: "new_brandingjson",
    fileNamePattern: "new_filenamepattern",
    logoDataUrl: "new_logodataurl"
};

const NAME_COLUMNS = ["new_name", "name", "msdyn_name"];

export class DataverseService {
    public async getCurrentRecord(
        context: ComponentFramework.Context<IInputs>,
        fields: string[]
    ): Promise<Record<string, unknown>> {
        const page = (context as ComponentFramework.Context<IInputs> & {
            page?: {
                entityTypeName?: string;
                entityId?: string;
            };
        }).page;

        const entityName = page?.entityTypeName;
        const recordId = this.cleanGuid(page?.entityId);

        if (!entityName || !recordId) {
            throw new Error("The control must run on an existing Dataverse record.");
        }

        const uniqueFields = Array.from(new Set(fields.filter((field) => !!field)));
        const split = this.splitRequestedFields(uniqueFields);

        let record = await this.retrieveRecordWithRetry(
            context,
            entityName,
            recordId,
            split.primaryFields
        );

        if (split.bookingFields.length > 0 && entityName === "msdyn_workorder") {
            const booking = await this.retrieveLatestBookingWithRetry(context, recordId, split.bookingFields);
            if (booking) {
                this.appendBookingFieldsToRecord(record, booking, split.bookingFields);
            }
        }

        if (entityName === "msdyn_workorder") {
            await this.appendReportSections(context, recordId, record);
        }

        return record;
    }

    public async getTemplateRecord(
        context: ComponentFramework.Context<IInputs>,
        templateIdOverride?: string
    ): Promise<TemplateRecord | undefined> {
        const tableName = context.parameters.templateTableLogicalName.raw?.trim();
        const templateId = this.cleanGuid(templateIdOverride || context.parameters.templateId.raw);

        if (!tableName || !templateId) {
            return undefined;
        }

        const columns = Object.values(DEFAULT_TEMPLATE_COLUMNS).join(",");
        const template = await context.webAPI.retrieveRecord(tableName, templateId, `?$select=${columns}`);

        return {
            id: templateId,
            layoutJson: this.asString(template[DEFAULT_TEMPLATE_COLUMNS.layoutJson]),
            brandingJson: this.asString(template[DEFAULT_TEMPLATE_COLUMNS.brandingJson]),
            fileNamePattern: this.asString(template[DEFAULT_TEMPLATE_COLUMNS.fileNamePattern]),
            logoDataUrl: this.asString(template[DEFAULT_TEMPLATE_COLUMNS.logoDataUrl])
        };
    }

    public async listTemplateRecords(context: ComponentFramework.Context<IInputs>): Promise<TemplateSummary[]> {
        const tableName = context.parameters.templateTableLogicalName.raw?.trim();
        if (!tableName) {
            return [];
        }

        const result = await context.webAPI.retrieveMultipleRecords(tableName, "?$top=50");
        return result.entities
            .map((entity) => {
                const id = this.extractId(entity);
                if (!id) {
                    return undefined;
                }

                return {
                    id,
                    name: this.extractName(entity) || id
                };
            })
            .filter((item): item is TemplateSummary => !!item)
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    public async duplicateTemplateRecord(
        context: ComponentFramework.Context<IInputs>,
        sourceTemplateId: string,
        newTemplateName: string
    ): Promise<string> {
        const tableName = context.parameters.templateTableLogicalName.raw?.trim();
        const sourceId = this.cleanGuid(sourceTemplateId);

        if (!tableName || !sourceId) {
            throw new Error("Select a template and set templateTableLogicalName before duplicating.");
        }

        const select = [
            ...Object.values(DEFAULT_TEMPLATE_COLUMNS),
            ...NAME_COLUMNS
        ].join(",");

        const source = await context.webAPI.retrieveRecord(tableName, sourceId, `?$select=${select}`);

        const payload: Record<string, unknown> = {
            [DEFAULT_TEMPLATE_COLUMNS.layoutJson]: source[DEFAULT_TEMPLATE_COLUMNS.layoutJson] ?? null,
            [DEFAULT_TEMPLATE_COLUMNS.brandingJson]: source[DEFAULT_TEMPLATE_COLUMNS.brandingJson] ?? null,
            [DEFAULT_TEMPLATE_COLUMNS.fileNamePattern]: source[DEFAULT_TEMPLATE_COLUMNS.fileNamePattern] ?? null,
            [DEFAULT_TEMPLATE_COLUMNS.logoDataUrl]: source[DEFAULT_TEMPLATE_COLUMNS.logoDataUrl] ?? null
        };

        const nameColumn = NAME_COLUMNS.find((column) => typeof source[column] === "string");
        if (nameColumn) {
            payload[nameColumn] = newTemplateName;
        }

        const created = await context.webAPI.createRecord(tableName, payload);
        return this.cleanGuid((created as { id?: string }).id);
    }

    public async saveTemplateRecord(
        context: ComponentFramework.Context<IInputs>,
        template: TemplateRecord,
        templateIdOverride?: string
    ): Promise<void> {
        const tableName = context.parameters.templateTableLogicalName.raw?.trim();
        const templateId = this.cleanGuid(templateIdOverride || context.parameters.templateId.raw);

        if (!tableName || !templateId) {
            throw new Error("To save, set templateTableLogicalName and templateId control properties.");
        }

        const payload: Record<string, unknown> = {
            [DEFAULT_TEMPLATE_COLUMNS.layoutJson]: template.layoutJson ?? null,
            [DEFAULT_TEMPLATE_COLUMNS.brandingJson]: template.brandingJson ?? null,
            [DEFAULT_TEMPLATE_COLUMNS.fileNamePattern]: template.fileNamePattern ?? null,
            [DEFAULT_TEMPLATE_COLUMNS.logoDataUrl]: template.logoDataUrl ?? null
        };

        await context.webAPI.updateRecord(tableName, templateId, payload);
    }

    private cleanGuid(value?: string | null): string {
        return (value ?? "").replace(/[{}]/g, "").trim();
    }

    private extractId(entity: Record<string, unknown>): string | undefined {
        for (const [key, value] of Object.entries(entity)) {
            if (!key.toLowerCase().endsWith("id")) {
                continue;
            }

            if (typeof value === "string" && this.looksLikeGuid(value)) {
                return this.cleanGuid(value);
            }
        }

        return undefined;
    }

    private extractName(entity: Record<string, unknown>): string | undefined {
        const candidateKeys = ["name", "new_name", "msdyn_name"];
        for (const key of candidateKeys) {
            const value = entity[key];
            if (typeof value === "string" && value.trim()) {
                return value;
            }
        }

        for (const [key, value] of Object.entries(entity)) {
            if (typeof value === "string" && key.toLowerCase().includes("name") && value.trim()) {
                return value;
            }
        }

        return undefined;
    }

    private looksLikeGuid(value: string): boolean {
        return /^[{(]?[0-9a-fA-F-]{36}[)}]?$/.test(value.trim());
    }

    private splitRequestedFields(fields: string[]): { primaryFields: string[]; bookingFields: string[]; reportFields: string[] } {
        const primaryFields: string[] = [];
        const bookingFields: string[] = [];
        const reportFields: string[] = [];

        for (const rawField of fields) {
            const field = rawField.trim();
            if (!field) {
                continue;
            }

            if (field.toLowerCase().startsWith("booking.")) {
                const bookingField = field.substring("booking.".length).trim();
                if (bookingField) {
                    bookingFields.push(bookingField);
                }

                continue;
            }

            if (field.toLowerCase().startsWith("report.")) {
                const reportField = field.substring("report.".length).trim();
                if (reportField) {
                    reportFields.push(reportField);
                }

                continue;
            }

            primaryFields.push(field);
        }

        return {
            primaryFields: Array.from(new Set(primaryFields)),
            bookingFields: Array.from(new Set(bookingFields)),
            reportFields: Array.from(new Set(reportFields))
        };
    }

    private async retrieveRecordWithRetry(
        context: ComponentFramework.Context<IInputs>,
        entityName: string,
        recordId: string,
        fields: string[]
    ): Promise<Record<string, unknown>> {
        if (fields.length === 0) {
            return context.webAPI.retrieveRecord(entityName, recordId);
        }

        const remainingFields = [...fields];
        const removedInvalidFields: string[] = [];

        while (remainingFields.length > 0) {
            try {
                const select = `?$select=${remainingFields.join(",")}`;
                const record = await context.webAPI.retrieveRecord(entityName, recordId, select);

                if (removedInvalidFields.length > 0) {
                    record.__pcfRemovedInvalidFields = removedInvalidFields;
                }

                return record;
            } catch (error) {
                const invalidField = this.extractInvalidFieldFromError(error);
                if (!invalidField) {
                    throw error;
                }

                const invalidFieldIndex = remainingFields.findIndex(
                    (field) => field.toLowerCase() === invalidField.toLowerCase()
                );

                if (invalidFieldIndex < 0) {
                    throw error;
                }

                removedInvalidFields.push(remainingFields[invalidFieldIndex]);
                remainingFields.splice(invalidFieldIndex, 1);
            }
        }

        const fallbackRecord = await context.webAPI.retrieveRecord(entityName, recordId);
        if (removedInvalidFields.length > 0) {
            fallbackRecord.__pcfRemovedInvalidFields = removedInvalidFields;
        }

        return fallbackRecord;
    }

    private async retrieveLatestBookingWithRetry(
        context: ComponentFramework.Context<IInputs>,
        workOrderId: string,
        fields: string[]
    ): Promise<Record<string, unknown> | undefined> {
        if (fields.length === 0) {
            return undefined;
        }

        const remainingFields = [...fields];

        while (remainingFields.length > 0) {
            try {
                const select = remainingFields.join(",");
                const query =
                    `?$select=${select}` +
                    `&$filter=_msdyn_workorder_value eq ${workOrderId}` +
                    "&$orderby=starttime desc&$top=1";

                const result = await context.webAPI.retrieveMultipleRecords("bookableresourcebooking", query);
                return result.entities[0];
            } catch (error) {
                const invalidField = this.extractInvalidFieldFromError(error);
                if (!invalidField) {
                    throw error;
                }

                const invalidFieldIndex = remainingFields.findIndex(
                    (field) => field.toLowerCase() === invalidField.toLowerCase()
                );

                if (invalidFieldIndex < 0) {
                    throw error;
                }

                remainingFields.splice(invalidFieldIndex, 1);
            }
        }

        return undefined;
    }

    private appendBookingFieldsToRecord(
        record: Record<string, unknown>,
        booking: Record<string, unknown>,
        bookingFields: string[]
    ): void {
        for (const bookingField of bookingFields) {
            const prefixedKey = `booking.${bookingField}`;
            const formattedSourceKey = `${bookingField}@OData.Community.Display.V1.FormattedValue`;
            const prefixedFormattedKey = `${prefixedKey}@OData.Community.Display.V1.FormattedValue`;

            if (booking[bookingField] !== undefined) {
                record[prefixedKey] = booking[bookingField];
            }

            if (booking[formattedSourceKey] !== undefined) {
                record[prefixedFormattedKey] = booking[formattedSourceKey];
            }
        }
    }

    private async appendReportSections(
        context: ComponentFramework.Context<IInputs>,
        workOrderId: string,
        record: Record<string, unknown>
    ): Promise<void> {
        const summaryText = await this.buildWorkOrderSummary(context, workOrderId, record);
        const productLines = await this.getWorkOrderProducts(context, workOrderId);
        const serviceLines = await this.getWorkOrderServices(context, workOrderId);

        record["report.summary"] = summaryText;
        record["report.products"] = productLines.length > 0 ? productLines.join("\n") : "No products listed.";
        record["report.services"] = serviceLines.length > 0 ? serviceLines.join("\n") : "No services listed.";
    }

    private async buildWorkOrderSummary(
        context: ComponentFramework.Context<IInputs>,
        workOrderId: string,
        record: Record<string, unknown>
    ): Promise<string> {
        const fields = ["msdyn_workordersummary", "msdyn_summary", "msdyn_description", "description"];
        const workOrder = await this.retrieveRecordWithRetry(context, "msdyn_workorder", workOrderId, fields);

        const summaryCandidates = [
            workOrder["msdyn_workordersummary"],
            workOrder["msdyn_summary"],
            workOrder["msdyn_description"],
            workOrder["description"]
        ];

        for (const candidate of summaryCandidates) {
            if (typeof candidate === "string" && candidate.trim()) {
                return candidate.trim();
            }
        }

        const workOrderNumber = this.asString(record["msdyn_name"]) || "Work order";
        const status =
            this.asString(record["msdyn_systemstatus@OData.Community.Display.V1.FormattedValue"]) ||
            this.asString(record["msdyn_systemstatus"]) ||
            "updated";

        return `${workOrderNumber} is ${status}.`;
    }

    private async getWorkOrderProducts(
        context: ComponentFramework.Context<IInputs>,
        workOrderId: string
    ): Promise<string[]> {
        const rows = await this.retrieveMultipleWithRetry(
            context,
            "msdyn_workorderproduct",
            `_msdyn_workorder_value eq ${workOrderId}`,
            ["_msdyn_product_value", "msdyn_name", "msdyn_quantity"],
            "$top=100"
        );

        return rows
            .map((row) => {
                const productName =
                    this.asString(row["_msdyn_product_value@OData.Community.Display.V1.FormattedValue"]) ||
                    this.asString(row["msdyn_name"]) ||
                    this.asString(row["_msdyn_product_value"]);

                if (!productName) {
                    return undefined;
                }

                const quantity =
                    this.asString(row["msdyn_quantity@OData.Community.Display.V1.FormattedValue"]) ||
                    this.asString(row["msdyn_quantity"]);

                return quantity ? `${productName} (${quantity})` : productName;
            })
            .filter((line): line is string => !!line);
    }

    private async getWorkOrderServices(
        context: ComponentFramework.Context<IInputs>,
        workOrderId: string
    ): Promise<string[]> {
        const rows = await this.retrieveMultipleWithRetry(
            context,
            "msdyn_workorderservicetask",
            `_msdyn_workorder_value eq ${workOrderId}`,
            ["msdyn_name", "msdyn_description", "msdyn_percentcomplete"],
            "$top=200"
        );

        return rows
            .map((row) => {
                const serviceName = this.asString(row["msdyn_name"]) || this.asString(row["msdyn_description"]);
                if (!serviceName) {
                    return undefined;
                }

                const percent =
                    this.asString(row["msdyn_percentcomplete@OData.Community.Display.V1.FormattedValue"]) ||
                    this.asString(row["msdyn_percentcomplete"]);

                return percent ? `${serviceName} (${percent})` : serviceName;
            })
            .filter((line): line is string => !!line);
    }

    private async retrieveMultipleWithRetry(
        context: ComponentFramework.Context<IInputs>,
        tableName: string,
        filter: string,
        fields: string[],
        tailQuery: string
    ): Promise<Record<string, unknown>[]> {
        if (fields.length === 0) {
            return [];
        }

        const remainingFields = [...fields];

        while (remainingFields.length > 0) {
            try {
                const select = remainingFields.join(",");
                const query = `?$select=${select}&$filter=${filter}&${tailQuery}`;
                const result = await context.webAPI.retrieveMultipleRecords(tableName, query);
                return result.entities;
            } catch (error) {
                const invalidField = this.extractInvalidFieldFromError(error);
                if (!invalidField) {
                    return [];
                }

                const invalidFieldIndex = remainingFields.findIndex(
                    (field) => field.toLowerCase() === invalidField.toLowerCase()
                );

                if (invalidFieldIndex < 0) {
                    return [];
                }

                remainingFields.splice(invalidFieldIndex, 1);
            }
        }

        return [];
    }

    private asString(value: unknown): string | undefined {
        if (typeof value === "string" && value.trim()) {
            return value;
        }

        if (typeof value === "number" || typeof value === "boolean") {
            return String(value);
        }

        return undefined;
    }

    private extractInvalidFieldFromError(error: unknown): string | undefined {
        const message = this.getErrorMessage(error);
        if (!message) {
            return undefined;
        }

        const match = message.match(/Could not find a property named '([^']+)'/i);
        return match?.[1];
    }

    private getErrorMessage(error: unknown): string | undefined {
        if (typeof error === "string" && error.trim()) {
            return error;
        }

        if (error instanceof Error && error.message.trim()) {
            return error.message;
        }

        if (typeof error === "object" && error !== null) {
            const value = error as {
                message?: unknown;
                error?: { message?: unknown };
                details?: { message?: unknown };
            };

            const candidate = value.message ?? value.error?.message ?? value.details?.message;
            if (typeof candidate === "string" && candidate.trim()) {
                return candidate;
            }
        }

        return undefined;
    }
}