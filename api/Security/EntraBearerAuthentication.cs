using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.Azure.Functions.Worker.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using FunctionsHttpRequestData = Microsoft.Azure.Functions.Worker.Http.HttpRequestData;

namespace HospitalCompliance.Functions.Security;

public sealed class EntraBearerAuthentication
{
    private readonly string? _tenantId;
    private readonly string? _clientId;
    private readonly string? _audience;
    private readonly string? _requiredScope;
    private readonly ConfigurationManager<OpenIdConnectConfiguration>? _configurationManager;

    public EntraBearerAuthentication(IConfiguration configuration)
    {
        var configuredTenantId = configuration["ENTRA_TENANT_ID"];
        _clientId = configuration["ENTRA_ALLOWED_CLIENT_ID"];
        _audience = configuration["ENTRA_API_AUDIENCE"];
        _requiredScope = configuration["ENTRA_REQUIRED_SCOPE"];
        if (Guid.TryParse(configuredTenantId, out var tenantId)
            && Guid.TryParse(_clientId, out var clientId)
            && !string.IsNullOrWhiteSpace(_audience)
            && !string.IsNullOrWhiteSpace(_requiredScope))
        {
            _tenantId = tenantId.ToString("D");
            _clientId = clientId.ToString("D");
            var authority = $"https://login.microsoftonline.com/{tenantId:D}/v2.0";
            _configurationManager = new ConfigurationManager<OpenIdConnectConfiguration>(
                $"{authority}/.well-known/openid-configuration",
                new OpenIdConnectConfigurationRetriever(),
                new HttpDocumentRetriever { RequireHttps = true });
        }
    }

    public bool IsConfigured =>
        _configurationManager is not null
        && _tenantId is not null
        && _clientId is not null
        && _audience is not null
        && _requiredScope is not null;

    public async Task<AuthenticatedUser?> AuthenticateAsync(
        FunctionsHttpRequestData request,
        CancellationToken cancellationToken)
    {
        if (_configurationManager is null || _tenantId is null || _clientId is null
            || _audience is null || _requiredScope is null
            || !request.Headers.TryGetValues("Authorization", out var values))
        {
            return null;
        }

        var headers = values.ToArray();
        if (headers.Length != 1
            || !headers[0].StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var token = headers[0]["Bearer ".Length..].Trim();
        if (token.Length == 0)
        {
            return null;
        }

        var metadata = await _configurationManager.GetConfigurationAsync(cancellationToken);
        var validationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = metadata.Issuer,
            ValidateAudience = true,
            ValidAudience = _audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKeys = metadata.SigningKeys,
            ValidateLifetime = true,
            RequireExpirationTime = true,
            RequireSignedTokens = true,
            ValidAlgorithms = [SecurityAlgorithms.RsaSha256],
            ClockSkew = TimeSpan.FromMinutes(2),
        };

        var tokenHandler = new JwtSecurityTokenHandler { MapInboundClaims = false };
        ClaimsPrincipal principal;
        try
        {
            principal = tokenHandler.ValidateToken(token, validationParameters, out _);
        }
        catch (Exception exception) when (
            exception is SecurityTokenException
            or ArgumentException
            or FormatException)
        {
            return null;
        }

        var tenantClaim = principal.FindFirst("tid")?.Value;
        var objectId = principal.FindFirst("oid")?.Value;
        var clientClaim = principal.FindFirst("azp")?.Value ?? principal.FindFirst("appid")?.Value;
        var scopes = principal.FindFirst("scp")?.Value?.Split(
            ' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries) ?? [];
        if (!Guid.TryParse(tenantClaim, out var tokenTenantId)
            || !Guid.TryParse(objectId, out var tokenObjectId)
            || !string.Equals(tokenTenantId.ToString("D"), _tenantId, StringComparison.OrdinalIgnoreCase)
            || !Guid.TryParse(clientClaim, out var tokenClientId)
            || !string.Equals(tokenClientId.ToString("D"), _clientId, StringComparison.OrdinalIgnoreCase)
            || !scopes.Contains(_requiredScope, StringComparer.Ordinal))
        {
            return null;
        }

        return new AuthenticatedUser(tokenTenantId, tokenObjectId);
    }
}

public sealed record AuthenticatedUser(Guid TenantId, Guid ObjectId);
