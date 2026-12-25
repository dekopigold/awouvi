// Règles de saisie, sans base ni réseau. Une saisie refusée lève une Refus,
// dont le texte est montré tel quel au vendeur.

export class Refus extends Error {
  constructor(message, statut = 400) { super(message); this.statut = statut; }
}

export const UNIVERS = ['vintage', 'stock', 'lin'];
export const ETATS = ['', 'Neuf', 'Très bon état', 'Bon état', 'État correct'];
export const PHOTOS_MAX = 4;

// Les commandes passent par Awouvi : pas de numéro dans ce qui est publié.
// Mobiles et fixes du Togo (2x, 7x, 9x), avec ou sans 228, même espacés.
const NUMERO = /(?<!\d)(?:(?:\+|00)?[\s.-]*228[\s.-]*)?[279]\d(?:[\s.\-/]*\d{2}){3}(?!\d)/;

export function texte(valeur, nom, max, obligatoire = false) {
  const t = typeof valeur === 'string' ? valeur.replace(/\s+/g, ' ').trim() : '';
  if (obligatoire && !t) throw new Refus(`Il manque ${nom}.`);
  if (t.length > max) throw new Refus(`C’est trop long : ${max} caractères au plus pour ${nom}.`);
  if (NUMERO.test(t)) throw new Refus(`Retirez le numéro de téléphone dans ${nom} : les commandes passent par Awouvi.`);
  return t;
}

export function entier(valeur, nom, min, max) {
  if (!Number.isInteger(valeur) || valeur < min || valeur > max) {
    throw new Refus(`Vérifiez ${nom} : un nombre entier entre ${min} et ${max}.`);
  }
  return valeur;
}

// Dans l'ordre du formulaire : la première erreur montrée est la plus haute.
// Les photos sont facultatives : sans elles, une image « Photo à venir » s'affiche.
export function lireArticle(d) {
  const photos = [...new Set(Array.isArray(d?.photos) ? d.photos.map(String) : [])];
  if (photos.length > PHOTOS_MAX) throw new Refus(`${PHOTOS_MAX} photos au plus par article.`);
  const nom = texte(d.nom, 'le nom de l’article', 60, true);
  if (!UNIVERS.includes(d.univers)) throw new Refus('Choisissez vintage, stock ou lin.');
  const prix = entier(d.prix, 'le prix', 100, 5000000);
  const tailles = [...new Set((Array.isArray(d.tailles) ? d.tailles : []).map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
  if (!tailles.length) throw new Refus('Choisissez au moins une taille.');
  if (tailles.length > 15 || tailles.some((t) => t.length > 6)) throw new Refus('Une taille s’écrit en 6 caractères au plus, comme XL ou 42.');
  const stock = entier(d.stock, 'le nombre de pièces', 0, 999);
  const etat = d.etat ?? '';
  if (!ETATS.includes(etat)) throw new Refus('Choisissez un état dans la liste.');
  return { photos, nom, univers: d.univers, prix, tailles, stock, etat, texte: texte(d.texte, 'la description', 300) };
}

// Prix, tailles et stock changent tous les jours : ils ne repassent pas en validation.
export const aRevoir = (avant, apres) =>
  ['nom', 'univers', 'texte', 'etat'].some((c) => avant[c] !== apres[c])
  || JSON.stringify(avant.photos) !== JSON.stringify(apres.photos);

export const identifiant = (nom) =>
  nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'boutique';

// Sans 0/O ni 1/I/L : le code se recopie sans erreur. 12 signes, environ 59 bits.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function hasard(longueur, alphabet = ALPHABET) {
  let s = '';
  while (s.length < longueur) {
    for (const o of crypto.getRandomValues(new Uint8Array(longueur * 2))) {
      if (o < 256 - (256 % alphabet.length) && s.length < longueur) s += alphabet[o % alphabet.length];
    }
  }
  return s;
}
export const nouveauCode = () => hasard(12).replace(/(.{4})(?=.)/g, '$1-');
export const normaliserCode = (c) => String(c ?? '').toUpperCase().replace(/[\s-]/g, '');

export function typeImage(octets) {
  const o = new Uint8Array(octets, 0, Math.min(12, octets.byteLength));
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'image/jpeg';
  if (String.fromCharCode(...o.slice(0, 4)) === 'RIFF' && String.fromCharCode(...o.slice(8, 12)) === 'WEBP') return 'image/webp';
  return '';
}
