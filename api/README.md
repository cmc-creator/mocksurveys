# API scaffold

This project contains an initial .NET isolated Azure Functions API and a PostgreSQL schema migration. It supports listing and creating mock surveys and tracers. The frontend demo does not call these endpoints.

## Requirements

- .NET 10 SDK
- Azure Functions Core Tools v4
- PostgreSQL

Copy `local.settings.example.json` to `local.settings.json`, replace the local database connection string, and keep `local.settings.json` out of source control. Apply `Migrations/001_initial_schema.sql` to a development database before starting the Functions host.

## Local API

From this directory:

```powershell
dotnet build
func start
```

The HTTP functions use Function-level authorization. List requests require a `facilityId` query parameter; create requests require `facilityId`, `name`, `department`, and `scheduledDate`.

## Not ready for hospital data

Function keys are not a substitute for user identity or facility-scoped authorization. The current API accepts a facility ID from the caller and does not verify that the authenticated user is authorized for it. Add and validate Entra ID authentication, role and facility authorization, audit actor attribution, and appropriate network/hosting controls before connecting real records. The schema has no patient-identifier fields, but free-text values are not scanned or blocked for PHI. Use synthetic/de-identified data only. There is no evidence upload endpoint.
