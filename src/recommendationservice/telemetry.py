#!/usr/bin/python
#
# Copyright 2018 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#      http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""
Telemetry module for OpenTelemetry observability.
Handles metrics, tracing, and logging setup with separation of concerns.
"""

import os
import time
import traceback
from typing import Dict, Any, Optional
from dataclasses import dataclass

from opentelemetry import trace, metrics
from opentelemetry.instrumentation.grpc import GrpcInstrumentorClient, GrpcInstrumentorServer
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter

from logger import getJSONLogger


@dataclass
class TelemetryConfig:
    """Configuration for telemetry setup."""
    service_name: str
    service_version: str = "1.0.0"
    otel_endpoint: str = "otel-collector.observability:4317"  # ✅ CAMBIAR AQUÍ
    tracing_enabled: bool = False
    metrics_enabled: bool = False
    export_interval_ms: int = 5000


class MetricsCollector:
    """Handles all metrics collection with business context."""
    
    def __init__(self, meter_name: str):
        self.meter = metrics.get_meter(meter_name)
        self.logger = getJSONLogger(f'{meter_name}-metrics')
        self._setup_metrics()
    
    def _setup_metrics(self):
        """Initialize all business metrics."""
        self.request_counter = self.meter.create_counter(
            "recommendation_requests_total",
            description="Total recommendation requests", 
            unit="1"
        )
        
        self.request_duration = self.meter.create_histogram(
            "recommendation_request_duration_seconds",
            description="Duration of recommendation requests",
            unit="s"
        )
        
        self.external_calls_counter = self.meter.create_counter(
            "recommendation_external_calls_total", 
            description="Total external service calls",
            unit="1"
        )
        
        self.external_calls_duration = self.meter.create_histogram(
            "recommendation_external_calls_duration_seconds",
            description="Duration of external service calls", 
            unit="s"
        )
        
        self.products_available_gauge = self.meter.create_up_down_counter(
            "recommendation_products_available",
            description="Number of products available for recommendation",
            unit="1"
        )
        
        self.recommendations_generated = self.meter.create_counter(
            "recommendations_generated_total",
            description="Total recommendations generated",
            unit="1"
        )
        
        self.health_checks = self.meter.create_counter(
            "recommendation_health_checks_total",
            description="Total health check requests",
            unit="1"
        )
    
    def record_request(self, method: str, status: str, duration: float):
        """Record request metrics."""
        self.request_counter.add(1, {"method": method, "status": status})
        self.request_duration.record(duration, {"method": method})
    
    def record_external_call(self, service: str, method: str, status: str, duration: float):
        """Record external service call metrics."""
        self.external_calls_counter.add(1, {
            "service": service, 
            "method": method, 
            "status": status
        })
        self.external_calls_duration.record(duration, {
            "service": service, 
            "method": method
        })
    
    def record_products_available(self, count: int):
        """Record number of products available."""
        self.products_available_gauge.add(count)
    
    def record_recommendations_generated(self, count: int, algorithm: str):
        """Record recommendations generated."""
        self.recommendations_generated.add(count, {"algorithm": algorithm})
    
    def record_health_check(self, method: str, status: str):
        """Record health check metrics."""
        self.health_checks.add(1, {"method": method, "status": status})


class TracingManager:
    """Handles tracing operations with business context."""
    
    def __init__(self, service_name: str):
        self.tracer = trace.get_tracer(service_name)
        self.logger = getJSONLogger(f'{service_name}-tracing')
    
    def start_recommendation_span(self, max_responses: int, excluded_products: int):
        """Start main recommendation span with business attributes."""
        span = self.tracer.start_span("list_recommendations")
        span.set_attribute("recommendation.max_responses", max_responses)
        span.set_attribute("recommendation.excluded_products", excluded_products)
        return span
    
    def start_external_call_span(self, service: str, method: str):
        """Start span for external service calls."""
        span = self.tracer.start_span(f"external_call_{service}_{method}")
        span.set_attribute("external_call.service", service)
        span.set_attribute("external_call.method", method)
        return span
    
    def start_algorithm_span(self, operation: str):
        """Start span for algorithm operations."""
        return self.tracer.start_span(f"algorithm_{operation}")


class TelemetryManager:
    """Main telemetry manager - orchestrates all observability concerns."""
    
    def __init__(self, config: TelemetryConfig):
        self.config = config
        self.logger = getJSONLogger(f'{config.service_name}-telemetry')
        self.metrics_collector: Optional[MetricsCollector] = None
        self.tracing_manager: Optional[TracingManager] = None
        self._setup_telemetry()
    
    def _setup_telemetry(self):
        """Setup all telemetry components."""
        try:
            self._setup_instrumentation()
            
            if self.config.tracing_enabled:
                self._setup_tracing()
                self.tracing_manager = TracingManager(self.config.service_name)
            
            if self.config.metrics_enabled:
                self._setup_metrics()
                self.metrics_collector = MetricsCollector(self.config.service_name)
            
            self.logger.info("Telemetry setup completed", extra={
                "service": self.config.service_name,
                "tracing_enabled": self.config.tracing_enabled,
                "metrics_enabled": self.config.metrics_enabled,
                "otel_endpoint": self.config.otel_endpoint
            })
            
        except Exception as e:
            self.logger.error("Failed to setup telemetry", extra={
                "error": str(e),
                "traceback": traceback.format_exc()
            })
            raise
    
    def _setup_instrumentation(self):
        """Setup automatic instrumentation."""
        grpc_client_instrumentor = GrpcInstrumentorClient()
        grpc_client_instrumentor.instrument()
        grpc_server_instrumentor = GrpcInstrumentorServer()
        grpc_server_instrumentor.instrument()
    
    def _setup_tracing(self):
        """Setup tracing with OTLP exporter."""
        trace.set_tracer_provider(TracerProvider())
        trace.get_tracer_provider().add_span_processor(
            BatchSpanProcessor(
                OTLPSpanExporter(
                    endpoint=self.config.otel_endpoint,
                    insecure=True
                )
            )
        )
    
    def _setup_metrics(self):
        """Setup metrics with OTLP exporter."""
        metric_reader = PeriodicExportingMetricReader(
            OTLPMetricExporter(
                endpoint=self.config.otel_endpoint, 
                insecure=True
            ),
            export_interval_millis=self.config.export_interval_ms
        )
        metrics.set_meter_provider(MeterProvider(metric_readers=[metric_reader]))
    
    @classmethod
    def from_environment(cls, service_name: str) -> 'TelemetryManager':
        """Create telemetry manager from environment variables."""
        config = TelemetryConfig(
            service_name=service_name,
            otel_endpoint=os.getenv("COLLECTOR_SERVICE_ADDR", "otel-collector.observability:4317"),  # ✅ CAMBIAR ESTA LÍNEA
            tracing_enabled=os.getenv("ENABLE_TRACING", "0") == "1",
            metrics_enabled=os.getenv("ENABLE_METRICS", "0") == "1"
        )
        return cls(config)


class BusinessLogger:
    """Business-focused logging with structured data."""
    
    def __init__(self, service_name: str):
        self.logger = getJSONLogger(f'{service_name}-business')
    
    def log_recommendation_request(self, products_total: int, products_excluded: int, 
                                 products_available: int, recommendations_count: int,
                                 algorithm: str, duration: float):
        """Log recommendation business metrics."""
        self.logger.info("Recommendation request completed", extra={
            "operation": "list_recommendations",
            "algorithm": algorithm,
            "products_total": products_total,
            "products_excluded": products_excluded,
            "products_available": products_available,
            "recommendations_count": recommendations_count,
            "duration_seconds": duration
        })
    
    def log_external_call(self, service: str, method: str, duration: float, 
                         success: bool, response_count: Optional[int] = None,
                         error: Optional[str] = None):
        """Log external service calls."""
        extra_data = {
            "operation": "external_call",
            "service": service,
            "method": method,
            "duration_seconds": duration,
            "success": success
        }
        
        if response_count is not None:
            extra_data["response_count"] = response_count
        if error:
            extra_data["error"] = error
        
        if success:
            self.logger.info("External call successful", extra=extra_data)
        else:
            self.logger.error("External call failed", extra=extra_data)
    
    def log_algorithm_execution(self, algorithm: str, input_size: int, output_size: int,
                              duration: float, parameters: Dict[str, Any]):
        """Log algorithm execution details."""
        self.logger.info("Algorithm executed", extra={
            "operation": "algorithm_execution",
            "algorithm": algorithm,
            "input_size": input_size,
            "output_size": output_size,
            "duration_seconds": duration,
            "parameters": parameters
        })
    
    def log_health_check(self, method: str, status: str):
        """Log health check requests."""
        self.logger.info("Health check requested", extra={
            "operation": "health_check",
            "method": method,
            "status": status
        })