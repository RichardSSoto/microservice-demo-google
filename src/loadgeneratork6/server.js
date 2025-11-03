const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const app = express();
const PORT = 3100; // Évite le port 3000 (Grafana)

let running = {};


// Sert les fichiers statiques pour l'interface utilisateur
app.use(express.static(path.join(__dirname, 'public')));


/**
 * Démarre un test de charge k6 pour un service donné.
 * @route GET /start-load
 * @param {string} service - Le nom du service à tester
 * @param {string} rate - Le nombre d'utilisateurs virtuels (vus)
 */
app.get('/start-load', (req, res) => {
  const { service, rate } = req.query;
  if (running[service]) return res.send('Already running');
  let script;
  if (service === 'cartservice') {
    script = 'k6-loadtest-cartservice-grpc.js';
  } else {
    script = `k6-loadtest-${service}.js`;
  }
  const proc = spawn('k6', ['run', path.join(__dirname, script), '--vus', rate || '10'], { stdio: 'inherit' });
  running[service] = proc;
  proc.on('exit', () => { delete running[service]; });
  res.send(`Started load for ${service}`);
});

/**
 * Arrête un test de charge k6 en cours pour un service donné.
 * @route GET /stop-load
 * @param {string} service - Le nom du service à arrêter
 */
app.get('/stop-load', (req, res) => {
  const { service } = req.query;
  if (running[service]) {
    running[service].kill();
    delete running[service];
    res.send(`Stopped load for ${service}`);
  } else {
    res.send('Not running');
  }
});

/**
 * Simule une panne (down) HTTP ou gRPC pour un service donné.
 * @route GET /simulate-down
 * @param {string} service - Le nom du service à simuler
 * @param {string} mode - Le mode de simulation (http ou grpc)
 */
app.get('/simulate-down', (req, res) => {
  const { service, mode } = req.query;
  let script;
  if (service === 'cartservice' && mode === 'grpc') {
    script = 'k6-loadtest-failure-cartservice-grpc.js';
  } else {
    script = `k6-loadtest-failure-${service}.js`;
  }
  const proc = spawn('k6', ['run', path.join(__dirname, script)], { stdio: 'inherit' });
  running[service + '-down'] = proc;
  proc.on('exit', () => { delete running[service + '-down']; });
  res.send(`Simulated down for ${service} (${mode || 'http'})`);
});

/**
 * Réinitialise tous les scénarios de charge en arrêtant tous les tests k6 en cours.
 * @route GET /reset
 */
app.get('/reset', (req, res) => {
  Object.values(running).forEach(proc => proc.kill());
  running = {};
  res.send('Reset all scenarios');
});

/**
 * Retourne l'état actuel de chaque service pour l'interface utilisateur.
 * @route GET /status
 */
app.get('/status', (req, res) => {
  const status = {};
  ['cartservice', 'frontend', 'paymentservice', 'recommendationservice'].forEach(svc => {
    if (running[svc]) status[svc] = 'active';
    else if (running[svc + '-down']) status[svc] = 'down';
    else status[svc] = 'idle';
  });
  res.json(status);
});

/**
 * Met à l'échelle le pod d'un service (down ou up) via kubectl.
 * @route GET /scale-pod
 * @param {string} service - Le nom du service à scaler
 * @param {string} replicas - Le nombre de réplicas souhaité
 */
app.get('/scale-pod', (req, res) => {
  const { service, replicas } = req.query;
  const allowedServices = ['cartservice', 'frontend', 'paymentservice', 'recommendationservice'];
  if (!allowedServices.includes(service)) {
    return res.status(400).send(`Servicio no soportado. Servicios válidos: ${allowedServices.join(', ')}`);
  }
  const cmd = `kubectl scale deployment/${service} --replicas=${replicas}`;
  const proc = spawn(cmd, { shell: true, stdio: 'inherit' });
  proc.on('exit', (code) => {
    if (code === 0) res.send(`Scaled ${service} to ${replicas} replicas`);
    else res.status(500).send(`Error scaling ${service}`);
  });
});

/**
 * Démarre le serveur Express sur le port défini.
 */
app.listen(PORT, () => console.log(`Loadgen UI démarré sur le port ${PORT}`));
