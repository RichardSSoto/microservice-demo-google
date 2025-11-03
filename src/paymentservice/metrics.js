const { metrics } = require('@opentelemetry/api');

const meter = metrics.getMeter('paymentservice', '1.0.0');


/**
 * Compteur du nombre total d'opérations de paiement traitées.
 */
const chargeCounter = meter.createCounter('paymentservice_charge_total', {
  description: 'Nombre total de paiements traités',
});


/**
 * Histogramme de la durée des opérations de paiement (en secondes).
 */
const chargeDuration = meter.createHistogram('paymentservice_charge_duration_seconds', {
  description: 'Durée des opérations de paiement en secondes',
});


/**
 * Exporte les métriques du service de paiement pour utilisation dans l'application.
 */
module.exports = {
  chargeCounter,
  chargeDuration,
};