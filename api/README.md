# ReadyRounds API

> This is an optional API prototype and is not connected to the current local-only frontend. The personal-use app stores data only in the browser; it does not call these routes.

The .NET isolated Azure Functions API persists facility-scoped surveys, tracers, corrective actions, and CMS source crosswalks in PostgreSQL. API routes require a signed Entra delegated access token and a matching facility membership; the API does not trust a submitted facility ID by itself.

## Requirements

- .NET 10 SDK
- Azure Functions Core Tools v4
- PostgreSQL
- A Destiny Springs Healthcare-approved Entra tenant and app registrations

## Entra configuration

Register a single-tenant SPA and an API in the hospital-approved Entra tenant. Configure the SPA redirect URI for the Vercel site and expose a delegated API scope named `access_as_user`. Grant the SPA that scope and obtain the tenant ID, SPA client ID, API app ID URI, and API base URL from the approved configuration.

The API validates the token signature, issuer, audience, tenant, calling SPA, expiry, and required delegated scope. Configure these Function App settings:

- `ENTRA_TENANT_ID`: approved tenant GUID.
- `ENTRA_ALLOWED_CLIENT_ID`: SPA application/client GUID.
- `ENTRA_API_AUDIENCE`: API app ID URI, usually `api://<api-client-id>`.
- `ENTRA_REQUIRED_SCOPE`: `access_as_user`.
- `POSTGRES_CONNECTION_STRING`: the approved database connection string.

Set these Vercel environment variables for the production deployment:

- `VITE_ENTRA_CLIENT_ID`: SPA application/client GUID.
- `VITE_ENTRA_TENANT_ID`: approved tenant GUID.
- `VITE_API_SCOPE`: `api://<api-client-id>/access_as_user`.
- `VITE_API_BASE_URL`: API origin, without the `/api` path.
- `VITE_FACILITY_ID`: the facility UUID assigned by the database.

These are public application identifiers, not secrets. Never put database credentials, signing secrets, or Function keys in Vercel frontend variables.

## Database setup

Apply migrations in numeric order:

1. `Migrations/001_initial_schema.sql`
2. `Migrations/002_facility_memberships.sql`

Create the organization, facility, and initial administrator membership using UUIDs issued by the hospital administrator. Example only; replace every UUID and name before execution:

```sql
INSERT INTO organizations (id, name)
VALUES ('00000000-0000-4000-8000-000000000001', 'Destiny Springs Healthcare');

INSERT INTO facilities (id, organization_id, name)
VALUES (
    '00000000-0000-4000-8000-000000000002',
    '00000000-0000-4000-8000-000000000001',
    'Destiny Springs Healthcare'
);

INSERT INTO facility_memberships
    (organization_id, facility_id, entra_tenant_id, entra_object_id, role)
VALUES (
    '00000000-0000-4000-8000-000000000001',
    '00000000-0000-4000-8000-000000000002',
    '<hospital-tenant-guid>',
    '<initial-admin-object-guid>',
    'admin'
);
```

Have the hospital administrator provision and verify the first membership out of band. Do not expose membership administration through the public app until its authorization and audit workflow is implemented.

## Local API

Copy `local.settings.example.json` to `local.settings.json`, fill the development-only connection and Entra settings, and keep `local.settings.json` out of source control. Never use production credentials in a developer machine's local settings.

```powershell
dotnet build
func start
```

The SPA calls the Functions API with a bearer token. For local development, configure the local origin in the Function App's CORS allowlist and use a hospital-approved test tenant and development database.

## Routes

- `GET /api/surveys?facilityId=...`
- `POST /api/surveys`
- `PATCH /api/surveys/{surveyId}` (updates status and manually maintained progress; completion requires 100%)
- `GET /api/tracers?facilityId=...`
- `POST /api/tracers`
- `PATCH /api/tracers/{tracerId}` (updates status)
- `GET /api/actions?facilityId=...`
- `PATCH /api/actions/{actionId}`
- `POST /api/findings` (creates a finding and linked corrective action)
- `GET /api/crosswalks?facilityId=...`
- `POST /api/crosswalks`

Writes by the API are recorded in `audit_events`. Roles `admin`, `compliance_lead`, and `department_owner` can write; `viewer` is read-only. Completing an action requires an effectiveness-check timestamp. The UI records that confirmation and its audit event, but does not store supporting evidence.

## Safety and production boundary

The API has no PHI-detection or de-identification controls; do not enter patient identifiers or PHI. Evidence upload, survey/tracer execution checklists, membership administration, and crosswalk review-status administration are not implemented. CMS citations are stored as supplied and are not independently validated. Use only approved public CMS sources and customer-provided/licensed accreditation references.

For a remote PostgreSQL database, use TLS with certificate verification (for example, `SSL Mode=VerifyFull`) and follow the hospital's secret-management requirements. Before any hospital use, Destiny Springs Healthcare IT/security must review the Vercel plan and data terms, API/database hosting, TLS, backups, retention, access policies, logging, and incident response. Restrict the Azure Function App CORS allowlist to the approved Vercel origin. A successful build is not a security or compliance approval.
