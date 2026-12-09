// Service Worker：讓 NeuroNet 安裝後可以離線使用
// 策略：網路優先（有網路就拿最新版並更新快取，沒網路就用快取）

const CACHE = 'neuronet-v3.1';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles/main.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './src/main.js',
  './src/store.js',
  './src/modes.js',
  './src/ui/chart.js',
  './src/neuron/hh.js',
  './src/neuron/view.js',
  './src/neuron/panel.js',
  './src/neuron/records.js',
  './src/synapse/model.js',
  './src/synapse/scenarios.js',
  './src/synapse/particles.js',
  './src/synapse/panel.js',
  './src/model/neuron.js',
  './src/model/synapse.js',
  './src/model/network.js',
  './src/engine/eventQueue.js',
  './src/engine/simulator.js',
  './src/editor/render.js',
  './src/editor/interactions.js',
  './src/scenarios/index.js',
  './src/scenarios/helpers.js',
  './src/scenarios/painGate.js',
  './src/scenarios/chronicPain.js',
  './src/scenarios/fear.js',
  './src/scenarios/ms.js',
  './src/scenarios/parkinson.js',
  './src/scenarios/alzheimer.js',
  './src/scenarios/kneeReflex.js',
  './src/scenarios/learning.js',
  './src/scenarios/reward.js',
  './src/scenarios/epilepsy.js',
  './src/panels/inspector.js',
  './src/panels/monitor.js',
  './src/panels/analysis.js',
  './src/panels/scenario.js',
  './src/analysis/graph.js',
  './src/utils/storage.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
          .then((hit) => hit || new Response('離線中，且這個檔案沒有快取。', { status: 503 }))
      )
  );
});
