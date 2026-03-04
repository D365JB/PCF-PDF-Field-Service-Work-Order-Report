import { jsPDF } from "jspdf";
import { BrandingConfig, PdfLayoutTemplate, SignatureFieldMap } from "../types";

interface ExportPdfRequest {
    fileName: string;
    layout: PdfLayoutTemplate;
    branding: BrandingConfig;
    record: Record<string, unknown>;
    signatureMap: SignatureFieldMap;
}

export class PdfService {
    public previewPdf(request: ExportPdfRequest): void {
        const pdf = this.buildPdf(request);
        const blobUrl = pdf.output("bloburl");
        window.open(blobUrl, "_blank", "noopener,noreferrer");
    }

    public exportPdf(request: ExportPdfRequest): void {
        const pdf = this.buildPdf(request);
        pdf.save(this.ensurePdfExtension(request.fileName));
    }

    private buildPdf(request: ExportPdfRequest): jsPDF {
        const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 40;

        let y = margin;
        y = this.renderHeader(pdf, request.layout, request.branding, request.record, pageWidth, y);

        for (const section of request.layout.sections ?? []) {
            y = this.ensurePageRoom(pdf, y, pageHeight, margin, 100);
            y = this.renderSectionTitle(pdf, section.title, request.branding, margin, y);

            for (const row of section.rows) {
                y = this.ensurePageRoom(pdf, y, pageHeight, margin, 80);
                y = this.renderRow(pdf, row, request.record, request.signatureMap, margin, pageWidth, y);
            }

            y += 8;
        }

        if (request.layout.footerText) {
            const footer = this.resolveTokens(request.layout.footerText, request.record);
            pdf.setFont("helvetica", "normal");
            pdf.setFontSize(9);
            pdf.setTextColor(100, 100, 100);
            pdf.text(footer, margin, pageHeight - 20);
        }

        return pdf;
    }

    private renderHeader(
        pdf: jsPDF,
        layout: PdfLayoutTemplate,
        branding: BrandingConfig,
        record: Record<string, unknown>,
        pageWidth: number,
        y: number
    ): number {
        const title = layout.title ?? "Record Export";
        const subtitle = layout.subtitle ?? "";
        const primaryColor = branding.primaryColor ?? "#005A9C";
        const secondaryColor = branding.secondaryColor ?? "#333333";
        const normalizedLogoDataUrl = this.normalizeLogoDataUrl(branding.logoDataUrl);
        const hasLogo = !!normalizedLogoDataUrl;
        const logoWidth = this.getLogoDimension(branding.logoWidth, 64);
        const logoHeight = this.getLogoDimension(branding.logoHeight, 64);
        const logoRightAligned = (branding.logoPosition ?? "right") !== "left";

        const logoX = logoRightAligned ? pageWidth - 40 - logoWidth : 40;
        const titleX = hasLogo && !logoRightAligned ? 130 : 40;
        const titleMaxRight = hasLogo && logoRightAligned ? logoX - 12 : pageWidth - 40;
        const titleMaxWidth = Math.max(100, titleMaxRight - titleX);

        if (hasLogo && normalizedLogoDataUrl) {
            try {
                const imageFormat = this.detectImageFormat(normalizedLogoDataUrl);
                pdf.addImage(normalizedLogoDataUrl, imageFormat, logoX, y - 4, logoWidth, logoHeight, undefined, "FAST");
            } catch {
                // Invalid image should not block export.
            }
        }

        pdf.setTextColor(primaryColor);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(18);
        pdf.text(title, titleX, y + 12, { maxWidth: titleMaxWidth });

        let contentY = y + 30;

        if (subtitle) {
            pdf.setTextColor(secondaryColor);
            pdf.setFont("helvetica", "bold");
            pdf.setFontSize(11);
            pdf.text(subtitle, titleX, contentY, { maxWidth: titleMaxWidth });
            contentY += 14;
        }

        const separatorY = Math.max(y + 40, contentY + 8);
        pdf.setDrawColor(220, 220, 220);
        pdf.line(40, separatorY, pageWidth - 40, separatorY);
        return separatorY + 20;
    }

    private renderSectionTitle(pdf: jsPDF, title: string, branding: BrandingConfig, x: number, y: number): number {
        pdf.setTextColor(branding.primaryColor ?? "#005A9C");
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(12);
        pdf.text(title, x, y);
        return y + 18;
    }

    private renderRow(
        pdf: jsPDF,
        row: { label: string; field: string; type?: string; align?: "left" | "center" | "right" },
        record: Record<string, unknown>,
        signatureMap: SignatureFieldMap,
        margin: number,
        pageWidth: number,
        y: number
    ): number {
        const labelX = margin;
        const valueX = margin + 160;

        pdf.setTextColor(50, 50, 50);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(10);
        pdf.text(`${row.label}:`, labelX, y);

        if (row.type === "signature") {
            const signatureField = signatureMap[row.field] ?? row.field;
            const signatureValue = this.asString(record[signatureField]);
            if (signatureValue) {
                try {
                    pdf.addImage(signatureValue, "PNG", valueX, y - 14, 160, 45, undefined, "FAST");
                    pdf.setDrawColor(160, 160, 160);
                    pdf.line(valueX, y + 35, valueX + 180, y + 35);
                } catch {
                    pdf.setFont("helvetica", "normal");
                    pdf.text("[Signature value is not a valid data URL image]", valueX, y);
                }
            } else {
                pdf.setFont("helvetica", "normal");
                pdf.text("[No signature captured]", valueX, y);
            }

            return y + 55;
        }

        const formatted = this.resolveFieldValue(record, row.field);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(10);
        const align = row.align ?? "left";
        const maxWidth = pageWidth - valueX - margin;
        const wrapped = pdf.splitTextToSize(formatted, maxWidth);

        if (align === "left") {
            pdf.text(wrapped, valueX, y);
        } else {
            const lineHeight = 12;
            wrapped.forEach((line: string, index: number) => {
                const textWidth = pdf.getTextWidth(line);
                const rightEdge = pageWidth - margin;
                const x =
                    align === "right"
                        ? rightEdge - textWidth
                        : valueX + (maxWidth - textWidth) / 2;
                pdf.text(line, x, y + index * lineHeight);
            });
        }

        return y + Math.max(18, wrapped.length * 12);
    }

    private ensurePageRoom(pdf: jsPDF, y: number, pageHeight: number, margin: number, required: number): number {
        if (y + required < pageHeight - margin) {
            return y;
        }

        pdf.addPage();
        return margin;
    }

    private resolveFieldValue(record: Record<string, unknown>, fieldName: string): string {
        const formattedKey = `${fieldName}@OData.Community.Display.V1.FormattedValue`;
        if (formattedKey in record) {
            return this.asString(record[formattedKey]) ?? "";
        }

        const value = record[fieldName];
        if (value === undefined || value === null) {
            return "";
        }

        if (typeof value === "object") {
            return JSON.stringify(value);
        }

        return String(value);
    }

    private resolveTokens(input: string, record: Record<string, unknown>): string {
        return input.replace(/\{\{(.*?)\}\}/g, (_token, keyRaw: string) => {
            const key = keyRaw.trim();
            if (key === "now") {
                return new Date().toLocaleString();
            }

            return this.resolveFieldValue(record, key);
        });
    }

    private ensurePdfExtension(fileName: string): string {
        return fileName.toLowerCase().endsWith(".pdf") ? fileName : `${fileName}.pdf`;
    }

    private asString(value: unknown): string | undefined {
        if (typeof value === "string" && value.length > 0) {
            return value;
        }

        return undefined;
    }

    private normalizeLogoDataUrl(value?: string): string | undefined {
        const raw = (value || "").trim();
        if (!raw) {
            return undefined;
        }

        if (raw.startsWith("data:image/")) {
            return raw;
        }

        if (/^[A-Za-z0-9+/=\r\n]+$/.test(raw)) {
            return `data:image/png;base64,${raw.replace(/\s+/g, "")}`;
        }

        return raw;
    }

    private detectImageFormat(dataUrl: string): "PNG" | "JPEG" {
        const lowered = dataUrl.toLowerCase();
        if (lowered.startsWith("data:image/jpeg") || lowered.startsWith("data:image/jpg")) {
            return "JPEG";
        }

        return "PNG";
    }

    private getLogoDimension(value: number | undefined, fallback: number): number {
        if (typeof value !== "number" || Number.isNaN(value)) {
            return fallback;
        }

        const rounded = Math.round(value);
        return Math.min(Math.max(24, rounded), 180);
    }
}