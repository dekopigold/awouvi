import test from 'node:test';
import assert from 'node:assert/strict';
import serveur from '../src/index.js';
import { lireArticle, texte, nouveauCode } from '../src/regles.js';
import { fauxD1, fauxKV } from './faux-cloudflare.js';

const O = 'https://vendeur.test';
const ADMIN = 'code-de-gestion-1234';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);

function installer() {
  const env = { DB: fauxD1(), PHOTOS: fauxKV(), ADMIN_CODE: ADMIN };
  const attentes = [];
  const appeler = async (methode, chemin, corps, { cookie = '', origin = O, ip = '1.1.1.1' } = {}) => {
    const formulaire = corps instanceof FormData;
    const r = await serveur.fetch(new Request(O + chemin, {
      method: methode, headers: { cookie, origin, 'cf-connecting-ip': ip }, body: corps && (formulaire ? corps : JSON.stringify(corps)),
    }), env, { waitUntil: (p) => attentes.push(p) });
    await Promise.all(attentes.splice(0));
    const d = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer();
    return { statut: r.status, d, entetes: r.headers };
  };
  const connecter = async (code) => {
    const r = await appeler('POST', '/api/connexion', { code });
    assert.equal(r.statut, 200);
    const cookie = r.entetes.get('set-cookie').split(';')[0];
    return (m, c, corps, o) => appeler(m, c, corps, { cookie, ...o });
  };
  return { env, appeler, connecter };
}

const envoyerPhoto = async (qui, octets = JPEG) => {
  const f = new FormData();
  for (const l of [480, 960]) f.append(`p${l}`, new File([octets], 'x.jpg'));
  return qui('POST', '/api/photos', f);
};

const veste = (photos, plus = {}) => ({ nom: 'Veste en jean', univers: 'vintage', texte: 'Coupe large', etat: 'Bon état', prix: 9000, tailles: ['M', 'l'], stock: 2, photos, ...plus });

async function marche() {
  const m = installer();
  const gestion = await m.connecter(ADMIN);
  const a = (await gestion('POST', '/api/gestion/boutiques', { nom: 'Maison Été' })).d;
  const b = (await gestion('POST', '/api/gestion/boutiques', { nom: 'Maison Été' })).d;
  return { ...m, gestion, a, b, va: await m.connecter(a.code), vb: await m.connecter(b.code) };
}

test('de l’ajout par le vendeur jusqu’au catalogue public', async () => {
  const { appeler, gestion, a, va } = await marche();
  const p = (await envoyerPhoto(va)).d.id;
  const cree = await va('POST', '/api/articles', veste([p]));
  assert.equal(cree.statut, 201);
  assert.equal(cree.d.statut, 'attente');
  assert.deepEqual(cree.d.tailles, ['M', 'L']);

  const catalogue = async () => (await appeler('GET', '/api/catalogue')).d;
  await gestion('PUT', '/api/gestion/reglages', { ouvert: true });
  assert.equal((await catalogue()).articles.length, 0, 'en attente : invisible');

  const vue = (await gestion('GET', '/api/gestion')).d.articles[0];
  assert.equal((await gestion('PATCH', `/api/gestion/articles/${vue.id}`, { statut: 'en-ligne', modifie: vue.modifie })).statut, 200);
  const c = await catalogue();
  assert.deepEqual(c.boutiques, [{ id: 'maison-ete', nom: 'Maison Été', quartier: '', texte: '', logo: '' }]);
  assert.deepEqual(c.articles[0].offres, [{ boutique: a.id, prix: 9000, tailles: ['M', 'L'], stock: 2, etat: 'Bon état' }]);
  assert.equal(c.articles[0].photos[0], `${O}/photos/${p}`);
  const image = await appeler('GET', `/photos/${p}-480`);
  assert.equal(image.entetes.get('content-type'), 'image/jpeg');

  await gestion('PUT', '/api/gestion/reglages', { ouvert: false });
  assert.equal((await catalogue()).articles.length, 0, 'fermé : rien de public');
});

test('prix et stock changent tout de suite, une nouvelle photo repasse en validation', async () => {
  const { gestion, va, env } = await marche();
  const [p, q] = [(await envoyerPhoto(va)).d.id, (await envoyerPhoto(va)).d.id];
  const { id, modifie } = (await va('POST', '/api/articles', veste([p]))).d;
  await gestion('PATCH', `/api/gestion/articles/${id}`, { statut: 'en-ligne', modifie });
  assert.equal((await va('PATCH', `/api/articles/${id}`, { stock: 0 })).d.stock, 0);
  assert.equal((await va('PUT', `/api/articles/${id}`, veste([p], { prix: 7500, tailles: ['XL'] }))).d.statut, 'en-ligne');
  assert.equal((await va('PUT', `/api/articles/${id}`, veste([q]))).d.statut, 'attente');
  assert.equal(env.PHOTOS.m.has(`${p}-480`), false, 'l’ancienne photo est effacée');
  await gestion('PUT', '/api/gestion/reglages', { validation: false });
  assert.equal((await va('POST', '/api/articles', veste([q]))).d.statut, 'en-ligne');
});

test('un article retiré revient toujours par la validation', async () => {
  const { gestion, va } = await marche();
  await gestion('PUT', '/api/gestion/reglages', { validation: false });
  const p = (await envoyerPhoto(va)).d.id;
  const { id, modifie } = (await va('POST', '/api/articles', veste([p]))).d;
  assert.equal((await gestion('PATCH', `/api/gestion/articles/${id}`, { statut: 'a-corriger', modifie })).statut, 400, 'motif obligatoire');
  await gestion('PATCH', `/api/gestion/articles/${id}`, { statut: 'a-corriger', motif: 'Photo floue', modifie });
  assert.equal((await va('GET', '/api/moi')).d.articles[0].motif, 'Photo floue');
  assert.equal((await va('PUT', `/api/articles/${id}`, veste([p]))).d.statut, 'attente');
});

test('on ne publie pas une version que personne n’a relue', async () => {
  const { gestion, va, env } = await marche();
  const p = (await envoyerPhoto(va)).d.id;
  const { id, modifie } = (await va('POST', '/api/articles', veste([p]))).d;
  env.DB.sqlite.exec('UPDATE articles SET modifie = modifie + 1');
  assert.equal((await gestion('PATCH', `/api/gestion/articles/${id}`, { statut: 'en-ligne', modifie })).statut, 409);
});

test('une boutique ne touche pas aux articles ni aux photos d’une autre', async () => {
  const { va, vb } = await marche();
  const p = (await envoyerPhoto(va)).d.id;
  const { id } = (await va('POST', '/api/articles', veste([p]))).d;
  assert.equal((await vb('GET', '/api/moi')).d.articles.length, 0);
  assert.equal((await vb('PATCH', `/api/articles/${id}`, { stock: 0 })).statut, 404);
  assert.equal((await vb('PUT', `/api/articles/${id}`, veste([p]))).statut, 404);
  assert.equal((await vb('DELETE', `/api/articles/${id}`)).statut, 404);
  assert.equal((await vb('POST', '/api/articles', veste([p]))).statut, 400);
  assert.equal((await va('GET', '/api/moi')).d.articles[0].stock, 2);
});

test('la gestion est fermée aux boutiques et aux inconnus', async () => {
  const { appeler, va, gestion } = await marche();
  for (const [m, c] of [['GET', '/api/gestion'], ['POST', '/api/gestion/boutiques'], ['PUT', '/api/gestion/reglages'], ['PATCH', '/api/gestion/articles/x'], ['POST', '/api/gestion/boutiques/x/code']]) {
    const corps = m === 'GET' ? undefined : { ouvert: true };
    assert.equal((await va(m, c, corps)).statut, 403);
    assert.equal((await appeler(m, c, corps)).statut, 401);
  }
  assert.equal((await gestion('POST', '/api/articles', veste(['x']))).statut, 403);
});

test('une demande venue d’un autre site est refusée', async () => {
  const { va } = await marche();
  assert.equal((await va('PUT', '/api/boutique', { quartier: 'Bè' }, { origin: 'https://ailleurs.test' })).statut, 403);
});

test('changer le code ou mettre en pause coupe l’accès et cache la boutique', async () => {
  const { gestion, a, b, va, vb, connecter, appeler } = await marche();
  const neuf = (await gestion('POST', `/api/gestion/boutiques/${a.id}/code`)).d.code;
  assert.equal((await va('GET', '/api/moi')).statut, 401);
  assert.equal((await appeler('POST', '/api/connexion', { code: a.code })).statut, 401);
  const encore = await connecter(neuf.toLowerCase().replaceAll('-', ' '));
  assert.equal((await encore('GET', '/api/moi')).statut, 200);
  await gestion('PATCH', `/api/gestion/boutiques/${b.id}`, { active: false });
  assert.equal((await vb('GET', '/api/moi')).statut, 401);
  assert.equal((await appeler('POST', '/api/connexion', { code: b.code })).statut, 403);
});

test('la déconnexion ferme la session', async () => {
  const { va } = await marche();
  await va('POST', '/api/deconnexion');
  assert.equal((await va('GET', '/api/moi')).statut, 401);
});

test('les codes ne se devinent pas : essais limités, code de gestion court ignoré', async () => {
  const { appeler, env } = installer();
  env.ADMIN_CODE = 'court';
  assert.equal((await appeler('POST', '/api/connexion', { code: 'court' })).statut, 401);
  env.ADMIN_CODE = undefined;
  assert.equal((await appeler('POST', '/api/connexion', { code: '' })).statut, 401);
  env.ADMIN_CODE = ADMIN;
  for (let i = 0; i < 18; i++) await appeler('POST', '/api/connexion', { code: 'faux' });
  assert.equal((await appeler('POST', '/api/connexion', { code: ADMIN })).statut, 429);
  assert.equal((await appeler('POST', '/api/connexion', { code: ADMIN }, { ip: '2.2.2.2' })).statut, 200);
  assert.match(nouveauCode(), /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
});

test('seules les vraies photos sont acceptées, et les oubliées sont effacées', async () => {
  const { va, env } = await marche();
  assert.equal((await envoyerPhoto(va, new TextEncoder().encode('<script>alert(1)</script>'))).statut, 400);
  const oubliee = (await envoyerPhoto(va)).d.id;
  const gardee = (await envoyerPhoto(va)).d.id;
  await va('POST', '/api/articles', veste([gardee]));
  env.DB.sqlite.exec('UPDATE photos SET creee = 0');
  await envoyerPhoto(va);
  assert.equal(env.PHOTOS.m.has(`${oubliee}-960`), false);
  assert.equal(env.PHOTOS.m.has(`${gardee}-960`), true);
});

test('chacun change le logo de sa boutique, Awouvi celui de toutes', async () => {
  const { appeler, gestion, a, b, va, vb, env } = await marche();
  const envoi = (octets = JPEG) => { const f = new FormData(); f.append('p240', new File([octets], 'x.jpg')); return f; };
  const deVa = (await va('PUT', '/api/logo', envoi())).d.logo;
  assert.equal((await va('GET', '/api/moi')).d.boutique.logo, deVa);
  assert.equal((await vb('GET', '/api/moi')).d.boutique.logo, '');
  assert.equal((await appeler('GET', `/photos/${deVa}-240`)).statut, 200);

  const deGestion = (await gestion('PUT', `/api/gestion/boutiques/${a.id}/logo`, envoi())).d.logo;
  assert.equal((await va('GET', '/api/moi')).d.boutique.logo, deGestion);
  assert.equal(env.PHOTOS.m.has(`${deVa}-240`), false, 'l’ancien logo est effacé');

  // Le ménage des photos oubliées laisse le logo.
  env.DB.sqlite.exec('UPDATE photos SET creee = 0');
  const p = (await envoyerPhoto(va)).d.id;
  assert.equal(env.PHOTOS.m.has(`${deGestion}-240`), true);
  await gestion('PUT', '/api/gestion/reglages', { ouvert: true, validation: false });
  await va('POST', '/api/articles', veste([p]));
  assert.equal((await appeler('GET', '/api/catalogue')).d.boutiques[0].logo, `${O}/photos/${deGestion}-240`);

  assert.equal((await vb('PUT', `/api/gestion/boutiques/${a.id}/logo`, envoi())).statut, 403);
  assert.equal((await gestion('PUT', '/api/logo', envoi())).statut, 403);
  assert.equal((await gestion('PUT', '/api/gestion/boutiques/inconnue/logo', envoi())).statut, 404);
  assert.equal((await gestion('PUT', `/api/gestion/boutiques/${b.id}/logo`, envoi(new TextEncoder().encode('<svg onload=x>')))).statut, 400);
  assert.equal((await gestion('GET', '/api/gestion')).d.boutiques.find((x) => x.id === b.id).logo, '');
  assert.equal((await va('DELETE', '/api/logo')).d.logo, '');
  assert.equal(env.PHOTOS.m.has(`${deGestion}-240`), false);
});

test('supprimer un article efface ses photos', async () => {
  const { va, env } = await marche();
  const p = (await envoyerPhoto(va)).d.id;
  const { id } = (await va('POST', '/api/articles', veste([p]))).d;
  await va('DELETE', `/api/articles/${id}`);
  assert.equal(env.PHOTOS.m.size, 0);
});

test('un article sans photo est accepté, et en ajouter une le fait relire', async () => {
  const { appeler, gestion, va } = await marche();
  await gestion('PUT', '/api/gestion/reglages', { ouvert: true });
  const { statut, d } = await va('POST', '/api/articles', veste([]));
  assert.equal(statut, 201);
  await gestion('PATCH', `/api/gestion/articles/${d.id}`, { statut: 'en-ligne', modifie: d.modifie });
  assert.deepEqual((await appeler('GET', '/api/catalogue')).d.articles[0].photos, []);
  assert.equal((await va('PUT', `/api/articles/${d.id}`, veste([], { prix: 7000 }))).d.statut, 'en-ligne');
  assert.equal((await va('PUT', `/api/articles/${d.id}`, veste([(await envoyerPhoto(va)).d.id]))).d.statut, 'attente');
});

test('les saisies incomplètes ou étranges sont refusées', () => {
  for (const plus of [{ nom: ' ' }, { prix: 0 }, { prix: 99.5 }, { prix: '9000' }, { stock: -1 }, { tailles: [] }, { tailles: ['91512041'] }, { univers: 'autre' }, { photos: ['a', 'b', 'c', 'd', 'e'] }, { etat: 'Usé' }]) {
    assert.throws(() => lireArticle(veste(['p'], plus)), JSON.stringify(plus));
  }
});

test('un numéro de téléphone est refusé, pas des pointures ni des prix', () => {
  for (const t of ['Appelez 90 12 34 56', '+22890123456', '228 70.12.34.56', 'wa 99-12-34-56']) assert.throws(() => texte(t, 'la description', 300), t);
  for (const t of ['Pointures 40 42 44 46', 'Lot à 15 000 au lieu de 20 000', 'Collection 2026']) assert.equal(texte(t, 'la description', 300), t);
});
