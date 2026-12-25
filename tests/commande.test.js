import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as c from '../js/commande.js';
import { ARTICLES, VENDEURS, UNIVERS } from '../js/data.js';

const veste = { id: 'veste', nom: 'Veste délavée', texte: '', univers: 'vintage', vendeur: 'a', prix: 15000, tailles: ['M'], stock: 1 };
const polo = { id: 'polo', nom: 'Polo', texte: 'Coton bleu', univers: 'stock', vendeur: 'b', prix: 4000, tailles: ['M', 'L'], stock: 3 };
const articles = [veste, polo];
const vendeurs = [{ id: 'a', nom: 'A' }, { id: 'b', nom: 'B' }];

test('le prix est écrit en F CFA avec séparateur de milliers', () => {
  assert.equal(c.formatPrix(500), '500\u00a0F\u00a0CFA');
  assert.equal(c.formatPrix(1250000), '1\u202f250\u202f000\u00a0F\u00a0CFA');
});

test('une pièce unique ne peut être ajoutée qu’une fois', () => {
  const p = c.ajouter(c.ajouter([], veste, 'M'), veste, 'M');
  assert.equal(c.nombreArticles(p), 1);
});

test('le stock est partagé entre les tailles', () => {
  let p = [];
  for (const t of ['M', 'M', 'L', 'L']) p = c.ajouter(p, polo, t);
  assert.deepEqual(p.map((l) => l.quantite), [2, 1]);
});

test('une taille inconnue est refusée', () => {
  assert.deepEqual(c.ajouter([], veste, 'XL'), []);
});

test('enlever la dernière pièce supprime la ligne', () => {
  assert.deepEqual(c.enlever(c.ajouter([], veste, 'M'), 'veste', 'M'), []);
});

test('un panier enregistré abîmé ou périmé est réparé', () => {
  assert.deepEqual(c.nettoyer(null, articles), []);
  assert.deepEqual(
    c.nettoyer([{ article: 'disparu', taille: 'M', quantite: 1 }, null, { article: 'polo', taille: 'M', quantite: 9 }, { article: 'veste', taille: 'M', quantite: 'x' }], articles),
    [{ article: 'polo', taille: 'M', quantite: 3 }],
  );
});

test('chaque vendeur a sa commande et son total', () => {
  const p = c.ajouter(c.ajouter(c.ajouter([], veste, 'M'), polo, 'L'), polo, 'L');
  const g = c.grouperParVendeur(p, articles, vendeurs);
  assert.deepEqual(g.map((x) => [x.vendeur.id, x.total]), [['a', 15000], ['b', 8000]]);
});

test('le message reprend article, taille, quantité, total et infos du client', () => {
  const [g] = c.grouperParVendeur(c.ajouter([], polo, 'L'), articles, vendeurs);
  const m = c.messageCommande(g, { nom: ' Ama ', quartier: 'Bè' });
  assert.match(m, /1 × Polo, taille L : 4\u202f000/);
  assert.match(m, /Nom : Ama\nQuartier : Bè/);
  assert.doesNotMatch(m, /Note :/);
});

test('le lien WhatsApp nettoie le numéro et encode le texte', () => {
  assert.equal(c.lienWhatsApp('+228 90 00 00 00', 'a & b'), 'https://wa.me/22890000000?text=a%20%26%20b');
  assert.equal(c.lienWhatsApp('', 'a'), 'https://wa.me/?text=a');
});

test('la recherche ignore accents et casse, et se combine aux filtres', () => {
  assert.deepEqual(c.filtrer(articles, { texte: 'DELAVEE' }), [veste]);
  assert.deepEqual(c.filtrer(articles, { taille: 'L' }), [polo]);
  assert.deepEqual(c.filtrer(articles, { univers: 'vintage', texte: 'polo' }), []);
  assert.deepEqual(c.filtrer(articles, { tri: 'prix-croissant' }), [polo, veste]);
});

test('js/data.js est cohérent : identifiants, prix, tailles, photos', () => {
  const ids = [...ARTICLES, ...VENDEURS].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, 'identifiant en double');
  for (const id of ids) assert.match(id, /^[a-z0-9-]+$/);
  for (const a of ARTICLES) {
    assert.ok(VENDEURS.some((v) => v.id === a.vendeur), `${a.id} : vendeur inconnu`);
    assert.ok(UNIVERS.some((u) => u.id === a.univers), `${a.id} : univers inconnu`);
    assert.ok(Number.isInteger(a.prix) && a.prix > 0, `${a.id} : prix`);
    assert.ok(Number.isInteger(a.stock) && a.stock >= 0, `${a.id} : stock`);
    assert.ok(a.tailles.length && a.photos.length, `${a.id} : taille ou photo manquante`);
    for (const p of a.photos) for (const l of [480, 960]) assert.ok(existsSync(new URL(`../img/produits/${p}-${l}.webp`, import.meta.url)), `photo absente : ${p}-${l}.webp`);
  }
});
