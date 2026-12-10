using System.Globalization;
using System.Net;
using System.Text.Json;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;
using Npgsql;
using HospitalCompliance.Functions.Security;

namespace HospitalCompliance.Functions;

public sealed class ReadinessFunctions(
    NpgsqlDataSource dataSource,
    EntraBearerAuthentication authentication)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Function(nameof(ListSurveys))]
    public async Task<HttpResponseData> ListSurveys(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "surveys")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetFacilityId(request, out var facilityId, out var error))
        {
            return await WriteJsonAsync(request, HttpStatusCode.BadRequest, new { error }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, facilityId, write: false, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT id, name, department, scheduled_date, status, progress
            FROM surveys
            WHERE facility_id = $1
            ORDER BY scheduled_date DESC, created_at DESC
            """);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var surveys = new List<SurveyResponse>();
        while (await reader.ReadAsync(cancellationToken))
        {
            surveys.Add(new SurveyResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                DateOnly.FromDateTime(reader.GetDateTime(3)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                reader.GetString(4),
                reader.GetInt32(5)));
        }

        return await WriteJsonAsync(request, HttpStatusCode.OK, surveys, cancellationToken);
    }

    [Function(nameof(CreateSurvey))]
    public async Task<HttpResponseData> CreateSurvey(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "surveys")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        var body = await ReadJsonBodyAsync<CreateSurveyRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || string.IsNullOrWhiteSpace(body.Name)
            || body.Name.Trim().Length > 120
            || string.IsNullOrWhiteSpace(body.Department)
            || body.Department.Trim().Length > 120
            || !DateOnly.TryParse(body.ScheduledDate, CultureInfo.InvariantCulture, out var scheduledDate))
        {
            return await WriteJsonAsync(
                request,
                HttpStatusCode.BadRequest,
                new { error = "Provide a facilityId, name, department, and valid scheduledDate." },
                cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        var id = Guid.NewGuid();
        SurveyResponse survey;
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var command = connection.CreateCommand())
        {
            command.CommandText =
            """
            INSERT INTO surveys (id, facility_id, name, department, scheduled_date, status, progress)
            VALUES ($1, $2, $3, $4, $5, 'Scheduled', 0)
            RETURNING id, name, department, scheduled_date, status, progress
            """;
            command.Transaction = transaction;
            command.Parameters.AddWithValue("id", id);
            command.Parameters.AddWithValue("facilityId", access!.FacilityId);
            command.Parameters.AddWithValue("name", body.Name.Trim());
            command.Parameters.AddWithValue("department", body.Department.Trim());
            command.Parameters.AddWithValue("scheduledDate", scheduledDate);

            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            survey = new SurveyResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                DateOnly.FromDateTime(reader.GetDateTime(3)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                reader.GetString(4),
                reader.GetInt32(5));
        }
        await WriteAuditEventAsync(
            connection, transaction, access!, "create", "survey", id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await WriteJsonAsync(request, HttpStatusCode.Created, survey, cancellationToken);
    }

    [Function(nameof(UpdateSurvey))]
    public async Task<HttpResponseData> UpdateSurvey(
        [HttpTrigger(AuthorizationLevel.Anonymous, "patch", Route = "surveys/{surveyId}")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetRouteId(request, "surveyId", out var surveyId))
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.BadRequest, new { error = "A valid surveyId is required." }, cancellationToken);
        }

        var body = await ReadJsonBodyAsync<UpdateSurveyRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || body.Status is not ("Scheduled" or "In progress" or "Complete")
            || body.Progress is < 0 or > 100
            || body.Status == "Complete" && body.Progress != 100)
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.BadRequest, new { error = "Provide a supported status and progress from 0 to 100; completed surveys require 100% progress." }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText =
            """
            UPDATE surveys
            SET status = $1, progress = $2
            WHERE id = $3 AND facility_id = $4
            RETURNING id
            """;
        command.Transaction = transaction;
        command.Parameters.AddWithValue("status", body.Status);
        command.Parameters.AddWithValue("progress", body.Progress);
        command.Parameters.AddWithValue("surveyId", surveyId);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        var updatedId = await command.ExecuteScalarAsync(cancellationToken);
        if (updatedId is null)
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.NotFound, new { error = "Survey not found for this facility." }, cancellationToken);
        }

        await WriteAuditEventAsync(
            connection, transaction, access, "update_status_progress", "survey", surveyId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return await WriteJsonAsync(
            request, HttpStatusCode.OK, new { id = surveyId, status = body.Status, progress = body.Progress }, cancellationToken);
    }

    [Function(nameof(ListTracers))]
    public async Task<HttpResponseData> ListTracers(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "tracers")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetFacilityId(request, out var facilityId, out var error))
        {
            return await WriteJsonAsync(request, HttpStatusCode.BadRequest, new { error }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, facilityId, write: false, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT id, name, department, scheduled_date, status, tracer_type
            FROM tracers
            WHERE facility_id = $1
            ORDER BY scheduled_date DESC, created_at DESC
            """);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var tracers = new List<TracerResponse>();
        while (await reader.ReadAsync(cancellationToken))
        {
            tracers.Add(new TracerResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                DateOnly.FromDateTime(reader.GetDateTime(3)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                reader.GetString(4),
                reader.GetString(5)));
        }

        return await WriteJsonAsync(request, HttpStatusCode.OK, tracers, cancellationToken);
    }

    [Function(nameof(CreateTracer))]
    public async Task<HttpResponseData> CreateTracer(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "tracers")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        var body = await ReadJsonBodyAsync<CreateTracerRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || string.IsNullOrWhiteSpace(body.Name)
            || body.Name.Trim().Length > 120
            || string.IsNullOrWhiteSpace(body.Department)
            || body.Department.Trim().Length > 120
            || !DateOnly.TryParse(body.ScheduledDate, CultureInfo.InvariantCulture, out var scheduledDate))
        {
            return await WriteJsonAsync(
                request,
                HttpStatusCode.BadRequest,
                new { error = "Provide a facilityId, name, department, and valid scheduledDate." },
                cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        var id = Guid.NewGuid();
        TracerResponse tracer;
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var command = connection.CreateCommand())
        {
            command.CommandText =
            """
            INSERT INTO tracers (id, facility_id, name, department, scheduled_date, status, tracer_type)
            VALUES ($1, $2, $3, $4, $5, 'Planned', 'Care journey')
            RETURNING id, name, department, scheduled_date, status, tracer_type
            """;
            command.Transaction = transaction;
            command.Parameters.AddWithValue("id", id);
            command.Parameters.AddWithValue("facilityId", access!.FacilityId);
            command.Parameters.AddWithValue("name", body.Name.Trim());
            command.Parameters.AddWithValue("department", body.Department.Trim());
            command.Parameters.AddWithValue("scheduledDate", scheduledDate);

            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            tracer = new TracerResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                DateOnly.FromDateTime(reader.GetDateTime(3)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                reader.GetString(4),
                reader.GetString(5));
        }
        await WriteAuditEventAsync(
            connection, transaction, access!, "create", "tracer", id, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await WriteJsonAsync(request, HttpStatusCode.Created, tracer, cancellationToken);
    }

    [Function(nameof(UpdateTracer))]
    public async Task<HttpResponseData> UpdateTracer(
        [HttpTrigger(AuthorizationLevel.Anonymous, "patch", Route = "tracers/{tracerId}")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetRouteId(request, "tracerId", out var tracerId))
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.BadRequest, new { error = "A valid tracerId is required." }, cancellationToken);
        }

        var body = await ReadJsonBodyAsync<UpdateTracerRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || body.Status is not ("Planned" or "In progress" or "Complete"))
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.BadRequest, new { error = "Provide a facilityId and supported status." }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText =
            """
            UPDATE tracers
            SET status = $1
            WHERE id = $2 AND facility_id = $3
            RETURNING id
            """;
        command.Transaction = transaction;
        command.Parameters.AddWithValue("status", body.Status);
        command.Parameters.AddWithValue("tracerId", tracerId);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        var updatedId = await command.ExecuteScalarAsync(cancellationToken);
        if (updatedId is null)
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.NotFound, new { error = "Tracer not found for this facility." }, cancellationToken);
        }

        await WriteAuditEventAsync(
            connection, transaction, access, "update_status", "tracer", tracerId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return await WriteJsonAsync(
            request, HttpStatusCode.OK, new { id = tracerId, status = body.Status }, cancellationToken);
    }

    [Function(nameof(ListActions))]
    public async Task<HttpResponseData> ListActions(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "actions")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetFacilityId(request, out var facilityId, out var error))
        {
            return await WriteJsonAsync(request, HttpStatusCode.BadRequest, new { error }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, facilityId, write: false, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT id, title, department, owner, due_date, status, effectiveness_checked_at
            FROM corrective_actions
            WHERE facility_id = $1
            ORDER BY due_date, created_at
            """);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var actions = new List<ActionResponse>();
        while (await reader.ReadAsync(cancellationToken))
        {
            actions.Add(new ActionResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                DateOnly.FromDateTime(reader.GetDateTime(4)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                reader.GetString(5),
                reader.IsDBNull(6) ? null : reader.GetFieldValue<DateTimeOffset>(6).ToString("O", CultureInfo.InvariantCulture)));
        }

        return await WriteJsonAsync(request, HttpStatusCode.OK, actions, cancellationToken);
    }

    [Function(nameof(UpdateAction))]
    public async Task<HttpResponseData> UpdateAction(
        [HttpTrigger(AuthorizationLevel.Anonymous, "patch", Route = "actions/{actionId}")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetRouteId(request, "actionId", out var actionId))
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.BadRequest, new { error = "A valid actionId is required." }, cancellationToken);
        }

        var body = await ReadJsonBodyAsync<UpdateActionRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || body.Status is not ("Open" or "In review" or "Complete")
            || body.Status == "Complete" && !body.EffectivenessChecked)
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.BadRequest, new { error = "Provide a facilityId and supported status." }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText =
            """
            UPDATE corrective_actions
            SET status = $1,
                effectiveness_checked_at = CASE
                    WHEN $2 THEN COALESCE(effectiveness_checked_at, now())
                    ELSE NULL
                END
            WHERE id = $3 AND facility_id = $4
            RETURNING id, effectiveness_checked_at
            """;
        command.Transaction = transaction;
        command.Parameters.AddWithValue("status", body.Status);
        command.Parameters.AddWithValue("effectivenessChecked", body.EffectivenessChecked);
        command.Parameters.AddWithValue("actionId", actionId);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        Guid updatedId;
        DateTimeOffset? effectivenessCheckedAt;
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            if (!await reader.ReadAsync(cancellationToken))
            {
                return await WriteJsonAsync(
                    request, HttpStatusCode.NotFound, new { error = "Action not found for this facility." }, cancellationToken);
            }

            updatedId = reader.GetGuid(0);
            effectivenessCheckedAt = reader.IsDBNull(1) ? null : reader.GetFieldValue<DateTimeOffset>(1);
        }

        await WriteAuditEventAsync(
            connection, transaction, access, "update_status", "corrective_action", actionId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return await WriteJsonAsync(
            request,
            HttpStatusCode.OK,
            new
            {
                id = updatedId,
                status = body.Status,
                effectivenessCheckedAt = effectivenessCheckedAt?.ToString("O", CultureInfo.InvariantCulture),
            },
            cancellationToken);
    }

    [Function(nameof(CreateFindingAndAction))]
    public async Task<HttpResponseData> CreateFindingAndAction(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "findings")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        var body = await ReadJsonBodyAsync<CreateFindingAndActionRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || (body.SurveyId is null) == (body.TracerId is null)
            || string.IsNullOrWhiteSpace(body.Summary)
            || body.Summary.Trim().Length > 240
            || string.IsNullOrWhiteSpace(body.Title)
            || body.Title.Trim().Length > 240
            || string.IsNullOrWhiteSpace(body.Department)
            || body.Department.Trim().Length > 120
            || string.IsNullOrWhiteSpace(body.Owner)
            || body.Owner.Trim().Length > 160
            || !DateOnly.TryParseExact(
                body.DueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var dueDate))
        {
            return await WriteJsonAsync(
                request,
                HttpStatusCode.BadRequest,
                new { error = "Provide a valid source activity, finding summary, action details, and due date." },
                cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        var sourceExists = body.SurveyId is not null
            ? await ActivityExistsAsync("surveys", body.SurveyId.Value, body.FacilityId, cancellationToken)
            : await ActivityExistsAsync("tracers", body.TracerId!.Value, body.FacilityId, cancellationToken);
        if (!sourceExists)
        {
            return await WriteJsonAsync(
                request, HttpStatusCode.NotFound, new { error = "The selected source activity was not found." }, cancellationToken);
        }

        var findingId = Guid.NewGuid();
        var actionId = Guid.NewGuid();
        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var findingCommand = connection.CreateCommand())
        {
            findingCommand.CommandText =
                """
                INSERT INTO findings (id, facility_id, survey_id, tracer_id, summary, department)
                VALUES ($1, $2, $3, $4, $5, $6)
                """;
            findingCommand.Transaction = transaction;
            findingCommand.Parameters.AddWithValue("id", findingId);
            findingCommand.Parameters.AddWithValue("facilityId", access!.FacilityId);
            findingCommand.Parameters.AddWithValue("surveyId", (object?)body.SurveyId ?? DBNull.Value);
            findingCommand.Parameters.AddWithValue("tracerId", (object?)body.TracerId ?? DBNull.Value);
            findingCommand.Parameters.AddWithValue("summary", body.Summary.Trim());
            findingCommand.Parameters.AddWithValue("department", body.Department.Trim());
            await findingCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var actionCommand = connection.CreateCommand())
        {
            actionCommand.CommandText =
                """
                INSERT INTO corrective_actions
                    (id, facility_id, finding_id, title, department, owner, due_date, status)
                VALUES ($1, $2, $3, $4, $5, $6, $7, 'Open')
                """;
            actionCommand.Transaction = transaction;
            actionCommand.Parameters.AddWithValue("id", actionId);
            actionCommand.Parameters.AddWithValue("facilityId", access!.FacilityId);
            actionCommand.Parameters.AddWithValue("findingId", findingId);
            actionCommand.Parameters.AddWithValue("title", body.Title.Trim());
            actionCommand.Parameters.AddWithValue("department", body.Department.Trim());
            actionCommand.Parameters.AddWithValue("owner", body.Owner.Trim());
            actionCommand.Parameters.AddWithValue("dueDate", dueDate);
            await actionCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await WriteAuditEventAsync(
            connection, transaction, access!, "create", "finding", findingId, cancellationToken);
        await WriteAuditEventAsync(
            connection, transaction, access!, "create", "corrective_action", actionId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await WriteJsonAsync(
            request,
            HttpStatusCode.Created,
            new ActionResponse(
                actionId,
                body.Title.Trim(),
                body.Department.Trim(),
                body.Owner.Trim(),
                dueDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                "Open",
                null),
            cancellationToken);
    }

    private async Task<bool> ActivityExistsAsync(
        string tableName,
        Guid activityId,
        Guid facilityId,
        CancellationToken cancellationToken)
    {
        if (tableName is not ("surveys" or "tracers"))
        {
            throw new ArgumentOutOfRangeException(nameof(tableName));
        }

        await using var command = dataSource.CreateCommand(
            $"SELECT EXISTS (SELECT 1 FROM {tableName} WHERE id = $1 AND facility_id = $2)");
        command.Parameters.AddWithValue("activityId", activityId);
        command.Parameters.AddWithValue("facilityId", facilityId);
        return (bool)(await command.ExecuteScalarAsync(cancellationToken) ?? false);
    }

    [Function(nameof(ListCrosswalks))]
    public async Task<HttpResponseData> ListCrosswalks(
        [HttpTrigger(AuthorizationLevel.Anonymous, "get", Route = "crosswalks")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetFacilityId(request, out var facilityId, out var error))
        {
            return await WriteJsonAsync(request, HttpStatusCode.BadRequest, new { error }, cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, facilityId, write: false, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT entry.id, entry.topic, entry.department,
                   COALESCE(cms.title, 'CMS source needed'),
                   COALESCE(accreditation.title, 'Customer source needed'),
                   entry.review_status, cms.source_url, cms.revision, cms.effective_date
            FROM crosswalk_entries AS entry
            LEFT JOIN source_documents AS cms
                ON cms.facility_id = entry.facility_id
                AND cms.id = entry.cms_source_document_id
            LEFT JOIN source_documents AS accreditation
                ON accreditation.facility_id = entry.facility_id
                AND accreditation.id = entry.accreditation_source_document_id
            WHERE entry.facility_id = $1
            ORDER BY entry.created_at DESC
            """);
        command.Parameters.AddWithValue("facilityId", access!.FacilityId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);

        var entries = new List<CrosswalkResponse>();
        while (await reader.ReadAsync(cancellationToken))
        {
            entries.Add(new CrosswalkResponse(
                reader.GetGuid(0),
                reader.GetString(1),
                reader.GetString(2),
                reader.GetString(3),
                reader.GetString(4),
                reader.GetString(5),
                reader.IsDBNull(6) ? null : reader.GetString(6),
                reader.IsDBNull(7) ? null : reader.GetString(7),
                reader.IsDBNull(8) ? null : DateOnly.FromDateTime(reader.GetDateTime(8))
                    .ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)));
        }

        return await WriteJsonAsync(request, HttpStatusCode.OK, entries, cancellationToken);
    }

    [Function(nameof(CreateCrosswalk))]
    public async Task<HttpResponseData> CreateCrosswalk(
        [HttpTrigger(AuthorizationLevel.Anonymous, "post", Route = "crosswalks")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        var body = await ReadJsonBodyAsync<CreateCrosswalkRequest>(request, cancellationToken);
        if (body is null
            || body.FacilityId == Guid.Empty
            || string.IsNullOrWhiteSpace(body.Topic)
            || body.Topic.Trim().Length > 160
            || string.IsNullOrWhiteSpace(body.Department)
            || body.Department.Trim().Length > 120
            || string.IsNullOrWhiteSpace(body.SourceReference)
            || body.SourceReference.Trim().Length > 120
            || body.Revision?.Trim().Length > 80
            || !Uri.TryCreate(body.SourceUrl, UriKind.Absolute, out var sourceUri)
            || sourceUri.Scheme != Uri.UriSchemeHttps
            || (!string.IsNullOrWhiteSpace(body.AccreditationSource) && !body.AccreditationAuthorized)
            || !string.IsNullOrWhiteSpace(body.AccreditationSource) && body.AccreditationSource.Trim().Length > 120
            || body.EffectiveDate is not null
                && !DateOnly.TryParseExact(body.EffectiveDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
        {
            return await WriteJsonAsync(
                request,
                HttpStatusCode.BadRequest,
                new { error = "Provide valid source details; HTTPS citations and an authorization confirmation are required." },
                cancellationToken);
        }

        var (access, authorizationError) = await AuthorizeFacilityAsync(
            request, body.FacilityId, write: true, cancellationToken);
        if (authorizationError is not null)
        {
            return authorizationError;
        }

        var entryId = Guid.NewGuid();
        var cmsSourceId = Guid.NewGuid();
        var accreditationSourceId = string.IsNullOrWhiteSpace(body.AccreditationSource) ? (Guid?)null : Guid.NewGuid();
        DateOnly? effectiveDate = body.EffectiveDate is null
            ? null
            : DateOnly.ParseExact(body.EffectiveDate, "yyyy-MM-dd", CultureInfo.InvariantCulture);

        await using var connection = await dataSource.OpenConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        await using (var cmsCommand = connection.CreateCommand())
        {
            cmsCommand.CommandText =
            """
            INSERT INTO source_documents
                (id, facility_id, source_kind, title, source_identifier, source_url, revision, effective_date, reviewed_at)
            VALUES ($1, $2, 'cms_public', $3, $4, $5, $6, $7, NULL)
            """;
            cmsCommand.Transaction = transaction;
            cmsCommand.Parameters.AddWithValue("id", cmsSourceId);
            cmsCommand.Parameters.AddWithValue("facilityId", access!.FacilityId);
            cmsCommand.Parameters.AddWithValue("title", body.SourceReference.Trim());
            cmsCommand.Parameters.AddWithValue("identifier", body.SourceReference.Trim());
            cmsCommand.Parameters.AddWithValue("url", sourceUri.AbsoluteUri);
            cmsCommand.Parameters.AddWithValue("revision", (object?)body.Revision?.Trim() ?? DBNull.Value);
            cmsCommand.Parameters.AddWithValue("effectiveDate", (object?)effectiveDate ?? DBNull.Value);
            await cmsCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        if (accreditationSourceId is not null)
        {
            await using var accreditationCommand = connection.CreateCommand();
            accreditationCommand.CommandText =
                """
                INSERT INTO source_documents
                    (id, facility_id, source_kind, title, rights_note)
                VALUES ($1, $2, 'licensed_accreditation', $3, 'User confirmed authorization to use this reference.')
                """;
            accreditationCommand.Transaction = transaction;
            accreditationCommand.Parameters.AddWithValue("id", accreditationSourceId.Value);
            accreditationCommand.Parameters.AddWithValue("facilityId", access!.FacilityId);
            accreditationCommand.Parameters.AddWithValue("title", body.AccreditationSource!.Trim());
            await accreditationCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await using (var entryCommand = connection.CreateCommand())
        {
            entryCommand.CommandText =
            """
            INSERT INTO crosswalk_entries
                (id, facility_id, topic, department, cms_source_document_id,
                 accreditation_source_document_id, review_status)
            VALUES ($1, $2, $3, $4, $5, $6, 'In review')
            """;
            entryCommand.Transaction = transaction;
            entryCommand.Parameters.AddWithValue("id", entryId);
            entryCommand.Parameters.AddWithValue("facilityId", access!.FacilityId);
            entryCommand.Parameters.AddWithValue("topic", body.Topic.Trim());
            entryCommand.Parameters.AddWithValue("department", body.Department.Trim());
            entryCommand.Parameters.AddWithValue("cmsSourceDocumentId", cmsSourceId);
            entryCommand.Parameters.AddWithValue(
                "accreditationSourceDocumentId", (object?)accreditationSourceId ?? DBNull.Value);
            await entryCommand.ExecuteNonQueryAsync(cancellationToken);
        }

        await WriteAuditEventAsync(
            connection, transaction, access!, "create", "crosswalk_entry", entryId, cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await WriteJsonAsync(
            request,
            HttpStatusCode.Created,
            new CrosswalkResponse(
                entryId,
                body.Topic.Trim(),
                body.Department.Trim(),
                body.SourceReference.Trim(),
                string.IsNullOrWhiteSpace(body.AccreditationSource)
                    ? "Customer source needed"
                    : body.AccreditationSource.Trim(),
                "In review",
                sourceUri.AbsoluteUri,
                    string.IsNullOrWhiteSpace(body.Revision) ? null : body.Revision.Trim(),
                effectiveDate?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)),
            cancellationToken);
    }

    private static bool TryGetFacilityId(HttpRequestData request, out Guid facilityId, out string error)
    {
        var values = System.Web.HttpUtility.ParseQueryString(request.Url.Query);
        if (Guid.TryParse(values["facilityId"], out facilityId) && facilityId != Guid.Empty)
        {
            error = string.Empty;
            return true;
        }

        error = "A valid facilityId query parameter is required.";
        return false;
    }

    private static bool TryGetRouteId(HttpRequestData request, string key, out Guid id)
    {
        var bindingData = request.FunctionContext.BindingContext.BindingData;
        if (bindingData.TryGetValue(key, out var value)
            && Guid.TryParse(value?.ToString(), out id))
        {
            return true;
        }

        id = Guid.Empty;
        return false;
    }

    private async Task<(FacilityAccess? Access, HttpResponseData? Error)> AuthorizeFacilityAsync(
        HttpRequestData request,
        Guid facilityId,
        bool write,
        CancellationToken cancellationToken)
    {
        if (!authentication.IsConfigured)
        {
            return (null, await WriteJsonAsync(
                request,
                HttpStatusCode.ServiceUnavailable,
                new { error = "Entra authentication is not configured for this API." },
                cancellationToken));
        }

        var user = await authentication.AuthenticateAsync(request, cancellationToken);
        if (user is null)
        {
            return (null, await WriteJsonAsync(
                request,
                HttpStatusCode.Unauthorized,
                new { error = "A valid hospital sign-in is required." },
                cancellationToken));
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT organization_id, role
            FROM facility_memberships
            WHERE facility_id = $1 AND entra_tenant_id = $2 AND entra_object_id = $3
            """);
        command.Parameters.AddWithValue("facilityId", facilityId);
        command.Parameters.AddWithValue("tenantId", user.TenantId);
        command.Parameters.AddWithValue("objectId", user.ObjectId);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        if (!await reader.ReadAsync(cancellationToken))
        {
            return (null, await WriteJsonAsync(
                request,
                HttpStatusCode.Forbidden,
                new { error = "You are not assigned to this facility." },
                cancellationToken));
        }

        var organizationId = reader.GetGuid(0);
        var role = reader.GetString(1);
        if (write && role is not ("admin" or "compliance_lead" or "department_owner"))
        {
            return (null, await WriteJsonAsync(
                request,
                HttpStatusCode.Forbidden,
                new { error = "Your facility role does not allow this change." },
                cancellationToken));
        }

        return (new FacilityAccess(
            facilityId,
            organizationId,
            $"{user.TenantId:D}:{user.ObjectId:D}"), null);
    }

    private async Task WriteAuditEventAsync(
        NpgsqlConnection connection,
        NpgsqlTransaction transaction,
        FacilityAccess access,
        string action,
        string entityType,
        Guid entityId,
        CancellationToken cancellationToken)
    {
        await using var command = connection.CreateCommand();
        command.CommandText =
            """
            INSERT INTO audit_events (id, organization_id, facility_id, actor_id, action, entity_type, entity_id)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            """;
        command.Transaction = transaction;
        command.Parameters.AddWithValue("id", Guid.NewGuid());
        command.Parameters.AddWithValue("organizationId", access.OrganizationId);
        command.Parameters.AddWithValue("facilityId", access.FacilityId);
        command.Parameters.AddWithValue("actorId", access.ActorId);
        command.Parameters.AddWithValue("action", action);
        command.Parameters.AddWithValue("entityType", entityType);
        command.Parameters.AddWithValue("entityId", entityId);
        await command.ExecuteNonQueryAsync(cancellationToken);
    }

    private static async Task<T?> ReadJsonBodyAsync<T>(
        HttpRequestData request,
        CancellationToken cancellationToken)
    {
        try
        {
            return await request.ReadFromJsonAsync<T>(cancellationToken);
        }
        catch (JsonException)
        {
            return default;
        }
    }

    private static async Task<HttpResponseData> WriteJsonAsync(
        HttpRequestData request,
        HttpStatusCode statusCode,
        object value,
        CancellationToken cancellationToken)
    {
        var response = request.CreateResponse(statusCode);
        response.Headers.Add("Content-Type", "application/json; charset=utf-8");
        await JsonSerializer.SerializeAsync(response.Body, value, JsonOptions, cancellationToken);
        return response;
    }

    public sealed record CreateSurveyRequest(Guid FacilityId, string Name, string Department, string ScheduledDate);
    public sealed record UpdateSurveyRequest(Guid FacilityId, string Status, int Progress);
    public sealed record CreateTracerRequest(Guid FacilityId, string Name, string Department, string ScheduledDate);
    public sealed record UpdateTracerRequest(Guid FacilityId, string Status);
    public sealed record UpdateActionRequest(Guid FacilityId, string Status, bool EffectivenessChecked);
    public sealed record CreateFindingAndActionRequest(
        Guid FacilityId,
        Guid? SurveyId,
        Guid? TracerId,
        string Summary,
        string Title,
        string Department,
        string Owner,
        string DueDate);
    public sealed record CreateCrosswalkRequest(
        Guid FacilityId,
        string Topic,
        string Department,
        string SourceReference,
        string SourceUrl,
        string? Revision,
        string? EffectiveDate,
        string? AccreditationSource,
        bool AccreditationAuthorized);
    public sealed record SurveyResponse(Guid Id, string Name, string Department, string ScheduledDate, string Status, int Progress);
    public sealed record TracerResponse(Guid Id, string Name, string Department, string ScheduledDate, string Status, string Kind);
    public sealed record ActionResponse(
        Guid Id,
        string Title,
        string Department,
        string Owner,
        string DueDate,
        string Status,
        string? EffectivenessCheckedAt);
    public sealed record CrosswalkResponse(
        Guid Id,
        string Topic,
        string Department,
        string CmsSource,
        string AccreditationSource,
        string ReviewStatus,
        string? SourceUrl,
        string? Revision,
        string? EffectiveDate);
    private sealed record FacilityAccess(Guid FacilityId, Guid OrganizationId, string ActorId);
}
