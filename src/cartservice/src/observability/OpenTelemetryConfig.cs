// Copyright 2025 Google LLC
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//      http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

using System;
using System.Collections.Generic;
using Microsoft.Extensions.Configuration;
using OpenTelemetry;
using OpenTelemetry.Exporter;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;
using cartservice.observability;

namespace cartservice.observability
{
    /// <summary>
    /// Configuración centralizada de OpenTelemetry para CartService
    /// Compatible con la arquitectura existente de microservices-demo
    /// </summary>
    public static class OpenTelemetryConfig
    {
        /// <summary>
        /// Configura OpenTelemetry Tracing para CartService
        /// </summary>
        public static TracerProviderBuilder ConfigureTracing(this TracerProviderBuilder builder, IConfiguration configuration)
        {
            var tracingEnabled = configuration.GetValue<bool>("Observability:TracingEnabled", true);
            
            if (!tracingEnabled)
            {
                Console.WriteLine("❌ OpenTelemetry Tracing DISABLED");
                return builder;
            }

            var otlpEndpoint = configuration.GetValue<string>("Observability:OtlpEndpoint", 
                "http://otel-collector.observability.svc.cluster.local:4317");
                
            Console.WriteLine($"🔄 Configuring OpenTelemetry Tracing - OTLP Endpoint: {otlpEndpoint}");

            return builder
                .AddSource(CartMetrics.ActivitySource.Name)
                .SetResourceBuilder(CreateResource())
                .AddAspNetCoreInstrumentation(options =>
                {
                    options.Filter = (req) => !req.Request.Path.StartsWithSegments("/metrics");
                })
                .AddGrpcClientInstrumentation(options =>
                {
                    // Manejo manual de excepciones en gRPC
                    // Configurar el cliente gRPC para capturar excepciones manualmente.
                })
                .AddHttpClientInstrumentation()
                .AddRedisInstrumentation()  // 🔥 INSTRUMENTACIÓN DE REDIS AUTOMÁTICA
                .AddOtlpExporter(options =>
                {
                    options.Endpoint = new Uri(otlpEndpoint);
                    options.Protocol = OtlpExportProtocol.Grpc;
                });
        }

        /// <summary>
        /// Configura OpenTelemetry Metrics para CartService
        /// </summary>
        public static MeterProviderBuilder ConfigureMetrics(this MeterProviderBuilder builder, IConfiguration configuration)
        {
            var metricsEnabled = configuration.GetValue<bool>("Observability:MetricsEnabled", true);
            
            if (!metricsEnabled)
            {
                Console.WriteLine("❌ OpenTelemetry Metrics DISABLED");
                return builder;
            }

            Console.WriteLine("🔄 Configuring OpenTelemetry Metrics with Prometheus exporter");

            return builder
                .AddMeter(CartMetrics.ServiceName)
                .SetResourceBuilder(CreateResource())
                .AddAspNetCoreInstrumentation()
                .AddHttpClientInstrumentation()
                .AddRuntimeInstrumentation()  // Métricas de runtime .NET
                .AddPrometheusExporter();  // 🔥 EXPORTADOR PROMETHEUS PARA COMPATIBILIDAD
        }

        /// <summary>
        /// Crea la configuración de Resource para identificar el servicio
        /// </summary>
        private static ResourceBuilder CreateResource()
        {
            return ResourceBuilder.CreateDefault()
                .AddService(CartMetrics.ServiceName, CartMetrics.ServiceVersion)
                .AddAttributes(new[]
                {
                    new KeyValuePair<string, object>("service.namespace", "microservices-demo"),
                    new KeyValuePair<string, object>("service.instance.id", Environment.MachineName),
                    new KeyValuePair<string, object>("deployment.environment", "production")
                });
        }
    }
}