# ReadyRounds

ReadyRounds is a hospital compliance-readiness workspace prototype for mock surveys, tracers, CMS source crosswalks, corrective actions, year-round scheduling, and inpatient psychiatry workflows.

## Current status

The current frontend is an interactive demonstration workspace. It uses synthetic sample records held in browser memory; refreshing resets them. It is not connected to the API, does not contain authoritative CMS requirement text, and does not determine or guarantee compliance. The UI has no patient-identifier fields, but free-text values are not scanned or blocked for PHI. Use synthetic/de-identified examples only; do not enter patient identifiers or protected health information (PHI).

The CMS crosswalk view intentionally shows source citations as missing placeholders. Before using requirement content, add current public CMS source citations and their effective/version metadata. Accreditation materials may be added only when the organization has the right to use them; the app must not reproduce proprietary Joint Commission content.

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

Do not connect this prototype to real patient, facility, or compliance records.

## Planned architecture

The approved project plan targets a React/TypeScript frontend, a C#/.NET isolated Azure Functions API, PostgreSQL, and Azure Blob Storage for approved sanitized evidence. An initial API and schema scaffold is present, but the frontend is not wired to it. The API currently uses Function-level keys and caller-supplied facility IDs; it does not yet implement user sign-in, role checks, or trusted facility authorization. Do not connect real hospital data or deploy this scaffold until Entra ID authentication, organization/facility authorization, audit actor identity, and required hosting controls are implemented and reviewed. Evidence upload is not implemented. Infrastructure is not provisioned by this repository.

## Important limitation

This software is an independent planning aid, not an official accreditor or CMS product, interpretation, survey tool, or legal/compliance determination. Validate all source content, mappings, local policies, and workflows with qualified hospital compliance leadership.
