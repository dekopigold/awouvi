import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as c from '../js/commande.js';
import { ARTICLES, BOUTIQUES, UNIVERS } from '../js/data.js';

const veste = { id: 'veste', nom: 'Veste délavée', texte: '', univers: 'vintage', offres: [{ boutique: 'a', prix: 15000, tailles: ['M'], stock: 1 }] };
const polo = { id: 'polo', nom: 'Polo', texte: 'Coton bleu', univers: 'stock', offres: [
  { boutique: 'c', prix: 2000, tailles: ['XXL'], stock: 0 },
  { boutique: 'a', prix: 4500, tailles: ['L', 'XL'], stock: 5 },
  { boutique: 'b', prix: 4000, tailles: ['M', 'L'], stock: 3 },
] };
const articles = [veste, polo];
const boutiques = [{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }, { id: 'c', nom: 'C' }];

test('le prix est écrit en F CFA avec séparateur de milliers', () => {
  assert.equal(c.formatPrix(500), '500\u00a0F\u00a0CFA');
  assert.equal(c.formatPrix(1250000), '1\u202f250\u202f000\u00a0F\u00a0CFA');
});

test('les boutiques sont triées par prix, les épuisées à la fin', () => {
  assert.deepEqual(c.offresTriees(polo).map((o) => o.boutique), ['b', 'a', 'c']);
  assert.deepEqual(c.offresDisponibles(polo).map((o) => o.boutique), ['b', 'a']);
});

test('le prix et les tailles affichés ignorent les boutiques épuisées', () => {
  assert.equal(c.prixMinimum(polo), 4000);
  assert.deepEqual(c.taillesDe(polo), ['M', 'L', 'XL']);
});

test('un article épuisé partout garde un prix et des tailles', () => {
  const vendu = { ...veste, offres: [{ ...veste.offres[0], stock: 0 }] };
  assert.equal(c.prixMinimum(vendu), 15000);
  assert.deepEqual(c.taillesDe(vendu), ['M']);
});

test('une pièce unique ne peut être ajoutée qu’une fois', () => {
  const p = c.ajouter(c.ajouter([], veste, 'a', 'M'), veste, 'a', 'M');
  assert.equal(c.nombreArticles(p), 1);
});

test('le stock est partagé entre les tailles, mais pas entre les boutiques', () => {
  let p = [];
  for (const t of ['M', 'M', 'L', 'L']) p = c.ajouter(p, polo, 'b', t);
  assert.deepEqual(p.map((l) => l.quantite), [2, 1]);
  assert.equal(c.resteEnStock(p, polo, 'b'), 0);
  assert.equal(c.resteEnStock(p, polo, 'a'), 5);
});

test('une taille ou une boutique qui n’a pas l’article est refusée', () => {
  assert.deepEqual(c.ajouter([], polo, 'b', 'XL'), []);
  assert.deepEqual(c.ajouter([], veste, 'b', 'M'), []);
  assert.deepEqual(c.ajouter([], polo, 'c', 'XXL'), []);
});

test('enlever ne touche que la ligne de la bonne boutique', () => {
  const p = c.ajouter(c.ajouter([], polo, 'a', 'L'), polo, 'b', 'L');
  assert.deepEqual(c.enlever(p, 'polo', 'a', 'L').map((l) => l.boutique), ['b']);
});

test('un panier enregistré abîmé, ancien ou périmé est réparé', () => {
  assert.deepEqual(c.nettoyer(null, articles), []);
  assert.deepEqual(
    c.nettoyer([
      { article: 'disparu', boutique: 'a', taille: 'M', quantite: 1 },
      null,
      { article: 'polo', taille: 'M', quantite: 1 },
      { article: 'polo', boutique: 'b', taille: 'M', quantite: 9 },
      { article: 'veste', boutique: 'a', taille: 'M', quantite: 'x' },
    ], articles),
    [{ article: 'polo', boutique: 'b', taille: 'M', quantite: 3 }],
  );
});

test('les lignes sont rangées par boutique, avec le prix de la boutique', () => {
  let p = c.ajouter(c.ajouter([], veste, 'a', 'M'), polo, 'a', 'L');
  p = c.ajouter(c.ajouter(p, polo, 'b', 'L'), polo, 'b', 'L');
  const g = c.grouperParBoutique(p, articles, boutiques);
  assert.deepEqual(g.map((x) => [x.boutique.id, x.total]), [['a', 19500], ['b', 8000]]);
  assert.equal(c.totalGroupes(g), 27500);
});

test('un seul message pour Awouvi, qui nomme chaque boutique', () => {
  const p = c.ajouter(c.ajouter([], veste, 'a', 'M'), polo, 'b', 'L');
  const m = c.messageCommande(c.grouperParBoutique(p, articles, boutiques), { nom: ' Ama ', quartier: 'Bè' });
  assert.match(m, /^Bonjour Awouvi/);
  assert.match(m, /\*A\*\n• 1 × Veste délavée, taille M : 15\u202f000/);
  assert.match(m, /\*B\*\n• 1 × Polo, taille L : 4\u202f000/);
  assert.match(m, /Total des articles : 19\u202f000/);
  assert.match(m, /Nom : Ama\nQuartier : Bè/);
  assert.doesNotMatch(m, /Note :/);
});

test('les nouveautés ne sont demandées que si la case est cochée', () => {
  const g = c.grouperParBoutique(c.ajouter([], articles[0], articles[0].offres[0].boutique, articles[0].offres[0].tailles[0]), articles, boutiques);
  assert.doesNotMatch(c.messageCommande(g), /Nouveautés/);
  assert.match(c.messageCommande(g, { nouveautes: true }), /Nouveautés : oui/);
});

test('le lien WhatsApp nettoie le numéro et encode le texte', () => {
  assert.equal(c.lienWhatsApp('+228 90 00 00 00', 'a & b'), 'https://wa.me/22890000000?text=a%20%26%20b');
  assert.equal(c.lienWhatsApp('', 'a'), 'https://wa.me/?text=a');
});

test('la recherche ignore accents et casse, et se combine aux filtres', () => {
  assert.deepEqual(c.filtrer(articles, { texte: 'DELAVEE' }), [veste]);
  assert.deepEqual(c.filtrer(articles, { taille: 'XL' }), [polo]);
  assert.deepEqual(c.filtrer(articles, { taille: 'XXL' }), []);
  assert.deepEqual(c.filtrer(articles, { boutique: 'b' }), [polo]);
  assert.deepEqual(c.filtrer(articles, { univers: 'vintage', texte: 'polo' }), []);
  assert.deepEqual(c.filtrer(articles, { tri: 'prix-croissant' }), [polo, veste]);
});

test('les vrais articles remplacent les exemples, sans mélange', () => {
  const exemple = { articles, boutiques, demo: true };
  const vrai = { ouvert: true, articles: [veste], boutiques: [boutiques[0]] };
  assert.deepEqual(c.choisirCatalogue(vrai, exemple), { articles: [veste], boutiques: [boutiques[0]], demo: false });
  for (const rien of [null, { ouvert: false, articles: [], boutiques: [] }, { ouvert: true, articles: [], boutiques: [] }]) {
    assert.equal(c.choisirCatalogue(rien, exemple), exemple);
  }
});

test('js/data.js est cohérent : identifiants, offres, prix, photos', () => {
  for (const liste of [ARTICLES, BOUTIQUES]) {
    const ids = liste.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length, 'identifiant en double');
    for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
  }
  for (const a of ARTICLES) {
    assert.ok(UNIVERS.some((u) => u.id === a.univers), `${a.id} : univers inconnu`);
    assert.ok(a.offres.length && a.photos.length, `${a.id} : boutique ou photo manquante`);
    assert.equal(new Set(a.offres.map((o) => o.boutique)).size, a.offres.length, `${a.id} : boutique en double`);
    for (const o of a.offres) {
      assert.ok(BOUTIQUES.some((b) => b.id === o.boutique), `${a.id} : boutique inconnue ${o.boutique}`);
      assert.ok(Number.isInteger(o.prix) && o.prix > 0, `${a.id} : prix`);
      assert.ok(Number.isInteger(o.stock) && o.stock >= 0, `${a.id} : stock`);
      assert.ok(o.tailles.length, `${a.id} : taille manquante`);
    }
    for (const p of a.photos) for (const l of [480, 960]) assert.ok(existsSync(new URL(`../img/produits/${p}-${l}.webp`, import.meta.url)), `photo absente : ${p}-${l}.webp`);
  }
});

test('aucun numéro de boutique dans le catalogue, qui est public', () => {
  for (const b of BOUTIQUES) assert.ok(!('whatsapp' in b) && !('telephone' in b), `${b.id} : retirez son numéro de js/data.js`);
  const texte = readFileSync(new URL('../js/data.js', import.meta.url), 'utf8').split('export const BOUTIQUES')[1];
  assert.doesNotMatch(texte, /(?:\+?228[\s.-]?)?\b\d{2}[\s.-]?\d{2}[\s.-]?\d{2}[\s.-]?\d{2}\b/, 'un numéro de téléphone semble présent');
});
