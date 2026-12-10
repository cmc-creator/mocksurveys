# Hospital Compliance Survey and Tracer

**Status:** Approved by the user for scaffolding with a no-PHI MVP  
**Project name:** Hospital Compliance Survey & Tracer

## Goal

Build a web application that helps hospital teams sustain year-round readiness by organizing mock accreditation surveys, tracers, CMS crosswalks, findings, and corrective-action plans. Inpatient psychiatry is included as a first-class service area. The product is an independent compliance-support tool; it does not represent or replace The Joint Commission, CMS, official surveyors, legal counsel, or a hospital's own compliance decisions.

## First-release scope

- Organization and facility workspaces, with role-based access for administrators, compliance leads, department owners, and survey participants.
- A dashboard and year-round readiness calendar for scheduled surveys, assigned actions, due dates, and overdue work.
- Configurable mock survey templates, planning, execution, observations, findings, evidence references, and follow-up.
- Tracer planning and execution, including configurable patient-care journey prompts. Initial examples use synthetic or de-identified information only.
- Requirement records and versioned crosswalks linking public CMS requirements and customer-provided or properly licensed accreditation content to hospital policies, evidence, owners, and survey questions.
- Findings and corrective-action plans (CAPs), with owners, due dates, status, effectiveness checks, and an audit history.
- Inpatient psychiatry workflows, with configurable prompts for applicable hospital policies and source requirements. The app will not presume that a generic checklist is complete for a particular facility.

## Compliance content and accuracy

- Use and cite public CMS material with source title, identifier, URL, effective date, and revision/version metadata.
- Allow customers to enter, import, or link accreditation materials only when they have the rights to use them. Do not copy or redistribute proprietary standards or reproduce Joint Commission tools.
- Keep mappings traceable to their source and version. Mark crosswalks as organizational working references, not official interpretations or guarantees of compliance.
- Provide content administration and review workflows so authorized users can maintain mappings as sources change.

## Data and privacy boundary

**Open decision:** whether the product must handle protected health information (PHI) remains undecided. For this draft, the MVP excludes patient identifiers and PHI. Tracers and evidence use synthetic or de-identified examples and sanitized evidence only. Do not upload or store patient records in the MVP.

If PHI is required, treat that as a scope and architecture decision before implementation: define the permitted data, HIPAA/security obligations, hosting and contractual prerequisites, access/audit requirements, retention, incident response, and validation needs. Do not claim HIPAA compliance based only on technical controls.

## Proposed architecture

- **Frontend:** React with TypeScript.
- **API:** C#/.NET Azure Functions using the isolated worker model; authenticated endpoints, with no anonymous access.
- **Relational data:** PostgreSQL for organizations, facilities, users/roles, surveys, tracers, source requirements, crosswalks, findings, and CAPs.
- **Files:** Azure Blob Storage for approved, sanitized evidence documents, subject to the no-PHI MVP boundary.
- **Identity and authorization:** authenticated sign-in and organization/facility-scoped role-based authorization.
- **Operations:** managed identity for service-to-service access, secrets held outside source control, audit events for important changes, and Application Insights for operational monitoring.

Exact Azure SKUs, region, networking, identity provider, and deployment model remain to be selected during implementation planning; no Azure resources are provisioned by this plan.

## Non-goals for the first release

- Reproducing Joint Commission software, copyrighted standards, or proprietary survey tools.
- Representing a crosswalk as an official CMS or accreditor determination, or guaranteeing survey outcomes or compliance.
- Storing identifiable patient information or PHI.
- Automatically deciding whether a hospital meets a regulatory or accreditation requirement.
- Integrating with EHRs or other clinical systems.

## Acceptance criteria

1. A permitted user can create a facility, schedule a mock survey, assign survey areas and owners, execute a checklist, record findings, and track a CAP through an effectiveness check.
2. A user can create and complete a tracer using synthetic/de-identified examples, record observations, and link findings to source requirements and facility evidence references.
3. Users can browse CMS source records and crosswalks with source citations and version metadata; customer-provided/licensed accreditation content is distinguishable from public CMS content.
4. Users can track inpatient psychiatry survey activity and findings without presenting generic content as a complete or authoritative checklist.
5. Access is scoped by organization/facility and role; important changes are attributable in an audit history.
6. The MVP documents and enforces the no-PHI boundary for tracer examples and evidence; it does not claim to detect or de-identify PHI automatically.
7. Automated tests cover authorization boundaries, source/version traceability, and the survey/tracer-to-finding/CAP workflow.

## Approval decision

The user approved this plan for scaffolding with a no-PHI MVP. Any later PHI requirement changes the security and architecture scope and must be resolved before implementing patient-data capture or evidence uploads.
