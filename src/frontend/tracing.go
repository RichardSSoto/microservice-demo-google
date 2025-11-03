package main

import (
    "context"
    "log"
    "os"

    "go.opentelemetry.io/otel"
    "go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracegrpc"
    "go.opentelemetry.io/otel/propagation"
    "go.opentelemetry.io/otel/sdk/resource"
    "go.opentelemetry.io/otel/sdk/trace"
    semconv "go.opentelemetry.io/otel/semconv/v1.21.0"
    "google.golang.org/grpc"
    "google.golang.org/grpc/credentials/insecure"
)

// initTracer initialise le traçage distribué OpenTelemetry pour le service frontend.
// Elle configure l'exportateur OTLP, la ressource et le TracerProvider global.
// Retourne une fonction de shutdown à appeler lors de l'arrêt du service.
func initTracer() func(context.Context) error {
    collectorAddr := os.Getenv("COLLECTOR_SERVICE_ADDR")
    if collectorAddr == "" {
        log.Println("COLLECTOR_SERVICE_ADDR not set, tracing disabled")
        return func(ctx context.Context) error { return nil }
    }

    ctx := context.Background()

    // Create OTLP exporter
    conn, err := grpc.DialContext(ctx, collectorAddr,
        grpc.WithTransportCredentials(insecure.NewCredentials()),
        grpc.WithBlock())
    if err != nil {
        log.Printf("Failed to create gRPC connection to collector: %v", err)
        return func(ctx context.Context) error { return nil }
    }

    exporter, err := otlptracegrpc.New(ctx, otlptracegrpc.WithGRPCConn(conn))
    if err != nil {
        log.Printf("Failed to create trace exporter: %v", err)
        return func(ctx context.Context) error { return nil }
    }

    // Create resource
    res, err := resource.New(ctx,
        resource.WithAttributes(
            semconv.ServiceName("frontend"),
            semconv.ServiceVersion("1.0.0"),
        ),
    )
    if err != nil {
        log.Printf("Failed to create resource: %v", err)
    }

    // Create trace provider
    tp := trace.NewTracerProvider(
        trace.WithBatcher(exporter),
        trace.WithResource(res),
    )

    otel.SetTracerProvider(tp)
    otel.SetTextMapPropagator(propagation.TraceContext{})

    return tp.Shutdown
}