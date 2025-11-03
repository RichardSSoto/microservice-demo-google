/*
 * Copyright 2023 Google LLC
 *
 * Sous licence Apache 2.0. Voir le fichier LICENSE pour plus de détails.
 */

const pino = require('pino');


/**
 * Exporte un logger Pino configuré pour le service de paiement.
 * Utilisé pour la journalisation structurée dans tout le microservice.
 */
module.exports = pino({
  name: 'paymentservice-server',
  messageKey: 'message',
  formatters: {
    level (logLevelString, logLevelNum) {
      return { severity: logLevelString }
    }
  }
});