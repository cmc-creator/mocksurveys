# ReadyRounds | Destiny Springs Healthcare

ReadyRounds is a personal hospital-readiness workspace for mock survey scheduling, tracer tracking, CMS source crosswalks, corrective actions, year-round planning, and inpatient psychiatry activity.

## Personal-use mode and data location

The deployed frontend is a public static website with no sign-in, authorization, or server-side audit trail. Records are saved only in the browser's local storage for that website origin and browser profile; the app does not send records to Vercel or an API. Data does not sync to another browser or device and is not encrypted separately from the browser profile. Anyone using the same browser profile can access it.

Use only a device and browser profile you control. Do not enter patient identifiers, PHI, credentials, or other sensitive information. Export regular backups from the app; backup files are unencrypted JSON and should be stored securely. Importing a backup replaces the data in the current browser.

The frontend does not contain authoritative CMS requirement text, execute survey checklists, capture detailed tracer observations, upload evidence, or provide an audit log. It does not determine or guarantee compliance. Findings, source mappings, and readiness work must be validated by qualified hospital staff.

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
