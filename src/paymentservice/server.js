// Copyright 2018 Google LLC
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

const path = require('path');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');

const charge = require('./charge');
const { chargeCounter, chargeDuration } = require('./metrics');
const logger = require('./logger');


/**
 * Serveur gRPC HipsterShop pour le service de paiement.
 */
class HipsterShopServer {
  /**
   * Construit une instance du serveur HipsterShop.
   * @param {string} protoRoot - Chemin vers le dossier des fichiers proto
   * @param {number} port - Port d'écoute du serveur gRPC
   */
  constructor(protoRoot, port = HipsterShopServer.PORT) {
    this.port = port;

    this.packages = {
      hipsterShop: this.loadProto(path.join(protoRoot, 'demo.proto')),
      health: this.loadProto(path.join(protoRoot, 'grpc/health/v1/health.proto'))
    };

    this.server = new grpc.Server();
    this.loadAllProtos(protoRoot);
  }

  /**
   * Handler pour PaymentService.Charge : traite une demande de paiement.
   * @param {*} call  { ChargeRequest }
   * @param {*} callback  Fonction de rappel (err, ChargeResponse)
   */
  static ChargeServiceHandler(call, callback) {
    const start = Date.now();
    
    try {
      logger.info(`PaymentService#Charge invoked with request ${JSON.stringify(call.request)}`);
      const response = charge(call.request);

      chargeCounter.add(1, { status: 'success' });
      const durationSeconds = (Date.now() - start) / 1000;
      chargeDuration.record(durationSeconds, { status: 'success' });
      
      // LOG DE DEBUG
      logger.info(`Metrics recorded: success=1, duration=${durationSeconds}s`);
      
      callback(null, response);
    } catch (err) {
      console.warn(err);

      chargeCounter.add(1, { status: 'error' });
      const durationSeconds = (Date.now() - start) / 1000;
      chargeDuration.record(durationSeconds, { status: 'error' });
      
      // LOG DE DEBUG
      logger.info(`Metrics recorded: error=1, duration=${durationSeconds}s`);
      
      callback(err);
    }
  }


  /**
   * Handler pour la vérification de santé gRPC (Health Check).
   * @param {*} call
   * @param {*} callback
   */
  static CheckHandler(call, callback) {
    callback(null, { status: 'SERVING' });
  }



  /**
   * Démarre le serveur gRPC sur le port spécifié.
   */
  listen() {
    const server = this.server 
    const port = this.port
    server.bindAsync(
      `[::]:${port}`,
      grpc.ServerCredentials.createInsecure(),
      function () {
        logger.info(`Serveur gRPC PaymentService démarré sur le port ${port}`);
        server.start();
      }
    );
  }


  /**
   * Charge un fichier proto et retourne le package gRPC correspondant.
   * @param {string} path - Chemin du fichier proto
   * @returns {*} Package gRPC chargé
   */
  loadProto(path) {
    const packageDefinition = protoLoader.loadSync(
      path,
      {
        keepCase: true,
        longs: String,
        enums: String,
        defaults: true,
        oneofs: true
      }
    );
    return grpc.loadPackageDefinition(packageDefinition);
  }

  /**
   * Ajoute tous les services gRPC (paiement et health) au serveur.
   * @param {string} protoRoot - Chemin vers le dossier des fichiers proto
   */
  loadAllProtos(protoRoot) {
    const hipsterShopPackage = this.packages.hipsterShop.hipstershop;
    const healthPackage = this.packages.health.grpc.health.v1;

    this.server.addService(
      hipsterShopPackage.PaymentService.service,
      {
        charge: HipsterShopServer.ChargeServiceHandler.bind(this)
      }
    );

    this.server.addService(
      healthPackage.Health.service,
      {
        check: HipsterShopServer.CheckHandler.bind(this)
      }
    );
  }
}

HipsterShopServer.PORT = process.env.PORT;

module.exports = HipsterShopServer;
