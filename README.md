# ReadyRounds | Destiny Springs Healthcare

ReadyRounds is a personal hospital-readiness workspace for mock survey scheduling, tracer tracking, CMS source crosswalks, corrective actions, year-round planning, and inpatient psychiatry activity.

## Personal-use mode and data location

The deployed frontend is a public static website with no sign-in, authorization, or server-side audit trail. Records are saved only in the browser's local storage for that website origin and browser profile; the app does not send records to Vercel or an API. Data does not sync to another browser or device and is not encrypted separately from the browser profile. Anyone using the same browser profile can access it.

Use only a device and browser profile you control. Do not enter patient identifiers, PHI, credentials, or other sensitive information. Export regular backups from the app; backup files are unencrypted JSON and should be stored securely. Importing a backup replaces the data in the current browser.

The app supports editable per-survey workpapers (domain, prompt, owner, due date, source and policy references, notes, and checklist-driven progress), structured tracer journey checkpoints and outcomes, corrective-action follow-up, and crosswalk source-review dates on the calendar. Workpapers start empty: populate them from current, organization-approved sources and policies. Domain names are organizational groupings, not standards or a claim of exhaustive coverage.

Opening a year in the readiness calendar creates an editable 26-activity quarterly starter plan for that year. The plan defaults to the next year when opened in October–December and includes hospital-wide, outpatient, and inpatient psychiatry activities. Dates, status, owner, citations, and notes can be adjusted; custom activities can also be added. This is a planning template, not an exhaustive compliance checklist or a statement of legally required frequencies. Confirm scope and timing against current official requirements and facility policy. Calendar tasks are included in version 3 JSON backups; version 1 and 2 backups remain importable.

The CMS standards catalog includes the text of 42 CFR Part 482 captured from the current eCFR on 2026-12-10, with section and paragraph citations and links to the official source. It covers the full hospital Conditions of Participation part, including psychiatric hospital and hospital outpatient provisions; specialty provisions may not apply to every facility. The catalog is a dated snapshot, not CMS interpretive guidance or a compliance determination. Recheck eCFR for later amendments and validate applicability with qualified hospital staff.

No Joint Commission standards text is bundled. Crosswalks and survey/tracer workpapers can record TJC standard/EP citation codes and link back to Joint Commission Edition. Authorized chapter PDFs can be imported from the Joint Commission standards page; extraction runs in the browser and stores searchable page text in IndexedDB on that browser profile only. The imported catalog is not part of the JSON backup, does not sync across devices, and must be re-imported if browser data is cleared. Only use accreditation materials the organization is authorized to import, and do not commit licensed standards text to this public repository. The app does not upload evidence or provide a server-side audit log. Validate mappings and readiness decisions with qualified hospital staff.

## Run locally

Requirements: Node.js 20 or later.

```powershell
npm install
npm run dev
```

If this project is opened through a UNC network path, map its share to a drive before running npm scripts; Windows `cmd.exe` cannot run package scripts from a UNC working directory. For example:

```powershell
New-PSDrive -Name R -PSProvider FileSystem -Root '\\server\share' -Persist
Set-Location 'R:\path\to\project'
npm install
npm run dev
```

Local development and the deployed website use different browser storage origins. Export from one before changing origins if you want to move its data.

## Deployment

The GitHub `main` branch is connected to Vercel. Pushing a commit triggers the static frontend deployment; no runtime environment variables or backend services are required for the personal-use frontend. The website itself remains public, so this is not an authenticated or hospital-approved system.

## Compliance content and limitations

Add current public CMS citations with source identifiers, effective dates, and revisions. Accreditation materials may be added only when the organization has the right to use them; the app must not reproduce proprietary Joint Commission content.

This is an independent planning aid, not an official accreditor or CMS product, interpretation, survey tool, or legal/compliance determination. Validate citations, mappings, local policies, and workflows with qualified hospital compliance leadership. The optional `api/` project is not connected to the current frontend.
