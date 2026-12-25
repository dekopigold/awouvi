// Règles de la plateforme, sans affichage : testées par tests/commande.test.js.
// Une ligne de panier : { article: id, boutique: id, taille, quantite }.

// Le catalogue de l'espace vendeur remplace les exemples en entier : jamais de mélange,
// un client ne doit pas pouvoir commander un article fictif à côté d'un vrai.
export const choisirCatalogue = (distant, exemple) =>
  (distant?.ouvert && distant.articles?.length
    ? { articles: distant.articles, boutiques: distant.boutiques, demo: false }
    : exemple);

export const formatPrix = (n) =>
  `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f')}\u00a0F\u00a0CFA`;

const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Boutiques qui ont le vêtement, la moins chère d'abord, les stocks épuisés à la fin.
export const offresTriees = (article) =>
  [...article.offres].sort((a, b) => (b.stock > 0) - (a.stock > 0) || a.prix - b.prix);

export const offresDisponibles = (article) => offresTriees(article).filter((o) => o.stock > 0);

// Prix le plus bas parmi les boutiques qui l'ont encore ; à défaut, dernier prix connu.
export const prixMinimum = (article) => offresTriees(article)[0].prix;

export const taillesDe = (article) => {
  const dispo = offresDisponibles(article);
  return [...new Set((dispo.length ? dispo : article.offres).flatMap((o) => o.tailles))].sort(comparerTailles);
};

const ORDRE = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const rang = (t) => (ORDRE.includes(t) ? ORDRE.indexOf(t) : ORDRE.length);
export const comparerTailles = (a, b) => rang(a) - rang(b) || a.localeCompare(b, 'fr', { numeric: true });

export function filtrer(articles, { univers = '', taille = '', texte = '', tri = '', boutique = '' } = {}) {
  const mots = sansAccents(texte).split(/\s+/).filter(Boolean);
  const liste = articles.filter((a) => {
    if (univers && a.univers !== univers) return false;
    if (boutique && !a.offres.some((o) => o.boutique === boutique)) return false;
    if (taille && !taillesDe(a).includes(taille)) return false;
    const contenu = sansAccents(`${a.nom} ${a.texte} ${a.univers}`);
    return mots.every((m) => contenu.includes(m));
  });
  if (tri === 'prix-croissant') liste.sort((a, b) => prixMinimum(a) - prixMinimum(b));
  if (tri === 'prix-decroissant') liste.sort((a, b) => prixMinimum(b) - prixMinimum(a));
  return liste;
}

export const offreDe = (article, boutique) => article?.offres.find((o) => o.boutique === boutique);

const memeLigne = (l, article, boutique, taille) =>
  l.article === article && l.boutique === boutique && l.taille === taille;

// Le stock vaut pour l'offre entière d'une boutique, toutes tailles confondues.
export function resteEnStock(panier, article, boutique) {
  const offre = offreDe(article, boutique);
  if (!offre) return 0;
  const pris = panier
    .filter((l) => l.article === article.id && l.boutique === boutique)
    .reduce((s, l) => s + l.quantite, 0);
  return Math.max(0, offre.stock - pris);
}

export function ajouter(panier, article, boutique, taille) {
  if (!offreDe(article, boutique)?.tailles.includes(taille) || !resteEnStock(panier, article, boutique)) return panier;
  return panier.some((l) => memeLigne(l, article.id, boutique, taille))
    ? panier.map((l) => (memeLigne(l, article.id, boutique, taille) ? { ...l, quantite: l.quantite + 1 } : l))
    : [...panier, { article: article.id, boutique, taille, quantite: 1 }];
}

export const enlever = (panier, article, boutique, taille) =>
  panier
    .map((l) => (memeLigne(l, article, boutique, taille) ? { ...l, quantite: l.quantite - 1 } : l))
    .filter((l) => l.quantite > 0);

// Remet d'aplomb un panier enregistré : articles ou boutiques retirés, stock réduit.
export function nettoyer(panier, articles) {
  if (!Array.isArray(panier)) return [];
  let propre = [];
  for (const ligne of panier) {
    const article = articles.find((a) => a.id === ligne?.article);
    const offre = offreDe(article, ligne?.boutique);
    if (!offre) continue;
    const voulu = Math.min(Math.trunc(Number(ligne.quantite)) || 0, offre.stock);
    for (let i = 0; i < voulu; i++) propre = ajouter(propre, article, offre.boutique, ligne.taille);
  }
  return propre;
}

export const nombreArticles = (panier) => panier.reduce((s, l) => s + l.quantite, 0);

export const totalGroupes = (groupes) => groupes.reduce((s, g) => s + g.total, 0);

// Range les lignes par boutique : Awouvi transmet à chacune sa partie.
export function grouperParBoutique(panier, articles, boutiques) {
  return boutiques
    .map((boutique) => {
      const lignes = panier
        .filter((l) => l.boutique === boutique.id)
        .map((l) => {
          const article = articles.find((a) => a.id === l.article);
          return { ...l, article, prix: offreDe(article, l.boutique).prix };
        });
      return { boutique, lignes, total: lignes.reduce((s, l) => s + l.prix * l.quantite, 0) };
    })
    .filter((g) => g.lignes.length);
}

// Un seul message, adressé à Awouvi.
export function messageCommande(groupes, { nom = '', quartier = '', note = '', nouveautes = false } = {}, nomSite = 'Awouvi') {
  const infos = [
    nom.trim() && `Nom : ${nom.trim()}`,
    quartier.trim() && `Quartier : ${quartier.trim()}`,
    note.trim() && `Note : ${note.trim()}`,
  ].filter(Boolean);
  return [
    `Bonjour ${nomSite}, je voudrais commander :`,
    ...groupes.flatMap((g) => [
      '',
      `*${g.boutique.nom}*`,
      ...g.lignes.map((l) => `• ${l.quantite} × ${l.article.nom}, taille ${l.taille} : ${formatPrix(l.prix * l.quantite)}`),
    ]),
    '',
    `Total des articles : ${formatPrix(totalGroupes(groupes))}`,
    ...(infos.length ? ['', ...infos] : []),
    ...(nouveautes ? ['', 'Nouveautés : oui, je veux les recevoir chaque semaine sur WhatsApp.'] : []),
    '',
    'Est-ce disponible ? Comment se passent la livraison et le paiement ?',
  ].join('\n');
}

export const lienWhatsApp = (numero, texte) =>
  `https://wa.me/${String(numero).replace(/\D/g, '')}?text=${encodeURIComponent(texte)}`;
