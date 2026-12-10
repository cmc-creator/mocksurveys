# ReadyRounds | Destiny Springs Healthcare

ReadyRounds is a personal hospital-readiness workspace for mock survey scheduling, tracer tracking, CMS source crosswalks, corrective actions, year-round planning, and inpatient psychiatry activity.

## Personal-use mode and data location

The deployed frontend is a public static website with no sign-in, authorization, or server-side audit trail. Records are saved only in the browser's local storage for that website origin and browser profile; the app does not send records to Vercel or an API. Data does not sync to another browser or device and is not encrypted separately from the browser profile. Anyone using the same browser profile can access it.

Use only a device and browser profile you control. Do not enter patient identifiers, PHI, credentials, or other sensitive information. Export regular backups from the app; backup files are unencrypted JSON and should be stored securely. Importing a backup replaces the data in the current browser.

The app supports editable per-survey workpapers (domain, prompt, owner, due date, source and policy references, notes, and checklist-driven progress), structured tracer journey checkpoints and outcomes, corrective-action follow-up, and crosswalk source-review dates on the calendar. Workpapers start empty: populate them from current, organization-approved sources and policies. Domain names are organizational groupings, not standards or a claim of exhaustive coverage.

The app does not bundle Joint Commission standards or authoritative CMS requirement text, upload evidence, or provide a server-side audit log. Public access to a standard does not by itself grant permission to reproduce or redistribute its full text; use authorized references or enter short citations and links. The app does not determine or guarantee compliance. Validate content and readiness decisions with qualified hospital staff.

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
