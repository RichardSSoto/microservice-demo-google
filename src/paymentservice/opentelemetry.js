'use strict';

const { NodeSDK } = require('@opentelemetry/sdk-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-otlp-grpc');
const { PrometheusExporter } = require('@opentelemetry/exporter-prometheus');
const { GrpcInstrumentation } = require('@opentelemetry/instrumentation-grpc');
const logger = require('./logger');


/**
 * Initialise et configure OpenTelemetry pour le service de paiement.
 * Active le tracing (OTLP) et les métriques Prometheus si ENABLE_TRACING=1.
 */
module.exports = () => {
  // Initialiser uniquement si le tracing est explicitement activé
  if (process.env.ENABLE_TRACING !== "1") {
    logger.info("Tracing désactivé.");
    return;
  }
  logger.info("Tracing activé.");

  // Définit l'endpoint du Collector OTLP
  const collectorEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'grpc://otel-collector.observability.svc.cluster.local:4317';
  
  // Définit le nom du service
  const serviceName = process.env.OTEL_SERVICE_NAME || 'paymentservice';

  // Utilise PrometheusExporter pour exposer les métriques
  const prometheusExporter = new PrometheusExporter({
    port: 9464, // Port pour exposer les métriques
    endpoint: '/metrics',
  }, () => {
    logger.info(`Métriques Prometheus exposées sur http://localhost:9464/metrics`);
  });

  // Configuration du SDK OpenTelemetry
  const sdk = new NodeSDK({
    serviceName,
    serviceVersion: '1.0.0',
    
    // Exportateur de traces OTLP
    traceExporter: new OTLPTraceExporter({
      url: collectorEndpoint,
    }),

    // Exportateur de métriques Prometheus
    metricReader: prometheusExporter,

    // Instrumentation gRPC uniquement
    instrumentations: [new GrpcInstrumentation()],
  });

  // Démarre le SDK
  sdk.start();
  logger.info(`SDK OpenTelemetry démarré pour le service "${serviceName}"`);
  logger.info(`Traces : OTLP → ${collectorEndpoint}`);
  logger.info(`Métriques : Prometheus → http://0.0.0.0:9464/metrics`);

  // Gestion de l'arrêt propre
  process.on('SIGTERM', () => {
    sdk.shutdown()
      .then(() => logger.info('Tracing arrêté'))
      .catch((error) => logger.error('Erreur lors de l\'arrêt du tracing', error))
      .finally(() => process.exit(0));
  });
}