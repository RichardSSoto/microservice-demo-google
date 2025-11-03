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
Recommendation engine - Pure business logic without infrastructure concerns.
Implements recommendation algorithms with clean separation of concerns.
"""

import random
import time
from abc import ABC, abstractmethod
from typing import List, Set, Dict, Any
from dataclasses import dataclass


@dataclass
class RecommendationRequest:
    """Domain object for recommendation requests."""
    excluded_product_ids: List[str]
    max_recommendations: int = 5


@dataclass
class RecommendationResult:
    """Domain object for recommendation results."""
    product_ids: List[str]
    algorithm_used: str
    execution_time: float
    metadata: Dict[str, Any]


@dataclass
class ProductCatalog:
    """Domain object for product catalog."""
    product_ids: List[str]
    fetch_time: float
    source: str


class RecommendationAlgorithm(ABC):
    """Abstract base class for recommendation algorithms."""
    
    @abstractmethod
    def generate_recommendations(self, catalog: ProductCatalog, 
                               request: RecommendationRequest) -> RecommendationResult:
        """Generate recommendations based on catalog and request."""
        pass
    
    @property
    @abstractmethod
    def algorithm_name(self) -> str:
        """Return the algorithm name."""
        pass


class RandomSamplingAlgorithm(RecommendationAlgorithm):
    """Random sampling recommendation algorithm."""
    
    @property
    def algorithm_name(self) -> str:
        return "random_sampling"
    
    def generate_recommendations(self, catalog: ProductCatalog, 
                               request: RecommendationRequest) -> RecommendationResult:
        """Generate recommendations using random sampling."""
        start_time = time.time()
        
        # Filter out excluded products
        excluded_set = set(request.excluded_product_ids)
        available_products = [pid for pid in catalog.product_ids if pid not in excluded_set]
        
        # Determine number of recommendations to return
        num_available = len(available_products)
        num_to_return = min(request.max_recommendations, num_available)
        
        # Generate recommendations
        if num_to_return > 0:
            indices = random.sample(range(num_available), num_to_return)
            recommended_products = [available_products[i] for i in indices]
        else:
            recommended_products = []
        
        execution_time = time.time() - start_time
        
        return RecommendationResult(
            product_ids=recommended_products,
            algorithm_used=self.algorithm_name,
            execution_time=execution_time,
            metadata={
                "total_products": len(catalog.product_ids),
                "excluded_products": len(request.excluded_product_ids),
                "available_products": num_available,
                "max_recommendations": request.max_recommendations,
                "sampling_method": "uniform_random"
            }
        )


class WeightedSamplingAlgorithm(RecommendationAlgorithm):
    """Weighted sampling algorithm (future implementation)."""
    
    def __init__(self, weights: Dict[str, float] = None):
        self.weights = weights or {}
    
    @property
    def algorithm_name(self) -> str:
        return "weighted_sampling"
    
    def generate_recommendations(self, catalog: ProductCatalog, 
                               request: RecommendationRequest) -> RecommendationResult:
        """Generate recommendations using weighted sampling."""
        # For now, fallback to random sampling
        # TODO: Implement actual weighted sampling logic
        fallback_algorithm = RandomSamplingAlgorithm()
        result = fallback_algorithm.generate_recommendations(catalog, request)
        result.algorithm_used = self.algorithm_name
        result.metadata["fallback_used"] = "random_sampling"
        return result


class RecommendationEngine:
    """Main recommendation engine - orchestrates algorithm execution."""
    
    def __init__(self, algorithm: RecommendationAlgorithm = None):
        self.algorithm = algorithm or RandomSamplingAlgorithm()
    
    def set_algorithm(self, algorithm: RecommendationAlgorithm):
        """Change the recommendation algorithm."""
        self.algorithm = algorithm
    
    def generate_recommendations(self, catalog: ProductCatalog, 
                               request: RecommendationRequest) -> RecommendationResult:
        """Generate recommendations using the configured algorithm."""
        if not catalog.product_ids:
            return RecommendationResult(
                product_ids=[],
                algorithm_used=self.algorithm.algorithm_name,
                execution_time=0.0,
                metadata={"empty_catalog": True}
            )
        
        return self.algorithm.generate_recommendations(catalog, request)
    
    def get_algorithm_info(self) -> Dict[str, Any]:
        """Get information about the current algorithm."""
        return {
            "algorithm_name": self.algorithm.algorithm_name,
            "algorithm_class": self.algorithm.__class__.__name__
        }


class ProductCatalogFilter:
    """Utility class for product filtering operations."""
    
    @staticmethod
    def filter_products(product_ids: List[str], excluded_ids: List[str]) -> List[str]:
        """Filter out excluded products from the catalog."""
        excluded_set = set(excluded_ids)
        return [pid for pid in product_ids if pid not in excluded_set]
    
    @staticmethod
    def validate_catalog(catalog: ProductCatalog) -> bool:
        """Validate catalog data integrity."""
        if not isinstance(catalog.product_ids, list):
            return False
        
        # Check for duplicate product IDs
        if len(catalog.product_ids) != len(set(catalog.product_ids)):
            return False
        
        # Check for empty or invalid product IDs
        return all(isinstance(pid, str) and pid.strip() for pid in catalog.product_ids)
    
    @staticmethod
    def get_catalog_stats(catalog: ProductCatalog) -> Dict[str, Any]:
        """Get statistics about the catalog."""
        return {
            "total_products": len(catalog.product_ids),
            "unique_products": len(set(catalog.product_ids)),
            "has_duplicates": len(catalog.product_ids) != len(set(catalog.product_ids)),
            "fetch_time": catalog.fetch_time,
            "source": catalog.source
        }