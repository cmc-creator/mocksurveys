using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;
using HospitalCompliance.Functions.Security;

var host = new HostBuilder()
    .ConfigureFunctionsWebApplication()
    .ConfigureServices((context, services) =>
    {
        var connectionString = context.Configuration["POSTGRES_CONNECTION_STRING"];
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            throw new InvalidOperationException("POSTGRES_CONNECTION_STRING must be configured.");
        }

        services.AddSingleton(NpgsqlDataSource.Create(connectionString));
        services.AddSingleton<EntraBearerAuthentication>();
    })
    .Build();

host.Run();
