// Hors connexion.
// - Page, code et catalogue : réseau d'abord (prix à jour), copie gardée si le réseau
//   manque ou tarde, ou si le site répond par une erreur. Aucun numéro de version à changer à la main.
// - Photos et polices : copie d'abord, pour économiser les données.
//   Pour remplacer une photo, donnez-lui un nouveau nom de fichier.
const CACHE = 'awouvi-4';
const VENDEURS = 'https://vendeur.awouvi.pierredegboevi.com';
const ATTENTE = 4000;
const BASE = [
  './', '404.html', 'css/style.css', 'js/main.js', 'js/data.js', 'js/commande.js', 'manifest.webmanifest',
  'polices/epilogue.woff2', 'polices/figtree.woff2', 'img/icones/icone.svg', 'img/sans-photo.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((k) => k.startsWith('awouvi-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function garder(requete, reponse) {
  if (reponse.ok) await (await caches.open(CACHE)).put(requete, reponse);
}

async function reseauDabord(e) {
  const cle = e.request.mode === 'navigate' ? './' : e.request;
  const reseau = fetch(e.request, { cache: 'no-cache' });
  e.waitUntil(reseau.then((r) => garder(cle, r.clone())).catch(() => {}));
  const copie = await caches.match(cle);
  if (!copie) return reseau;
  // Une page redirigée n'est pas une panne : le navigateur suit la redirection.
  const utilisable = (r) => (r.ok || r.type === 'opaqueredirect' ? r : copie);
  const delai = new Promise((ok) => setTimeout(ok, ATTENTE, copie));
  return Promise.race([reseau.then(utilisable).catch(() => copie), delai]);
}

async function copieDabord(e) {
  const copie = await caches.match(e.request);
  if (copie) return copie;
  try {
    const r = await fetch(e.request);
    e.waitUntil(garder(e.request, r.clone()));
    return r;
  } catch (erreur) {
    // La grande photo manque hors connexion : la petite la remplace.
    const petite = await caches.match(e.request.url.replace(/-960(\.webp)?$/, '-480$1'));
    if (petite) return petite;
    throw erreur;
  }
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'GET' && url.origin === VENDEURS && url.pathname.startsWith('/photos/')) {
    e.respondWith(copieDabord(e));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Seule la page d'accueil est l'appli ; une autre adresse suit le réseau, et la page
  // 404 gardée s'affiche si le réseau manque ou si le serveur est en panne.
  if (e.request.mode === 'navigate' && url.pathname !== new URL('./', self.registration.scope).pathname && !url.pathname.endsWith('/index.html')) {
    e.respondWith(fetch(e.request)
      .then(async (r) => (r.status >= 500 && await caches.match('404.html')) || r)
      .catch(() => caches.match('404.html')));
    return;
  }
  e.respondWith(/\.(webp|jpg|png|svg|woff2)$/.test(url.pathname) ? copieDabord(e) : reseauDabord(e));
});

self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.garder)) return;
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    for (const url of e.data.garder) if (!(await c.match(url))) await c.add(url).catch(() => {});
  }));
});
