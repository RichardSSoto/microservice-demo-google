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

import os
import time
import traceback
from concurrent import futures
from typing import Optional

import googlecloudprofiler
from google.auth.exceptions import DefaultCredentialsError
import grpc

import demo_pb2
import demo_pb2_grpc
from grpc_health.v1 import health_pb2
from grpc_health.v1 import health_pb2_grpc

# Import our clean architecture modules
from telemetry import TelemetryManager, BusinessLogger
from recommendation_engine import (
    RecommendationEngine, RandomSamplingAlgorithm, 
    RecommendationRequest, ProductCatalog
)
from logger import getJSONLogger

logger = getJSONLogger('recommendationservice-server')

def initStackdriverProfiling():
  project_id = None
  try:
    project_id = os.environ["GCP_PROJECT_ID"]
  except KeyError:
    # Environment variable not set
    pass

  for retry in range(1,4):
    try:
      if project_id:
        googlecloudprofiler.start(service='recommendation_server', service_version='1.0.0', verbose=0, project_id=project_id)
      else:
        googlecloudprofiler.start(service='recommendation_server', service_version='1.0.0', verbose=0)
      logger.info("Successfully started Stackdriver Profiler.")
      return
    except (BaseException) as exc:
      logger.info("Unable to start Stackdriver Profiler Python agent. " + str(exc))
      if (retry < 4):
        logger.info("Sleeping %d seconds to retry Stackdriver Profiler agent initialization"%(retry*10))
        time.sleep (1)
      else:
        logger.warning("Could not initialize Stackdriver Profiler after retrying, giving up")
  return

class ProductCatalogClient:
    """Client for product catalog service - single responsibility."""
    
    def __init__(self, catalog_addr: str, business_logger: BusinessLogger):
        self.catalog_addr = catalog_addr
        self.business_logger = business_logger
        self.channel = grpc.insecure_channel(catalog_addr)
        self.stub = demo_pb2_grpc.ProductCatalogServiceStub(self.channel)
    
    def fetch_products(self) -> ProductCatalog:
        """Fetch products from catalog service."""
        start_time = time.time()
        
        try:
            response = self.stub.ListProducts(demo_pb2.Empty())
            duration = time.time() - start_time
            product_ids = [product.id for product in response.products]
            
            self.business_logger.log_external_call(
                service="product_catalog",
                method="ListProducts",
                duration=duration,
                success=True,
                response_count=len(product_ids)
            )
            
            return ProductCatalog(
                product_ids=product_ids,
                fetch_time=duration,
                source="product_catalog_service"
            )
            
        except Exception as e:
            duration = time.time() - start_time
            self.business_logger.log_external_call(
                service="product_catalog",
                method="ListProducts", 
                duration=duration,
                success=False,
                error=str(e)
            )
            raise


class RecommendationService(demo_pb2_grpc.RecommendationServiceServicer):
    """gRPC service implementation with clean architecture."""
    
    def __init__(self, catalog_client: ProductCatalogClient, 
                 recommendation_engine: RecommendationEngine,
                 telemetry_manager: TelemetryManager,
                 business_logger: BusinessLogger):
        self.catalog_client = catalog_client
        self.recommendation_engine = recommendation_engine
        self.telemetry_manager = telemetry_manager
        self.business_logger = business_logger
    
    def ListRecommendations(self, request, context):
        """Handle recommendation requests with clean separation of concerns."""
        start_time = time.time()
        
        try:
            # Create domain objects
            recommendation_request = RecommendationRequest(
                excluded_product_ids=list(request.product_ids),
                max_recommendations=5
            )
            
            # Fetch products (infrastructure concern)
            catalog = self.catalog_client.fetch_products()
            
            # Generate recommendations (business logic)
            result = self.recommendation_engine.generate_recommendations(
                catalog, recommendation_request
            )
            
            # Record telemetry
            if self.telemetry_manager.metrics_collector:
                metrics = self.telemetry_manager.metrics_collector
                duration = time.time() - start_time
                
                metrics.record_request("ListRecommendations", "success", duration)
                metrics.record_external_call(
                    "product_catalog", "ListProducts", "success", catalog.fetch_time
                )
                metrics.record_products_available(result.metadata["available_products"])
                metrics.record_recommendations_generated(
                    len(result.product_ids), result.algorithm_used
                )
            
            # Business logging
            self.business_logger.log_recommendation_request(
                products_total=result.metadata["total_products"],
                products_excluded=result.metadata["excluded_products"],
                products_available=result.metadata["available_products"],
                recommendations_count=len(result.product_ids),
                algorithm=result.algorithm_used,
                duration=time.time() - start_time
            )
            
            # Build response
            response = demo_pb2.ListRecommendationsResponse()
            response.product_ids.extend(result.product_ids)
            return response
            
        except Exception as e:
            duration = time.time() - start_time
            
            # Record error metrics
            if self.telemetry_manager.metrics_collector:
                self.telemetry_manager.metrics_collector.record_request(
                    "ListRecommendations", "error", duration
                )
            
            logger.error("Recommendation request failed", extra={
                "method": "ListRecommendations",
                "error": str(e),
                "duration_seconds": duration,
                "traceback": traceback.format_exc()
            })
            raise

    def Check(self, request, context):
        """Health check with telemetry."""
        if self.telemetry_manager.metrics_collector:
            self.telemetry_manager.metrics_collector.record_health_check("Check", "success")
        
        self.business_logger.log_health_check("Check", "SERVING")
        
        return health_pb2.HealthCheckResponse(
            status=health_pb2.HealthCheckResponse.SERVING)

    def Watch(self, request, context):
        """Health watch with telemetry."""
        if self.telemetry_manager.metrics_collector:
            self.telemetry_manager.metrics_collector.record_health_check("Watch", "unimplemented")
        
        self.business_logger.log_health_check("Watch", "UNIMPLEMENTED")
        
        return health_pb2.HealthCheckResponse(
            status=health_pb2.HealthCheckResponse.UNIMPLEMENTED)


def create_application() -> RecommendationService:
    """Factory function to create the application with dependency injection."""
    # Setup telemetry
    telemetry_manager = TelemetryManager.from_environment("recommendation_server")
    business_logger = BusinessLogger("recommendation_server")
    
    # Setup external dependencies
    catalog_addr = os.environ.get('PRODUCT_CATALOG_SERVICE_ADDR', '')
    if not catalog_addr:
        raise ValueError('PRODUCT_CATALOG_SERVICE_ADDR environment variable not set')
    
    catalog_client = ProductCatalogClient(catalog_addr, business_logger)
    
    # Setup business logic
    recommendation_engine = RecommendationEngine(RandomSamplingAlgorithm())
    
    # Assemble the application
    return RecommendationService(
        catalog_client=catalog_client,
        recommendation_engine=recommendation_engine,
        telemetry_manager=telemetry_manager,
        business_logger=business_logger
    )


if __name__ == "__main__":
    logger.info("Initializing recommendation service")

    # Setup profiling
    try:
        if "DISABLE_PROFILER" in os.environ:
            raise KeyError()
        else:
            logger.info("Profiler enabled.")
            initStackdriverProfiling()
    except KeyError:
        logger.info("Profiler disabled.")
    
    # Create application with dependency injection
    try:
        service_app = create_application()
        
        # Get configuration
        port = os.environ.get('PORT', "8080")
        
        logger.info("Service configuration loaded", extra={
            "service": "recommendation_server",
            "port": port,
            "product_catalog_address": os.environ.get('PRODUCT_CATALOG_SERVICE_ADDR', ''),
            "tracing_enabled": os.environ.get("ENABLE_TRACING", "0") == "1",
            "metrics_enabled": os.environ.get("ENABLE_METRICS", "0") == "1",
            "profiler_disabled": "DISABLE_PROFILER" in os.environ
        })
        
        # Create gRPC server
        server = grpc.server(futures.ThreadPoolExecutor(max_workers=10))
        
        # Add services to server
        demo_pb2_grpc.add_RecommendationServiceServicer_to_server(service_app, server)
        health_pb2_grpc.add_HealthServicer_to_server(service_app, server)
        
        # Start server
        logger.info("Starting gRPC server", extra={
            "service": "recommendation_server",
            "port": port,
            "max_workers": 10
        })
        server.add_insecure_port('[::]:' + port)
        server.start()
        
        # Keep alive
        try:
            logger.info("Server started successfully", extra={
                "service": "recommendation_server",
                "status": "running",
                "port": port
            })
            while True:
                time.sleep(10000)
        except KeyboardInterrupt:
            logger.info("Shutting down server", extra={
                "service": "recommendation_server", 
                "reason": "keyboard_interrupt"
            })
            server.stop(0)
            
    except Exception as e:
        logger.error("Failed to start service", extra={
            "error": str(e),
            "traceback": traceback.format_exc()
        })
        raise