using System;
using System.Collections.Generic;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Hosting;
using cartservice.cartstore;
using cartservice.services;
using cartservice.observability;
using Microsoft.Extensions.Caching.StackExchangeRedis;
using OpenTelemetry;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

namespace cartservice
{
    public class Startup
    {
    /// <summary>
    /// Initialise une nouvelle instance de la classe Startup avec la configuration spécifiée.
    /// </summary>
    /// <param name="configuration">Configuration de l'application.</param>
    public Startup(IConfiguration configuration)
        {
            Configuration = configuration;
        }

    /// <summary>
    /// Obtient la configuration de l'application.
    /// </summary>
    public IConfiguration Configuration { get; }
        
    /// <summary>
    /// Configure les services et l'injection de dépendances pour l'application, y compris OpenTelemetry, le stockage du panier, la santé et gRPC.
    /// </summary>
    /// <param name="services">Collection de services à configurer.</param>
    public void ConfigureServices(IServiceCollection services)
        {
            string redisAddress = Configuration["REDIS_ADDR"];
            string spannerProjectId = Configuration["SPANNER_PROJECT"];
            string spannerConnectionString = Configuration["SPANNER_CONNECTION_STRING"];
            string alloyDBConnectionString = Configuration["ALLOYDB_PRIMARY_IP"];

            if (!string.IsNullOrEmpty(redisAddress))
            {
                services.AddStackExchangeRedisCache(options =>
                {
                    options.Configuration = redisAddress;
                });
                services.AddSingleton<ICartStore, RedisCartStore>();
            }
            else if (!string.IsNullOrEmpty(spannerProjectId) || !string.IsNullOrEmpty(spannerConnectionString))
            {
                services.AddSingleton<ICartStore, SpannerCartStore>();
            }
            else if (!string.IsNullOrEmpty(alloyDBConnectionString))
            {
                Console.WriteLine("Creating AlloyDB cart store");
                services.AddSingleton<ICartStore, AlloyDBCartStore>();
            }
            else
            {
                Console.WriteLine("Redis cache host(hostname+port) was not specified. Starting a cart service using in memory store");
                services.AddDistributedMemoryCache();
                services.AddSingleton<ICartStore, RedisCartStore>();
            }

            Console.WriteLine("🔧 Configuring OpenTelemetry for CartService...");
            
            services.AddOpenTelemetry()
                .ConfigureResource(resource => ResourceBuilder.CreateDefault()
                    .AddService("CartService", serviceNamespace: "microservices-demo", serviceVersion: "1.0.0"))
                .WithTracing(tracing => tracing.ConfigureTracing(Configuration))
                .WithMetrics(metrics => metrics.ConfigureMetrics(Configuration));

            CartMetrics.HealthChecksTotal.Add(1, new KeyValuePair<string, object?>[] { new("status", "Healthy") });

            services.AddHealthChecks()
                .AddCheck("cart_service", () => HealthCheckResult.Healthy("CartService is running"));

            services.AddGrpc();

            Console.WriteLine("✅ OpenTelemetry configuration completed for CartService");
        }

    /// <summary>
    /// Configure le pipeline HTTP de l'application, les endpoints gRPC, Prometheus et les vérifications de santé.
    /// </summary>
    /// <param name="app">Application builder.</param>
    /// <param name="env">Environnement d'hébergement web.</param>
    public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
        {
            if (env.IsDevelopment())
            {
                app.UseDeveloperExceptionPage();
            }

            app.UseRouting();

            app.UseEndpoints(endpoints =>
            {
                endpoints.MapGrpcService<CartService>();
                endpoints.MapGrpcService<cartservice.services.HealthCheckService>();
                
                endpoints.MapPrometheusScrapingEndpoint();

                endpoints.MapHealthChecks("/health", new HealthCheckOptions
                {
                    ResponseWriter = async (context, report) =>
                    {
                        CartMetrics.HealthChecksTotal.Add(1, new KeyValuePair<string, object?>[] { new("status", report.Status.ToString()) });
                        await context.Response.WriteAsync($"Health Status: {report.Status}");
                    }
                });

                endpoints.MapGet("/", async context =>
                {
                    await context.Response.WriteAsync("Communication with gRPC endpoints must be made through a gRPC client. To learn how to create a client, visit: https://go.microsoft.com/fwlink/?linkid=2086909");
                });
            });
        }
    }
}
