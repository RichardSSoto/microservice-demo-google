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

using System.Collections.Generic;
using System.Diagnostics;
using System.Diagnostics.Metrics;

#nullable enable

namespace cartservice.observability
{
    /// <summary>
    /// Métricas de negocio para el CartService con enfoque en Redis y operaciones de carrito
    /// </summary>
    public class CartMetrics
    {
        public static readonly string ServiceName = "cartservice";
        public static readonly string ServiceVersion = "1.0.0";
        
        // Meter para las métricas del servicio
        private static readonly Meter Meter = new(ServiceName, ServiceVersion);

        // ===== MÉTRICAS DE OPERACIONES DE CARRITO =====
        
        /// <summary>Contador total de operaciones de carrito por tipo</summary>
        public static readonly Counter<long> CartOperationsTotal = Meter.CreateCounter<long>(
            "cartservice_operations_total",
            "1",
            "Total number of cart operations by type"
        );

        /// <summary>Duración de operaciones de carrito</summary>
        public static readonly Histogram<double> CartOperationDuration = Meter.CreateHistogram<double>(
            "cartservice_operation_duration_seconds",
            "s",
            "Duration of cart operations in seconds"
        );

        /// <summary>Número de items en carritos por operación</summary>
        public static readonly Histogram<long> CartItemsCount = Meter.CreateHistogram<long>(
            "cartservice_cart_items_count",
            "1",
            "Number of items in cart operations"
        );

        // ===== MÉTRICAS DE REDIS =====

        /// <summary>Contador de operaciones Redis</summary>
        public static readonly Counter<long> RedisOperationsTotal = Meter.CreateCounter<long>(
            "cartservice_redis_operations_total",
            "1",
            "Total number of Redis operations"
        );

        /// <summary>Duración de operaciones Redis (CRÍTICO para latencia)</summary>
        public static readonly Histogram<double> RedisOperationDuration = Meter.CreateHistogram<double>(
            "cartservice_redis_operation_duration_seconds",
            "s",
            "Duration of Redis operations in seconds"
        );

        /// <summary>Errores de Redis</summary>
        public static readonly Counter<long> RedisErrorsTotal = Meter.CreateCounter<long>(
            "cartservice_redis_errors_total",
            "1",
            "Total number of Redis operation errors"
        );

        /// <summary>Tamaño de datos Redis en bytes</summary>
        public static readonly Histogram<long> RedisDataSize = Meter.CreateHistogram<long>(
            "cartservice_redis_data_size_bytes",
            "bytes",
            "Size of data stored/retrieved from Redis"
        );

        // ===== MÉTRICAS DE GRPC =====

        /// <summary>Contador de requests gRPC</summary>
        public static readonly Counter<long> GrpcRequestsTotal = Meter.CreateCounter<long>(
            "cartservice_grpc_requests_total",
            "1",
            "Total number of gRPC requests"
        );

        /// <summary>Duración de requests gRPC</summary>
        public static readonly Histogram<double> GrpcRequestDuration = Meter.CreateHistogram<double>(
            "cartservice_grpc_request_duration_seconds",
            "s",
            "Duration of gRPC requests in seconds"
        );

        // ===== MÉTRICAS DE BUSINESS LOGIC =====

        /// <summary>Carritos activos</summary>
        public static readonly UpDownCounter<long> ActiveCartsCount = Meter.CreateUpDownCounter<long>(
            "cartservice_active_carts_count",
            "1",
            "Number of active carts with items"
        );

        /// <summary>Valor total de carritos</summary>
        public static readonly Histogram<double> CartTotalValue = Meter.CreateHistogram<double>(
            "cartservice_cart_total_value",
            "USD",
            "Total monetary value of cart contents"
        );

        // ===== MÉTRICAS DE HEALTH =====

        /// <summary>Health checks</summary>
        public static readonly Counter<long> HealthChecksTotal = Meter.CreateCounter<long>(
            "cartservice_health_checks_total",
            "1",
            "Total number of health check requests"
        );
        
        // ===== ACTIVITY SOURCE PARA TRAZAS PERSONALIZADAS =====
        
        /// <summary>ActivitySource para trazas personalizadas del CartService</summary>
        public static readonly ActivitySource ActivitySource = new(ServiceName, ServiceVersion);

        // ===== MÉTODOS HELPER =====
        
        /// <summary>
        /// Incrementa contador de operaciones de carrito
        /// </summary>
        public static void RecordCartOperation(string operation, string status, double duration, int itemsCount = 0)
        {
            CartOperationsTotal.Add(1, new[] { new KeyValuePair<string, object?>("operation", operation), new("status", status) });
            CartOperationDuration.Record(duration, new[] { new KeyValuePair<string, object?>("operation", operation), new("status", status) });
            
            if (itemsCount > 0)
            {
                CartItemsCount.Record(itemsCount, new[] { new KeyValuePair<string, object?>("operation", operation) });
            }
        }

        /// <summary>
        /// Incrementa contador de operaciones Redis con latencia
        /// </summary>
        public static void RecordRedisOperation(string operation, string status, double duration, long dataSize = 0)
        {
            RedisOperationsTotal.Add(1, new KeyValuePair<string, object?>[] { new("operation", operation), new("status", status) });
            RedisOperationDuration.Record(duration, new KeyValuePair<string, object?>[] { new("operation", operation), new("status", status) });
            
            if (dataSize > 0)
            {
                RedisDataSize.Record(dataSize, new KeyValuePair<string, object?>[] { new("operation", operation) });
            }
        }

        /// <summary>
        /// Registra request gRPC
        /// </summary>
        public static void RecordGrpcRequest(string method, string status, double duration)
        {
            GrpcRequestsTotal.Add(1, new[] { new KeyValuePair<string, object?>("method", method), new("status", status) });
            GrpcRequestDuration.Record(duration, new[] { new KeyValuePair<string, object?>("method", method), new("status", status) });
        }
    }
}