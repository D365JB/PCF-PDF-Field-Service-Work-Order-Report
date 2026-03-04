# Field Service PDF Export PCF

PCF control for Dynamics 365 Field Service that exports the current Work Order to a branded PDF with:
- Work Order details
- Booking details
- Products used
- Services used
- Signature
- Optional customer logo (top-right)

## What this repository includes
- Ready-to-build PCF control source.
- `configJson`-driven report layout and branding.
- Booking and computed report fields (`report.summary`, `report.products`, `report.services`).
- GitHub-ready repository setup (`.gitignore`, usage docs).

## Prerequisites
- Node.js 18+
- Power Platform CLI (`pac`)
- Dataverse environment access

## Local setup
```bash
npm install
npm run build
```

Quick deploy to environment:
```bash
pac pcf push --publisher-prefix <yourprefix>
```

## Install on a form (recommended minimal setup)
1. Add the PCF control to a Work Order form field.
2. Set control properties:
   - `uiMode`: `launch`
   - `fieldsCsv`: `msdyn_name`
   - `configJson`: paste the full JSON config (see below)
3. Save and publish form.
4. Hard refresh app (`Ctrl+F5`).

## Full `configJson` template
Paste this in the control `configJson` property:

```json
{
  "fieldsCsv": "msdyn_name,msdyn_systemstatus,_msdyn_serviceterritory_value,booking.name,booking._bookingstatus_value,booking._resource_value,booking.starttime,booking.endtime,booking.duration,booking.msdyn_estimatedarrivaltime,booking.msdyn_actualarrivaltime,booking.msdyn_timewindowstart,booking.msdyn_timewindowend,booking.msdyn_signature,report.summary,report.products,report.services",
  "fileNamePattern": "ServiceReport_{{msdyn_name}}_{{now}}",
  "layout": {
    "title": "Service Completion Report",
    "subtitle": "Customer Copy",
    "footerText": "Generated {{now}}",
    "sections": [
      {
        "title": "Work Order",
        "rows": [
          { "label": "Work Order", "field": "msdyn_name", "type": "text", "align": "left" },
          { "label": "Status", "field": "msdyn_systemstatus", "type": "text", "align": "left" },
          { "label": "Service Territory", "field": "_msdyn_serviceterritory_value", "type": "text", "align": "left" }
        ]
      },
      {
        "title": "Booking Details",
        "rows": [
          { "label": "Booking Status", "field": "booking._bookingstatus_value", "type": "text", "align": "left" },
          { "label": "Technician", "field": "booking._resource_value", "type": "text", "align": "left" },
          { "label": "Estimated Arrival", "field": "booking.msdyn_estimatedarrivaltime", "type": "datetime", "align": "left" },
          { "label": "Actual Arrival", "field": "booking.msdyn_actualarrivaltime", "type": "datetime", "align": "left" },
          { "label": "Start Time", "field": "booking.starttime", "type": "datetime", "align": "left" },
          { "label": "End Time", "field": "booking.endtime", "type": "datetime", "align": "left" },
          { "label": "Duration", "field": "booking.duration", "type": "number", "align": "left" },
          { "label": "Time Window Start", "field": "booking.msdyn_timewindowstart", "type": "datetime", "align": "left" },
          { "label": "Time Window End", "field": "booking.msdyn_timewindowend", "type": "datetime", "align": "left" }
        ]
      },
      {
        "title": "Summary",
        "rows": [
          { "label": "Work Order Summary", "field": "report.summary", "type": "text", "align": "left" }
        ]
      },
      {
        "title": "Products Used",
        "rows": [
          { "label": "Products", "field": "report.products", "type": "text", "align": "left" }
        ]
      },
      {
        "title": "Services Used",
        "rows": [
          { "label": "Services", "field": "report.services", "type": "text", "align": "left" }
        ]
      },
      {
        "title": "Sign-off",
        "rows": [
          { "label": "Technician Signature", "field": "technicianSignature", "type": "signature", "align": "left" }
        ]
      }
    ]
  },
  "branding": {
    "primaryColor": "#CC6E1E",
    "secondaryColor": "#333333",
    "logoPosition": "right",
    "logoWidth": 72,
    "logoHeight": 72,
    "logoDataUrl": "data:image/png;base64,PASTE_REAL_BASE64_HERE"
  },
  "signatureMap": {
    "technicianSignature": "booking.msdyn_signature"
  }
}
```

## How to add/update the logo
`logoDataUrl` must be a full Base64 data URL. Generate once from a PNG and paste into `configJson`.

```powershell
$path = "C:\path\to\logo.png"
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($path))
"data:image/png;base64,$b64" | Set-Clipboard
```

Paste clipboard value into `branding.logoDataUrl`.

## How to update behavior later
Common edits are done only in `configJson`:
- Change title/subtitle/footer
- Reorder or rename sections/rows
- Add/remove fields
- Change colors/logo size/position

Code changes (for maintainers) are mainly in:
- `src/control/ExportPdfControl.ts` (UI + orchestration)
- `src/services/dataverseService.ts` (Dataverse retrieval + computed fields)
- `src/services/pdfService.ts` (PDF rendering)

## GitHub publishing workflow

### Initialize repo (first time)
```bash
git init
git add .
git commit -m "Initial commit: Field Service PDF Export PCF"
```

### Create GitHub repo + push
With GitHub CLI:
```bash
gh repo create <repo-name> --private --source . --remote origin --push
```

Or manual:
```bash
git remote add origin https://github.com/<owner>/<repo-name>.git
git branch -M main
git push -u origin main
```

### Ongoing updates
```bash
npm run build
git add .
git commit -m "Describe your change"
git push
```

## Troubleshooting
- **PDF shows default title only**: `configJson` is not being applied; repaste JSON and republish form.
- **No logo**: verify `branding.logoDataUrl` starts with `data:image/...;base64,` and is not a placeholder.
- **Blank booking fields**: ensure field names are logical names and booking data exists on latest booking.
- **Import lock error on push**: retry `pac pcf push` after current environment import completes.