// Serveur de l'espace vendeur (Cloudflare Worker).
// - /api/catalogue et /photos/… sont publics : le site Awouvi les lit.
// - /api/activite reçoit les visites et les commandes du site, /api/journal nourrit le classeur Excel (clé à part).
// - le reste demande une session : celle d'une boutique, ou celle d'Awouvi (ADMIN_CODE).
// Une boutique ne lit et ne modifie que ses propres lignes : chaque requête porte son identifiant.
import {
  Refus, aRevoir, entier, hasard, identifiant, lireArticle, normaliserCode, nouveauCode, texte, typeImage,
} from './regles.js';

const JOUR = 86400000;
const DUREE_SESSION = 180 * JOUR;
const ESSAIS_MAX = 20; // codes faux par heure et par connexion internet
const ARTICLES_MAX = 300;
const POIDS = { 240: 100000, 480: 250000, 960: 900000 };
const COOKIE = '__Host-awouvi';
const SITE = 'https://awouvi.pierredegboevi.com';
const LIGNES_EXCEL = 10000; // les plus récentes
const COMMANDES_JOUR = 300; // lignes de commande par jour, contre les envois abusifs
const COMPTE_MAX = 20000;
const PETIT = 'abcdefghijkmnpqrstuvwxyz23456789';

const json = (corps, statut = 200, entetes = {}) => new Response(JSON.stringify(corps), {
  status: statut,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...entetes },
});

async function empreinte(t) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((o) => o.toString(16).padStart(2, '0')).join('');
}

const corpsJson = async (requete) => {
  const d = await requete.json().catch(() => null);
  if (!d || typeof d !== 'object') throw new Refus('Demande illisible.');
  return d;
};

const articleDe = (l) => ({
  id: l.id, boutique: l.boutique, nom: l.nom, univers: l.univers, texte: l.texte, etat: l.etat, prix: l.prix,
  tailles: JSON.parse(l.tailles), stock: l.stock, photos: JSON.parse(l.photos), statut: l.statut, motif: l.motif, modifie: l.modifie,
});

// ouvert : le site montre les vrais articles. validation : Awouvi relit avant publication.
async function lireReglages(db) {
  const { results } = await db.prepare('SELECT cle, valeur FROM reglages').all();
  const r = Object.fromEntries(results.map((l) => [l.cle, !!l.valeur]));
  return { ouvert: r.ouvert ?? false, validation: r.validation ?? true };
}

// ---------- Journal ----------
const ligneJournal = (db, l) => db.prepare(
  `INSERT INTO journal (id, quand, auteur, activite, boutique, article, taille, nombre, montant, commande, detail)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
   ON CONFLICT (id) DO UPDATE SET nombre = nombre + 1, quand = excluded.quand WHERE nombre < ${COMPTE_MAX}`,
).bind(l.id ?? hasard(16, PETIT), Date.now(), l.auteur, l.activite, l.boutique ?? '', l.article ?? '', l.taille ?? '', l.nombre ?? 1, l.montant ?? null, l.commande ?? '', l.detail ?? '');

// Écrit après la réponse : une panne du journal ne bloque jamais un vendeur.
// « ligne » peut être une fonction, quand il faut d'abord lire un nom dans la base.
function noter({ env, ctx, qui }, activite, ligne = {}) {
  const ecrire = async () => {
    const l = typeof ligne === 'function' ? await ligne() : ligne;
    await ligneJournal(env.DB, { boutique: qui.boutique?.nom, ...l, auteur: qui.role === 'gestion' ? 'Awouvi' : 'Vendeur', activite }).run();
  };
  ctx.waitUntil(ecrire().catch((e) => console.error('journal', e)));
}

const nomBoutique = (db, id) => () => db.prepare('SELECT nom AS boutique FROM boutiques WHERE id = ?').bind(id).first();

const NOMS_CHAMPS = { nom: 'nom', univers: 'catégorie', texte: 'description', etat: 'état', photos: 'photos' };
function changements(avant, apres) {
  const l = [];
  if (avant.prix !== apres.prix) l.push(`prix ${avant.prix} → ${apres.prix}`);
  if (avant.stock !== apres.stock) l.push(`stock ${avant.stock} → ${apres.stock}`);
  if (avant.tailles.join() !== apres.tailles.join()) l.push(`tailles ${apres.tailles.join(', ')}`);
  for (const [c, nom] of Object.entries(NOMS_CHAMPS)) if (String(avant[c]) !== String(apres[c])) l.push(nom);
  return l.join(' ; ');
}

// Le site dit ce qui se passe, jamais qui le fait. Noms et prix viennent de la base, pas du téléphone.
const COMPTES = { visite: 'Visite', vue: 'Article vu', panier: 'Ajout au panier' };
async function activite({ env, requete }) {
  const db = env.DB;
  const fait = new Response(null, { status: 204 });
  const d = await corpsJson(requete);
  const compte = Object.hasOwn(COMPTES, d.type) ? COMPTES[d.type] : '';
  if (!compte && d.type !== 'commande') throw new Refus('Activité inconnue.');
  const jour = new Date().toISOString().slice(0, 10);
  if (d.type === 'visite') {
    await ligneJournal(db, { id: `${jour}:visite`, auteur: 'Client', activite: compte }).run();
    return fait;
  }
  const lignes = (Array.isArray(d.lignes) ? d.lignes : []).slice(0, compte ? 1 : 30);
  if (!lignes.length) return fait;
  const { results } = await db.prepare(
    `SELECT a.id, a.nom, a.prix, a.tailles, b.nom AS boutique FROM articles a JOIN boutiques b ON b.id = a.boutique
     WHERE a.statut = 'en-ligne' AND b.active = 1 AND a.id IN (${lignes.map(() => '?').join(',')})`,
  ).bind(...lignes.map((l) => String(l?.article))).all();
  const articles = new Map(results.map((a) => [a.id, a]));
  const connues = lignes.filter((l) => articles.has(l?.article));
  if (!connues.length) return fait;
  if (compte) {
    const a = articles.get(connues[0].article);
    await ligneJournal(db, { id: `${jour}:${d.type}:${a.id}`, auteur: 'Client', activite: compte, boutique: a.boutique, article: a.nom }).run();
    return fait;
  }
  const { n } = await db.prepare("SELECT COUNT(*) AS n FROM journal WHERE quand >= ? AND commande <> ''").bind(Date.parse(jour)).first();
  if (n + connues.length > COMMANDES_JOUR) throw new Refus('Trop de commandes aujourd’hui.', 429);
  const numero = hasard(5);
  await db.batch(connues.map((l, i) => {
    const a = articles.get(l.article);
    const nombre = entier(l.quantite, 'la quantité', 1, 999);
    return ligneJournal(db, {
      auteur: 'Client', activite: 'Commande', boutique: a.boutique, article: a.nom,
      taille: JSON.parse(a.tailles).includes(l.taille) ? l.taille : '', nombre, montant: a.prix * nombre, commande: `${numero}-${i + 1}`,
    });
  }));
  return fait;
}

// Lu par Excel. 410 et non 401 ou 403 : sinon Excel réclame un mot de passe.
async function lireJournal({ env, requete }) {
  const cle = requete.headers.get('x-awouvi-cle') ?? '';
  const acces = await env.DB.prepare("SELECT empreinte FROM acces WHERE nom = 'excel'").first();
  if (!cle || acces?.empreinte !== await empreinte(cle)) throw new Refus('Ce classeur n’a plus accès au journal. Téléchargez-en un nouveau dans les réglages.', 410);
  const { results } = await env.DB.prepare('SELECT * FROM journal ORDER BY quand DESC LIMIT ?').bind(LIGNES_EXCEL).all();
  // Lomé vit à l'heure UTC : aucune conversion.
  return json(results.map((l) => [new Date(l.quand).toISOString().slice(0, 19), l.auteur, l.activite, l.boutique, l.article, l.taille, l.nombre, l.montant, l.commande, l.detail]));
}

// Une seule clé à la fois : en créer une coupe le classeur précédent.
async function ouvrirClasseur(c) {
  const cle = hasard(32, PETIT);
  await c.env.DB.prepare("INSERT INTO acces (nom, empreinte, cree) VALUES ('excel', ?1, ?2) ON CONFLICT (nom) DO UPDATE SET empreinte = ?1, cree = ?2")
    .bind(await empreinte(cle), Date.now()).run();
  noter(c, 'Classeur Excel téléchargé');
  return json({ cle }, 201);
}

// ---------- Public ----------
async function catalogue({ env, url }) {
  const { ouvert } = await lireReglages(env.DB);
  let boutiques = [];
  let articles = [];
  if (ouvert) {
    const { results } = await env.DB.prepare(
      `SELECT a.*, b.nom AS b_nom, b.quartier AS b_quartier, b.texte AS b_texte, b.logo AS b_logo
       FROM articles a JOIN boutiques b ON b.id = a.boutique
       WHERE a.statut = 'en-ligne' AND b.active = 1 ORDER BY a.cree DESC`,
    ).all();
    boutiques = [...new Map(results.map((l) => [l.boutique, { id: l.boutique, nom: l.b_nom, quartier: l.b_quartier, texte: l.b_texte, logo: l.b_logo && `${url.origin}/photos/${l.b_logo}-240` }])).values()];
    articles = results.map(articleDe).map((a) => ({
      id: a.id, nom: a.nom, univers: a.univers, texte: a.texte,
      photos: a.photos.map((p) => `${url.origin}/photos/${p}`),
      offres: [{ boutique: a.boutique, prix: a.prix, tailles: a.tailles, stock: a.stock, etat: a.etat }],
    }));
  }
  return json({ ouvert, boutiques, articles }, 200, { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=30' });
}

async function photo({ env }, cle) {
  const { value, metadata } = await env.PHOTOS.getWithMetadata(cle, { type: 'stream', cacheTtl: 86400 });
  if (!value) return new Response('Photo introuvable', { status: 404 });
  return new Response(value, { headers: {
    'content-type': metadata.type, 'cache-control': 'public, max-age=31536000, immutable',
    'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff',
  } });
}

// ---------- Connexion ----------
async function connexion({ env, requete, ctx }) {
  const db = env.DB;
  const ip = requete.headers.get('cf-connecting-ip') ?? 'locale';
  const maintenant = Date.now();
  const essai = await db.prepare('SELECT nombre FROM essais WHERE ip = ? AND depuis > ?').bind(ip, maintenant - 3600000).first();
  if (essai?.nombre >= ESSAIS_MAX) throw new Refus('Trop de codes essayés. Réessayez dans une heure.', 429);

  const code = normaliserCode((await corpsJson(requete)).code);
  const h = await empreinte(code);
  const admin = normaliserCode(env.ADMIN_CODE);
  const boutique = await db.prepare('SELECT id, nom, active FROM boutiques WHERE code_empreinte = ?').bind(h).first();
  // Un code de gestion trop court est ignoré : il se devinerait.
  const gestion = admin.length >= 12 && h === await empreinte(admin);
  if (!boutique && !gestion) {
    await db.batch([
      db.prepare('DELETE FROM essais WHERE depuis <= ?').bind(maintenant - 3600000),
      db.prepare('INSERT INTO essais (ip, nombre, depuis) VALUES (?, 1, ?) ON CONFLICT (ip) DO UPDATE SET nombre = nombre + 1').bind(ip, maintenant),
    ]);
    throw new Refus('Ce code n’est pas reconnu. Vérifiez-le, ou demandez-en un nouveau à Awouvi.', 401);
  }
  if (!gestion && !boutique.active) throw new Refus('Cette boutique est en pause. Écrivez à Awouvi.', 403);

  const jeton = hasard(40, PETIT);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expire < ?').bind(maintenant),
    db.prepare('INSERT INTO sessions (jeton_empreinte, boutique, code_empreinte, expire) VALUES (?, ?, ?, ?)')
      .bind(await empreinte(jeton), gestion ? null : boutique.id, h, maintenant + DUREE_SESSION),
  ]);
  noter({ env, ctx, qui: gestion ? { role: 'gestion' } : { role: 'boutique', boutique } }, 'Connexion');
  return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=${jeton}; Path=/; Max-Age=${DUREE_SESSION / 1000}; HttpOnly; Secure; SameSite=Strict` });
}

const jetonDe = (requete) => requete.headers.get('cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([a-z0-9]+)`))?.[1];

async function deconnexion({ env, requete }) {
  const jeton = jetonDe(requete);
  if (jeton) await env.DB.prepare('DELETE FROM sessions WHERE jeton_empreinte = ?').bind(await empreinte(jeton)).run();
  return json({ ok: true }, 200, { 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
}

async function session({ env, requete }) {
  const jeton = jetonDe(requete);
  const s = jeton && await env.DB.prepare(
    `SELECT s.boutique, s.code_empreinte, b.nom, b.quartier, b.texte, b.logo, b.active, b.code_empreinte AS code_actuel
     FROM sessions s LEFT JOIN boutiques b ON b.id = s.boutique WHERE s.jeton_empreinte = ? AND s.expire > ?`,
  ).bind(await empreinte(jeton), Date.now()).first();
  if (!s) throw new Refus('Connectez-vous avec votre code.', 401);
  if (s.boutique === null) {
    const admin = normaliserCode(env.ADMIN_CODE);
    if (admin.length < 12 || s.code_empreinte !== await empreinte(admin)) throw new Refus('Connectez-vous avec votre code.', 401);
    return { role: 'gestion' };
  }
  if (!s.active || s.code_empreinte !== s.code_actuel) throw new Refus('Connectez-vous avec votre code.', 401);
  return { role: 'boutique', boutique: { id: s.boutique, nom: s.nom, quartier: s.quartier, texte: s.texte, logo: s.logo } };
}

// ---------- Boutique ----------
async function monEspace({ env, qui }) {
  const reglages = await lireReglages(env.DB);
  if (qui.role === 'gestion') return json({ role: 'gestion' });
  const { results } = await env.DB.prepare('SELECT * FROM articles WHERE boutique = ? ORDER BY cree DESC').bind(qui.boutique.id).all();
  return json({ role: 'boutique', boutique: qui.boutique, articles: results.map(articleDe), validation: reglages.validation, ouvert: reglages.ouvert });
}

async function verifierPhotos(db, boutique, photos) {
  if (!photos.length) return;
  const { results } = await db.prepare(`SELECT id FROM photos WHERE boutique = ? AND id IN (${photos.map(() => '?').join(',')})`)
    .bind(boutique, ...photos).all();
  if (results.length !== photos.length) throw new Refus('Une photo n’est pas bien arrivée. Ajoutez-la de nouveau.');
}

async function effacerPhotos(env, ids) {
  if (!ids.length) return;
  await env.DB.prepare(`DELETE FROM photos WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).run();
  await Promise.all(ids.flatMap((id) => Object.keys(POIDS).map((l) => env.PHOTOS.delete(`${id}-${l}`))));
}

const monArticle = async (db, boutique, id) => {
  const l = await db.prepare('SELECT * FROM articles WHERE id = ? AND boutique = ?').bind(id, boutique).first();
  if (!l) throw new Refus('Cet article n’existe plus.', 404);
  return articleDe(l);
};

async function creerArticle(c) {
  const { env, qui, requete } = c;
  const db = env.DB;
  const a = lireArticle(await corpsJson(requete));
  const { n } = await db.prepare('SELECT COUNT(*) AS n FROM articles WHERE boutique = ?').bind(qui.boutique.id).first();
  if (n >= ARTICLES_MAX) throw new Refus(`${ARTICLES_MAX} articles au plus. Supprimez ceux qui sont vendus.`);
  await verifierPhotos(db, qui.boutique.id, a.photos);
  const id = `v-${hasard(10, PETIT)}`;
  const { validation } = await lireReglages(db);
  const t = Date.now();
  await db.prepare(
    `INSERT INTO articles (id, boutique, nom, univers, texte, etat, prix, tailles, stock, photos, statut, cree, modifie)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, qui.boutique.id, a.nom, a.univers, a.texte, a.etat, a.prix, JSON.stringify(a.tailles), a.stock, JSON.stringify(a.photos), validation ? 'attente' : 'en-ligne', t, t).run();
  noter(c, 'Article ajouté', { article: a.nom, detail: `prix ${a.prix} ; stock ${a.stock} ; tailles ${a.tailles.join(', ')}` });
  return json(await monArticle(db, qui.boutique.id, id), 201);
}

async function modifierArticle(c, id) {
  const { env, qui, requete, ctx } = c;
  const db = env.DB;
  const avant = await monArticle(db, qui.boutique.id, id);
  const a = lireArticle(await corpsJson(requete));
  await verifierPhotos(db, qui.boutique.id, a.photos);
  const { validation } = await lireReglages(db);
  // Un article retiré par Awouvi repasse toujours par Awouvi.
  const statut = avant.statut === 'a-corriger' || (validation && aRevoir(avant, a)) ? 'attente' : avant.statut;
  await db.prepare(
    `UPDATE articles SET nom = ?, univers = ?, texte = ?, etat = ?, prix = ?, tailles = ?, stock = ?, photos = ?, statut = ?, motif = '', modifie = ?
     WHERE id = ? AND boutique = ?`,
  ).bind(a.nom, a.univers, a.texte, a.etat, a.prix, JSON.stringify(a.tailles), a.stock, JSON.stringify(a.photos), statut, Date.now(), id, qui.boutique.id).run();
  ctx.waitUntil(effacerPhotos(env, avant.photos.filter((p) => !a.photos.includes(p))));
  const detail = changements(avant, a);
  if (detail) noter(c, 'Article modifié', { article: a.nom, detail });
  return json(await monArticle(db, qui.boutique.id, id));
}

async function changerStock(c, id) {
  const { env, qui, requete } = c;
  const stock = entier((await corpsJson(requete)).stock, 'le stock', 0, 999);
  const avant = await monArticle(env.DB, qui.boutique.id, id);
  await env.DB.prepare('UPDATE articles SET stock = ?, modifie = ? WHERE id = ? AND boutique = ?').bind(stock, Date.now(), id, qui.boutique.id).run();
  if (stock !== avant.stock) noter(c, 'Stock changé', { article: avant.nom, detail: `stock ${avant.stock} → ${stock}` });
  return json(await monArticle(env.DB, qui.boutique.id, id));
}

async function supprimerArticle(c, id) {
  const { env, qui, ctx } = c;
  const a = await monArticle(env.DB, qui.boutique.id, id);
  await env.DB.prepare('DELETE FROM articles WHERE id = ? AND boutique = ?').bind(id, qui.boutique.id).run();
  ctx.waitUntil(effacerPhotos(env, a.photos));
  noter(c, 'Article supprimé', { article: a.nom, detail: `stock ${a.stock}` });
  return json({ ok: true });
}

// Le téléphone envoie l'image déjà réduite, une fois par largeur.
async function lireImages(requete, id, largeurs) {
  if (Number(requete.headers.get('content-length')) > 1300000) throw new Refus('Cette photo est trop lourde.', 413);
  const f = await requete.formData().catch(() => { throw new Refus('La photo n’est pas bien arrivée. Réessayez.'); });
  return Promise.all(largeurs.map(async (l) => {
    const fichier = f.get(`p${l}`);
    if (!fichier || typeof fichier === 'string') throw new Refus('La photo n’est pas bien arrivée. Réessayez.');
    if (fichier.size > POIDS[l]) throw new Refus('Cette photo est trop lourde.', 413);
    const octets = await fichier.arrayBuffer();
    const type = typeImage(octets);
    if (!type) throw new Refus('Ce fichier n’est pas une photo.');
    return { cle: `${id}-${l}`, octets, type };
  }));
}

async function garderImages(env, boutique, id, versions) {
  await Promise.all(versions.map((v) => env.PHOTOS.put(v.cle, v.octets, { metadata: { type: v.type } })));
  await env.DB.prepare('INSERT INTO photos (id, boutique, creee) VALUES (?, ?, ?)').bind(id, boutique, Date.now()).run();
}

async function recevoirPhoto({ env, qui, requete, ctx }) {
  const id = hasard(20, PETIT);
  const versions = await lireImages(requete, id, [480, 960]);

  // Photos envoyées puis jamais rattachées à un article : effacées après un jour.
  const { results } = await env.DB.prepare(
    `SELECT id FROM photos WHERE boutique = ?1 AND creee < ?2 AND id NOT IN
       (SELECT j.value FROM articles a, json_each(a.photos) j WHERE a.boutique = ?1)
       AND id NOT IN (SELECT logo FROM boutiques WHERE id = ?1) LIMIT 20`,
  ).bind(qui.boutique.id, Date.now() - JOUR).all();
  ctx.waitUntil(effacerPhotos(env, results.map((l) => l.id)));

  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM photos WHERE boutique = ? AND creee > ?').bind(qui.boutique.id, Date.now() - JOUR).first();
  if (n >= 200) throw new Refus('200 photos par jour au plus. Continuez demain.', 429);
  await garderImages(env, qui.boutique.id, id, versions);
  return json({ id }, 201);
}

// Le vendeur change son logo, Awouvi celui de n'importe quelle boutique (identifiant dans l'adresse).
async function changerLogo(c, boutique = c.qui.boutique.id) {
  const { env, requete, ctx } = c;
  const avant = await env.DB.prepare('SELECT logo FROM boutiques WHERE id = ?').bind(boutique).first();
  if (!avant) throw new Refus('Cette boutique n’existe pas.', 404);
  let logo = '';
  if (requete.method === 'PUT') {
    logo = hasard(20, PETIT);
    await garderImages(env, boutique, logo, await lireImages(requete, logo, [240]));
  }
  await env.DB.prepare('UPDATE boutiques SET logo = ? WHERE id = ?').bind(logo, boutique).run();
  if (avant.logo) ctx.waitUntil(effacerPhotos(env, [avant.logo]));
  noter(c, logo ? 'Logo changé' : 'Logo retiré', nomBoutique(env.DB, boutique));
  return json({ logo });
}

async function modifierMaBoutique(c) {
  const { env, qui, requete } = c;
  const d = await corpsJson(requete);
  await env.DB.prepare('UPDATE boutiques SET quartier = ?, texte = ? WHERE id = ?')
    .bind(texte(d.quartier, 'le quartier', 40), texte(d.texte, 'la présentation', 160), qui.boutique.id).run();
  noter(c, 'Boutique modifiée', { detail: 'quartier ou présentation' });
  return json({ ok: true });
}

// ---------- Gestion Awouvi ----------
async function gestion({ env }) {
  const [reglages, b, a, acces] = await Promise.all([
    lireReglages(env.DB),
    env.DB.prepare('SELECT id, nom, quartier, texte, logo, active FROM boutiques ORDER BY nom').all(),
    env.DB.prepare('SELECT * FROM articles ORDER BY modifie DESC').all(),
    env.DB.prepare("SELECT cree FROM acces WHERE nom = 'excel'").first(),
  ]);
  return json({ reglages, classeur: !!acces, boutiques: b.results.map((x) => ({ ...x, active: !!x.active })), articles: a.results.map(articleDe) });
}

async function creerBoutique(c) {
  const { env, requete } = c;
  const d = await corpsJson(requete);
  const nom = texte(d.nom, 'le nom de la boutique', 40, true);
  const base = identifiant(nom);
  const { results } = await env.DB.prepare('SELECT id FROM boutiques WHERE id = ?1 OR id LIKE ?1 || \'-%\'').bind(base).all();
  const pris = new Set(results.map((l) => l.id));
  let id = base;
  for (let i = 2; pris.has(id); i++) id = `${base}-${i}`;
  const code = nouveauCode();
  await env.DB.prepare('INSERT INTO boutiques (id, nom, quartier, texte, code_empreinte, creee) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, nom, texte(d.quartier, 'le quartier', 40), texte(d.texte, 'la présentation', 160), await empreinte(normaliserCode(code)), Date.now()).run();
  noter(c, 'Boutique créée', { boutique: nom });
  return json({ id, nom, code }, 201);
}

async function changerCode(c, id) {
  const { env } = c;
  const code = nouveauCode();
  const { meta } = await env.DB.prepare('UPDATE boutiques SET code_empreinte = ? WHERE id = ?').bind(await empreinte(normaliserCode(code)), id).run();
  if (!meta.changes) throw new Refus('Cette boutique n’existe pas.', 404);
  noter(c, 'Nouveau code', nomBoutique(env.DB, id));
  return json({ id, code });
}

async function modifierBoutique(c, id) {
  const { env, requete } = c;
  const d = await corpsJson(requete);
  const { meta } = await env.DB.prepare('UPDATE boutiques SET active = ? WHERE id = ?').bind(d.active ? 1 : 0, id).run();
  if (!meta.changes) throw new Refus('Cette boutique n’existe pas.', 404);
  noter(c, d.active ? 'Boutique réactivée' : 'Boutique en pause', nomBoutique(env.DB, id));
  return json({ ok: true });
}

async function jugerArticle(c, id) {
  const { env, requete } = c;
  const d = await corpsJson(requete);
  if (!['en-ligne', 'a-corriger'].includes(d.statut)) throw new Refus('Choix inconnu.');
  const motif = d.statut === 'a-corriger' ? texte(d.motif, 'le motif', 200, true) : '';
  // « modifie » est celui de la version relue : si le vendeur vient de la changer, on relit.
  const { meta } = await env.DB.prepare('UPDATE articles SET statut = ?, motif = ? WHERE id = ? AND modifie = ?').bind(d.statut, motif, id, d.modifie ?? 0).run();
  if (!meta.changes) throw new Refus('Le vendeur vient de modifier ou de supprimer cet article. Relisez-le.', 409);
  noter(c, motif ? 'Correction demandée' : 'Article mis en ligne', () => env.DB.prepare('SELECT a.nom AS article, b.nom AS boutique, a.motif AS detail FROM articles a JOIN boutiques b ON b.id = a.boutique WHERE a.id = ?').bind(id).first());
  return json({ ok: true });
}

async function changerReglages(c) {
  const { env, requete } = c;
  const d = await corpsJson(requete);
  const choix = ['ouvert', 'validation'].filter((r) => typeof d[r] === 'boolean');
  if (!choix.length) throw new Refus('Choix inconnu.');
  await env.DB.batch(choix.map((r) => env.DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2').bind(r, d[r] ? 1 : 0)));
  noter(c, 'Réglage changé', { detail: choix.map((r) => `${r === 'ouvert' ? 'vrais articles' : 'relecture'} : ${d[r] ? 'oui' : 'non'}`).join(' ; ') });
  return json(await lireReglages(env.DB));
}

// ---------- Aiguillage : méthode, chemin, qui a le droit ----------
const ID = '([a-z0-9-]+)';
const ROUTES = [
  ['GET', '/api/catalogue', 'public', catalogue],
  ['POST', '/api/activite', 'site', activite],
  ['GET', '/api/journal', 'public', lireJournal],
  ['GET', '/photos/([a-z0-9]+-(?:240|480|960))', 'public', photo],
  ['POST', '/api/connexion', 'public', connexion],
  ['POST', '/api/deconnexion', 'public', deconnexion],
  ['GET', '/api/moi', 'tous', monEspace],
  ['PUT', '/api/boutique', 'boutique', modifierMaBoutique],
  ['PUT', '/api/logo', 'boutique', changerLogo],
  ['DELETE', '/api/logo', 'boutique', changerLogo],
  ['POST', '/api/photos', 'boutique', recevoirPhoto],
  ['POST', '/api/articles', 'boutique', creerArticle],
  ['PUT', `/api/articles/${ID}`, 'boutique', modifierArticle],
  ['PATCH', `/api/articles/${ID}`, 'boutique', changerStock],
  ['DELETE', `/api/articles/${ID}`, 'boutique', supprimerArticle],
  ['GET', '/api/gestion', 'gestion', gestion],
  ['POST', '/api/gestion/boutiques', 'gestion', creerBoutique],
  ['POST', `/api/gestion/boutiques/${ID}/code`, 'gestion', changerCode],
  ['PUT', `/api/gestion/boutiques/${ID}/logo`, 'gestion', changerLogo],
  ['DELETE', `/api/gestion/boutiques/${ID}/logo`, 'gestion', changerLogo],
  ['PATCH', `/api/gestion/boutiques/${ID}`, 'gestion', modifierBoutique],
  ['PATCH', `/api/gestion/articles/${ID}`, 'gestion', jugerArticle],
  ['PUT', '/api/gestion/reglages', 'gestion', changerReglages],
  ['POST', '/api/gestion/classeur', 'gestion', ouvrirClasseur],
].map(([methode, chemin, acces, faire]) => ({ methode, motif: new RegExp(`^${chemin}$`), acces, faire }));

export default {
  async fetch(requete, env, ctx) {
    const url = new URL(requete.url);
    try {
      for (const r of ROUTES) {
        const m = requete.method === r.methode && url.pathname.match(r.motif);
        if (!m) continue;
        // Une autre page ne peut pas agir à la place du vendeur connecté.
        if (r.methode !== 'GET' && requete.headers.get('origin') !== (r.acces === 'site' ? SITE : url.origin)) throw new Refus('Demande refusée.', 403);
        const c = { requete, env, ctx, url };
        if (!['public', 'site'].includes(r.acces)) {
          c.qui = await session(c);
          if (r.acces !== 'tous' && c.qui.role !== r.acces) throw new Refus('Cet espace n’est pas le vôtre.', 403);
        }
        return await r.faire(c, m[1]);
      }
      return json({ erreur: 'Adresse inconnue.' }, 404);
    } catch (e) {
      if (e instanceof Refus) return json({ erreur: e.message }, e.statut);
      console.error(e);
      return json({ erreur: 'Un problème est survenu. Réessayez dans un instant.' }, 500);
    }
  },
};
