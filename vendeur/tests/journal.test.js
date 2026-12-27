import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import serveur from '../src/index.js';
import { avecCle, CLE_VIDE } from '../public/classeur.js';
import { fauxD1, fauxKV } from './faux-cloudflare.js';

const O = 'https://vendeur.test';
const SITE = 'https://awouvi.pierredegboevi.com';
const ADMIN = 'code-de-gestion-1234';
const veste = { nom: 'Veste en jean', univers: 'vintage', texte: '', etat: '', prix: 9000, tailles: ['M', 'L'], stock: 2, photos: [] };

async function marche() {
  const env = { DB: fauxD1(), PHOTOS: fauxKV(), ADMIN_CODE: ADMIN };
  const attentes = [];
  const appeler = async (methode, chemin, corps, entetes = {}) => {
    const r = await serveur.fetch(new Request(O + chemin, { method: methode, headers: { origin: O, ...entetes }, body: corps && JSON.stringify(corps) }), env, { waitUntil: (p) => attentes.push(p) });
    await Promise.all(attentes.splice(0));
    return { statut: r.status, d: await r.json().catch(() => null), entetes: r.headers };
  };
  const connecter = async (code) => {
    const cookie = (await appeler('POST', '/api/connexion', { code })).entetes.get('set-cookie').split(';')[0];
    return (m, c, corps) => appeler(m, c, corps, { cookie });
  };
  const gestion = await connecter(ADMIN);
  const { code } = (await gestion('POST', '/api/gestion/boutiques', { nom: 'Papa des Jeans' })).d;
  const vendeur = await connecter(code);
  const a = (await vendeur('POST', '/api/articles', veste)).d;
  const publier = () => gestion('PATCH', `/api/gestion/articles/${a.id}`, { statut: 'en-ligne', modifie: a.modifie });
  const site = (type, lignes, origin = SITE) => appeler('POST', '/api/activite', { type, lignes }, { origin });
  const cle = async () => (await gestion('POST', '/api/gestion/classeur', {})).d.cle;
  const lire = (c) => appeler('GET', '/api/journal', undefined, c ? { 'x-awouvi-cle': c } : {});
  return { env, a, gestion, vendeur, publier, site, cle, lire };
}

const de = (lignes, activite) => lignes.filter((l) => l[2] === activite);

test('le site compte visites et articles, une ligne par jour', async () => {
  const { a, publier, site, cle, lire } = await marche();
  await site('vue', [{ article: a.id }]);
  await publier();
  for (let i = 0; i < 3; i++) assert.equal((await site('visite')).statut, 204);
  for (let i = 0; i < 2; i++) await site('vue', [{ article: a.id }]);
  await site('panier', [{ article: a.id }]);
  await site('vue', [{ article: 'inconnu' }]);
  const { d } = await lire(await cle());
  assert.deepEqual(de(d, 'Visite').map((l) => l[6]), [3]);
  assert.deepEqual(de(d, 'Article vu').map((l) => l.slice(3, 7)), [['Papa des Jeans', 'Veste en jean', '', 2]]);
  assert.equal(de(d, 'Ajout au panier').length, 1);
  assert.match(d[0][0], /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
});

test('une commande prend le prix de la base et ne garde rien du client', async () => {
  const { a, publier, site, cle, lire } = await marche();
  await publier();
  const lignes = [{ article: a.id, taille: 'M', quantite: 2, prix: 1, nom: 'Afi', quartier: 'Bè' }, { article: a.id, taille: '=1+1', quantite: 1 }, { article: 'autre', taille: 'M', quantite: 1 }];
  assert.equal((await site('commande', lignes)).statut, 204);
  const { d } = await lire(await cle());
  const c = de(d, 'Commande').sort((x, y) => x[8].localeCompare(y[8]));
  assert.deepEqual(c.map((l) => l.slice(3, 8)), [['Papa des Jeans', 'Veste en jean', 'M', 2, 18000], ['Papa des Jeans', 'Veste en jean', '', 1, 9000]]);
  assert.deepEqual(c.map((l) => l[8].slice(5)), ['-1', '-2']);
  assert.equal(c[0][8].slice(0, 5), c[1][8].slice(0, 5));
  assert.doesNotMatch(JSON.stringify(d), /Afi|Bè/);
});

test('envois refusés : autre site, activité inconnue, quantité étrange, trop de commandes', async () => {
  const { a, publier, site, env } = await marche();
  await publier();
  assert.equal((await site('visite', undefined, 'https://ailleurs.test')).statut, 403);
  assert.equal((await site('toString')).statut, 400);
  assert.equal((await site('commande', [{ article: a.id, taille: 'M', quantite: -5 }])).statut, 400);
  const pleine = Array(30).fill({ article: a.id, taille: 'M', quantite: 1 });
  for (let i = 0; i < 10; i++) assert.equal((await site('commande', pleine)).statut, 204);
  assert.equal((await site('commande', pleine)).statut, 429);
  assert.equal(env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM journal WHERE activite = 'Commande'").get().n, 300);
});

test('les gestes des boutiques et d’Awouvi sont notés avec leur détail', async () => {
  const { a, vendeur, gestion, publier, cle, lire } = await marche();
  await publier();
  await vendeur('PATCH', `/api/articles/${a.id}`, { stock: 1 });
  await vendeur('PATCH', `/api/articles/${a.id}`, { stock: 1 });
  await vendeur('PUT', `/api/articles/${a.id}`, { ...veste, stock: 1, prix: 8000 });
  await vendeur('DELETE', `/api/articles/${a.id}`);
  await gestion('PATCH', '/api/gestion/boutiques/papa-des-jeans', { active: false });
  const { d } = await lire(await cle());
  const vu = (x) => de(d, x).map((l) => [l[1], l[3], l[4], l[9]]);
  assert.deepEqual(vu('Article ajouté'), [['Vendeur', 'Papa des Jeans', 'Veste en jean', 'prix 9000 ; stock 2 ; tailles M, L']]);
  assert.deepEqual(vu('Article mis en ligne'), [['Awouvi', 'Papa des Jeans', 'Veste en jean', '']]);
  assert.deepEqual(vu('Stock changé'), [['Vendeur', 'Papa des Jeans', 'Veste en jean', 'stock 2 → 1']]);
  assert.deepEqual(vu('Article modifié'), [['Vendeur', 'Papa des Jeans', 'Veste en jean', 'prix 9000 → 8000']]);
  assert.equal(vu('Article supprimé').length, 1);
  assert.deepEqual(vu('Boutique en pause'), [['Awouvi', 'Papa des Jeans', '', '']]);
  assert.equal(vu('Connexion').length, 2);
});

test('une panne du journal ne bloque pas le vendeur', async () => {
  const { env, vendeur } = await marche();
  env.DB.sqlite.exec('DROP TABLE journal');
  const erreur = console.error;
  console.error = () => {};
  try { assert.equal((await vendeur('POST', '/api/articles', veste)).statut, 201); } finally { console.error = erreur; }
});

test('seule la dernière clé ouvre le journal, et seule la gestion en crée', async () => {
  const { vendeur, gestion, cle, lire } = await marche();
  assert.equal((await lire()).statut, 410);
  assert.equal((await gestion('GET', '/api/gestion')).d.classeur, false);
  const c1 = await cle();
  assert.equal((await lire(c1)).statut, 200);
  const c2 = await cle();
  assert.equal((await lire(c1)).statut, 410);
  assert.equal((await lire(c2)).statut, 200);
  assert.equal((await gestion('GET', '/api/gestion')).d.classeur, true);
  assert.equal((await vendeur('POST', '/api/gestion/classeur', {})).statut, 403);
});

test('la clé entre dans le modèle Excel sans abîmer le fichier', () => {
  const modele = new Uint8Array(readFileSync(new URL('../public/classeur-modele.xlsx', import.meta.url)));
  const cle = 'abcdefghijkmnpqrstuvwxyz23456789';
  const xlsx = avecCle(modele, cle);
  assert.equal(xlsx.length, modele.length);
  const f = join(mkdtempSync(join(tmpdir(), 'awouvi-')), 'c.xlsx');
  writeFileSync(f, xlsx);
  // Python relit les deux zips et leurs sommes de contrôle.
  const section = execFileSync('python3', ['-I', '-c', `
import base64, io, re, struct, sys, zipfile
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
b = base64.b64decode(re.search('>([A-Za-z0-9+/=]+)<', z.read('customXml/item1.xml').decode('utf-16')).group(1))
p = zipfile.ZipFile(io.BytesIO(b[8:8 + struct.unpack('<I', b[4:8])[0]])); assert p.testzip() is None
sys.stdout.buffer.write(p.read('Formulas/Section1.m'))`, f]).toString();
  assert.ok(section.includes(`"${cle}"`));
  assert.ok(section.includes('https://vendeur.awouvi.pierredegboevi.com/api/journal'));
  assert.ok(!section.includes(CLE_VIDE));
  assert.throws(() => avecCle(modele, 'courte'));
});
