package main

import (
    "github.com/prometheus/client_golang/prometheus"
    "github.com/prometheus/client_golang/prometheus/promauto"
)

var (
    // Compteur du nombre total de vues de la page d'accueil
    pageViewsTotal = promauto.NewCounterVec(
        prometheus.CounterOpts{
            Name: "frontend_page_views_total",
            Help: "Total number of page views",
        },
        []string{"page"},
    )

    // Compteur du nombre total de vues de produits
    productViewsTotal = promauto.NewCounterVec(
        prometheus.CounterOpts{
            Name: "frontend_product_views_total",
            Help: "Total number of product views",
        },
        []string{"product_id"},
    )

    // Compteur du nombre total d'opérations sur le panier (ajout, suppression, etc.)
    cartOperationsTotal = promauto.NewCounterVec(
        prometheus.CounterOpts{
            Name: "frontend_cart_operations_total",
            Help: "Total number of cart operations",
        },
        []string{"operation", "status"},
    )

    // Compteur du nombre total de commandes passées
    ordersTotal = promauto.NewCounterVec(
        prometheus.CounterOpts{
            Name: "frontend_orders_total",
            Help: "Total number of orders placed",
        },
        []string{"status"},
    )

    // Compteur du nombre total de requêtes HTTP reçues (middleware)
    httpRequestsTotal = promauto.NewCounterVec(
        prometheus.CounterOpts{
            Name: "frontend_http_requests_total",
            Help: "Total number of HTTP requests",
        },
        []string{"method", "path", "status"},
    )

    // Histogramme de la durée des requêtes HTTP en secondes
    httpRequestDuration = promauto.NewHistogramVec(
        prometheus.HistogramOpts{
            Name:    "frontend_http_request_duration_seconds",
            Help:    "Duration of HTTP requests in seconds",
            Buckets: prometheus.DefBuckets,
        },
        []string{"method", "path"},
    )

    // Indicateur du nombre de requêtes HTTP en cours de traitement
    httpRequestsInFlight = promauto.NewGauge(
        prometheus.GaugeOpts{
            Name: "frontend_http_requests_in_flight",
            Help: "Current number of HTTP requests being served",
        },
    )

    // Compteur du nombre total de requêtes de vérification de santé (health checks)
    healthChecksTotal = promauto.NewCounterVec(
        prometheus.CounterOpts{
            Name: "frontend_health_checks_total",
            Help: "Total number of health check requests",
        },
        []string{"status"},
    )
)