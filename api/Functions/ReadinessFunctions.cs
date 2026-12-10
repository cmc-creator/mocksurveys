using System.Globalization;
using System.Net;
using System.Text.Json;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Azure.Functions.Worker.Http;
using Npgsql;

namespace HospitalCompliance.Functions;

public sealed class ReadinessFunctions(NpgsqlDataSource dataSource)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Function(nameof(ListSurveys))]
    public async Task<HttpResponseData> ListSurveys(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "surveys")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetFacilityId(request, out var facilityId, out var error))
        {
            return await WriteJsonAsync(request, HttpStatusCode.BadRequest, new { error }, cancellationToken);
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT id, name, department, scheduled_date, status, progress
            FROM surveys
            WHERE facility_id = $1
            ORDER BY scheduled_date DESC, created_at DESC
            """);
        command.Parameters.AddWithValue("facilityId", facilityId);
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
        [HttpTrigger(AuthorizationLevel.Function, "post", Route = "surveys")] HttpRequestData request,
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

        var id = Guid.NewGuid();
        await using var command = dataSource.CreateCommand(
            """
            INSERT INTO surveys (id, facility_id, name, department, scheduled_date, status, progress)
            VALUES ($1, $2, $3, $4, $5, 'Scheduled', 0)
            RETURNING id, name, department, scheduled_date, status, progress
            """);
        command.Parameters.AddWithValue("id", id);
        command.Parameters.AddWithValue("facilityId", body.FacilityId);
        command.Parameters.AddWithValue("name", body.Name.Trim());
        command.Parameters.AddWithValue("department", body.Department.Trim());
        command.Parameters.AddWithValue("scheduledDate", scheduledDate);

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);
        var survey = new SurveyResponse(
            reader.GetGuid(0),
            reader.GetString(1),
            reader.GetString(2),
            DateOnly.FromDateTime(reader.GetDateTime(3)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            reader.GetString(4),
            reader.GetInt32(5));

        return await WriteJsonAsync(request, HttpStatusCode.Created, survey, cancellationToken);
    }

    [Function(nameof(ListTracers))]
    public async Task<HttpResponseData> ListTracers(
        [HttpTrigger(AuthorizationLevel.Function, "get", Route = "tracers")] HttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (!TryGetFacilityId(request, out var facilityId, out var error))
        {
            return await WriteJsonAsync(request, HttpStatusCode.BadRequest, new { error }, cancellationToken);
        }

        await using var command = dataSource.CreateCommand(
            """
            SELECT id, name, department, scheduled_date, status, tracer_type
            FROM tracers
            WHERE facility_id = $1
            ORDER BY scheduled_date DESC, created_at DESC
            """);
        command.Parameters.AddWithValue("facilityId", facilityId);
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
        [HttpTrigger(AuthorizationLevel.Function, "post", Route = "tracers")] HttpRequestData request,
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

        var id = Guid.NewGuid();
        await using var command = dataSource.CreateCommand(
            """
            INSERT INTO tracers (id, facility_id, name, department, scheduled_date, status, tracer_type)
            VALUES ($1, $2, $3, $4, $5, 'Planned', 'Care journey')
            RETURNING id, name, department, scheduled_date, status, tracer_type
            """);
        command.Parameters.AddWithValue("id", id);
        command.Parameters.AddWithValue("facilityId", body.FacilityId);
        command.Parameters.AddWithValue("name", body.Name.Trim());
        command.Parameters.AddWithValue("department", body.Department.Trim());
        command.Parameters.AddWithValue("scheduledDate", scheduledDate);

        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        await reader.ReadAsync(cancellationToken);
        var tracer = new TracerResponse(
            reader.GetGuid(0),
            reader.GetString(1),
            reader.GetString(2),
            DateOnly.FromDateTime(reader.GetDateTime(3)).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            reader.GetString(4),
            reader.GetString(5));

        return await WriteJsonAsync(request, HttpStatusCode.Created, tracer, cancellationToken);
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
    public sealed record CreateTracerRequest(Guid FacilityId, string Name, string Department, string ScheduledDate);
    public sealed record SurveyResponse(Guid Id, string Name, string Department, string ScheduledDate, string Status, int Progress);
    public sealed record TracerResponse(Guid Id, string Name, string Department, string ScheduledDate, string Status, string Kind);
}
