// Serveur de l'espace vendeur (Cloudflare Worker).
// - /api/catalogue et /photos/… sont publics : le site Awouvi les lit.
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
async function connexion({ env, requete }) {
  const db = env.DB;
  const ip = requete.headers.get('cf-connecting-ip') ?? 'locale';
  const maintenant = Date.now();
  const essai = await db.prepare('SELECT nombre FROM essais WHERE ip = ? AND depuis > ?').bind(ip, maintenant - 3600000).first();
  if (essai?.nombre >= ESSAIS_MAX) throw new Refus('Trop de codes essayés. Réessayez dans une heure.', 429);

  const code = normaliserCode((await corpsJson(requete)).code);
  const h = await empreinte(code);
  const admin = normaliserCode(env.ADMIN_CODE);
  const boutique = await db.prepare('SELECT id, active FROM boutiques WHERE code_empreinte = ?').bind(h).first();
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

async function creerArticle({ env, qui, requete }) {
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
  return json(await monArticle(db, qui.boutique.id, id), 201);
}

async function modifierArticle({ env, qui, requete, ctx }, id) {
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
  return json(await monArticle(db, qui.boutique.id, id));
}

async function changerStock({ env, qui, requete }, id) {
  const stock = entier((await corpsJson(requete)).stock, 'le stock', 0, 999);
  await env.DB.prepare('UPDATE articles SET stock = ?, modifie = ? WHERE id = ? AND boutique = ?').bind(stock, Date.now(), id, qui.boutique.id).run();
  return json(await monArticle(env.DB, qui.boutique.id, id));
}

async function supprimerArticle({ env, qui, ctx }, id) {
  const a = await monArticle(env.DB, qui.boutique.id, id);
  await env.DB.prepare('DELETE FROM articles WHERE id = ? AND boutique = ?').bind(id, qui.boutique.id).run();
  ctx.waitUntil(effacerPhotos(env, a.photos));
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
async function changerLogo({ env, qui, requete, ctx }, boutique = qui.boutique.id) {
  const avant = await env.DB.prepare('SELECT logo FROM boutiques WHERE id = ?').bind(boutique).first();
  if (!avant) throw new Refus('Cette boutique n’existe pas.', 404);
  let logo = '';
  if (requete.method === 'PUT') {
    logo = hasard(20, PETIT);
    await garderImages(env, boutique, logo, await lireImages(requete, logo, [240]));
  }
  await env.DB.prepare('UPDATE boutiques SET logo = ? WHERE id = ?').bind(logo, boutique).run();
  if (avant.logo) ctx.waitUntil(effacerPhotos(env, [avant.logo]));
  return json({ logo });
}

async function modifierMaBoutique({ env, qui, requete }) {
  const d = await corpsJson(requete);
  await env.DB.prepare('UPDATE boutiques SET quartier = ?, texte = ? WHERE id = ?')
    .bind(texte(d.quartier, 'le quartier', 40), texte(d.texte, 'la présentation', 160), qui.boutique.id).run();
  return json({ ok: true });
}

// ---------- Gestion Awouvi ----------
async function gestion({ env }) {
  const [reglages, b, a] = await Promise.all([
    lireReglages(env.DB),
    env.DB.prepare('SELECT id, nom, quartier, texte, logo, active FROM boutiques ORDER BY nom').all(),
    env.DB.prepare('SELECT * FROM articles ORDER BY modifie DESC').all(),
  ]);
  return json({ reglages, boutiques: b.results.map((x) => ({ ...x, active: !!x.active })), articles: a.results.map(articleDe) });
}

async function creerBoutique({ env, requete }) {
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
  return json({ id, nom, code }, 201);
}

async function changerCode({ env }, id) {
  const code = nouveauCode();
  const { meta } = await env.DB.prepare('UPDATE boutiques SET code_empreinte = ? WHERE id = ?').bind(await empreinte(normaliserCode(code)), id).run();
  if (!meta.changes) throw new Refus('Cette boutique n’existe pas.', 404);
  return json({ id, code });
}

async function modifierBoutique({ env, requete }, id) {
  const d = await corpsJson(requete);
  const { meta } = await env.DB.prepare('UPDATE boutiques SET active = ? WHERE id = ?').bind(d.active ? 1 : 0, id).run();
  if (!meta.changes) throw new Refus('Cette boutique n’existe pas.', 404);
  return json({ ok: true });
}

async function jugerArticle({ env, requete }, id) {
  const d = await corpsJson(requete);
  if (!['en-ligne', 'a-corriger'].includes(d.statut)) throw new Refus('Choix inconnu.');
  const motif = d.statut === 'a-corriger' ? texte(d.motif, 'le motif', 200, true) : '';
  // « modifie » est celui de la version relue : si le vendeur vient de la changer, on relit.
  const { meta } = await env.DB.prepare('UPDATE articles SET statut = ?, motif = ? WHERE id = ? AND modifie = ?').bind(d.statut, motif, id, d.modifie ?? 0).run();
  if (!meta.changes) throw new Refus('Le vendeur vient de modifier ou de supprimer cet article. Relisez-le.', 409);
  return json({ ok: true });
}

async function changerReglages({ env, requete }) {
  const d = await corpsJson(requete);
  const choix = ['ouvert', 'validation'].filter((c) => typeof d[c] === 'boolean');
  if (!choix.length) throw new Refus('Choix inconnu.');
  await env.DB.batch(choix.map((c) => env.DB.prepare('INSERT INTO reglages (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = ?2').bind(c, d[c] ? 1 : 0)));
  return json(await lireReglages(env.DB));
}

// ---------- Aiguillage : méthode, chemin, qui a le droit ----------
const ID = '([a-z0-9-]+)';
const ROUTES = [
  ['GET', '/api/catalogue', 'public', catalogue],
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
].map(([methode, chemin, acces, faire]) => ({ methode, motif: new RegExp(`^${chemin}$`), acces, faire }));

export default {
  async fetch(requete, env, ctx) {
    const url = new URL(requete.url);
    try {
      for (const r of ROUTES) {
        const m = requete.method === r.methode && url.pathname.match(r.motif);
        if (!m) continue;
        // Une autre page ne peut pas agir à la place du vendeur connecté.
        if (r.methode !== 'GET' && requete.headers.get('origin') !== url.origin) throw new Refus('Demande refusée.', 403);
        const c = { requete, env, ctx, url };
        if (r.acces !== 'public') {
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
