/*
 * Copyright 2018 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

'use strict';


// 1. Charger et initialiser OpenTelemetry AVANT toute autre chose.
// Ceci est crucial pour que l'instrumentation automatique fonctionne.
require('./opentelemetry')();

const logger = require('./logger');
const path = require('path');
const HipsterShopServer = require('./server');
const { chargeCounter, chargeDuration } = require('./metrics');



// Le code du profiler reste inchangé
if (process.env.DISABLE_PROFILER) {
  logger.info("Profiler désactivé.");
} else {
  logger.info("Profiler activé.");
  require('@google-cloud/profiler').start({
    serviceContext: {
      service: 'paymentservice',
      version: '1.0.0'
    }
  });
}


// Le reste du code de l'application ne nécessite pas de modifications.
const PORT = process.env['PORT'];
const PROTO_PATH = path.join(__dirname, '/proto/');

const server = new HipsterShopServer(PROTO_PATH, PORT);

server.listen();


/**
 * Exemple de fonction qui traite un paiement et enregistre les métriques associées.
 * @param {number} amount - Le montant à traiter
 */
function processCharge(amount) {
  const start = Date.now();

  // ... logique de paiement ...

  chargeCounter.add(1, { status: 'success' });
  const durationSeconds = (Date.now() - start) / 1000;
  chargeDuration.record(durationSeconds, { status: 'success' });
}
