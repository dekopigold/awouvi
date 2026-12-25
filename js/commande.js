// Règles de la boutique, sans affichage : testées par tests/commande.test.js.
// Une ligne de panier : { article: id, taille, quantite }.

export const formatPrix = (n) =>
  `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f')}\u00a0F\u00a0CFA`;

const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filtrer(articles, { univers = '', taille = '', texte = '', tri = '', vendeur = '' } = {}) {
  const mots = sansAccents(texte).split(/\s+/).filter(Boolean);
  const liste = articles.filter((a) => {
    if (univers && a.univers !== univers) return false;
    if (vendeur && a.vendeur !== vendeur) return false;
    if (taille && !a.tailles.includes(taille)) return false;
    const contenu = sansAccents(`${a.nom} ${a.texte} ${a.univers}`);
    return mots.every((m) => contenu.includes(m));
  });
  if (tri === 'prix-croissant') liste.sort((a, b) => a.prix - b.prix);
  if (tri === 'prix-decroissant') liste.sort((a, b) => b.prix - a.prix);
  return liste;
}

const quantiteArticle = (panier, id) =>
  panier.filter((l) => l.article === id).reduce((s, l) => s + l.quantite, 0);

// Le stock vaut pour l'article entier, toutes tailles confondues.
export const resteEnStock = (panier, article) =>
  Math.max(0, article.stock - quantiteArticle(panier, article.id));

export function ajouter(panier, article, taille) {
  if (!article.tailles.includes(taille) || resteEnStock(panier, article) < 1) return panier;
  const existe = panier.some((l) => l.article === article.id && l.taille === taille);
  return existe
    ? panier.map((l) => (l.article === article.id && l.taille === taille ? { ...l, quantite: l.quantite + 1 } : l))
    : [...panier, { article: article.id, taille, quantite: 1 }];
}

export const enlever = (panier, id, taille) =>
  panier
    .map((l) => (l.article === id && l.taille === taille ? { ...l, quantite: l.quantite - 1 } : l))
    .filter((l) => l.quantite > 0);

// Remet d'aplomb un panier enregistré : articles retirés, tailles disparues, stock réduit.
export function nettoyer(panier, articles) {
  if (!Array.isArray(panier)) return [];
  let propre = [];
  for (const ligne of panier) {
    const article = articles.find((a) => a.id === ligne?.article);
    if (!article) continue;
    const voulu = Math.min(Math.trunc(Number(ligne.quantite)) || 0, article.stock);
    for (let i = 0; i < voulu; i++) propre = ajouter(propre, article, ligne.taille);
  }
  return propre;
}

export const nombreArticles = (panier) => panier.reduce((s, l) => s + l.quantite, 0);

// Chaque vendeur reçoit sa propre commande.
export function grouperParVendeur(panier, articles, vendeurs) {
  return vendeurs
    .map((vendeur) => {
      const lignes = panier
        .map((l) => ({ ...l, article: articles.find((a) => a.id === l.article) }))
        .filter((l) => l.article?.vendeur === vendeur.id);
      return { vendeur, lignes, total: lignes.reduce((s, l) => s + l.article.prix * l.quantite, 0) };
    })
    .filter((g) => g.lignes.length);
}

export function messageCommande({ lignes, total }, { nom = '', quartier = '', note = '' } = {}, nomSite = 'Awouvi') {
  const infos = [
    nom.trim() && `Nom : ${nom.trim()}`,
    quartier.trim() && `Quartier : ${quartier.trim()}`,
    note.trim() && `Note : ${note.trim()}`,
  ].filter(Boolean);
  return [
    `Bonjour, je commande sur ${nomSite} :`,
    '',
    ...lignes.map((l) => `• ${l.quantite} × ${l.article.nom}, taille ${l.taille} : ${formatPrix(l.article.prix * l.quantite)}`),
    '',
    `Total des articles : ${formatPrix(total)}`,
    ...(infos.length ? ['', ...infos] : []),
    '',
    'Est-ce disponible ? Comment se passent la livraison et le paiement ?',
  ].join('\n');
}

export const lienWhatsApp = (numero, texte) =>
  `https://wa.me/${String(numero).replace(/\D/g, '')}?text=${encodeURIComponent(texte)}`;
