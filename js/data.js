// Tout ce qui change souvent est ici : réglages, vendeurs et articles.
// Après une modification, les téléphones reçoivent la nouvelle version
// à la prochaine ouverture avec connexion.

export const SITE = {
  nom: 'Awouvi',
  // Numéro WhatsApp d'Awouvi (vendeurs qui veulent s'inscrire, questions).
  // Format international sans « + » ni espace, ex. '22890000000'.
  // Vide : WhatsApp s'ouvre et laisse choisir le contact.
  whatsapp: '',
  // true tant que le catalogue est fictif : affiche un bandeau d'avertissement.
  demo: true,
  avertissement: '',
};

export const UNIVERS = [
  { id: 'vintage', nom: 'Vintage', phrase: 'Des pièces uniques, déjà portées, choisies une par une.', photo: 'veste-jean-col-velours' },
  { id: 'stock', nom: 'Stock', phrase: 'Des fins de série et des lots, en plusieurs tailles.', photo: 'tshirts-lot-4' },
  { id: 'lin', nom: 'Lin', phrase: 'Une matière légère, faite pour la chaleur de Lomé.', photo: 'chemise-lin-bleue' },
];

// id : lettres, chiffres et tirets seulement (il sert d'adresse de page).
// tiktok : adresse complète du compte, ex. 'https://www.tiktok.com/@compte'.
// S'il ne reste qu'un vendeur, les pages vendeurs disparaissent de l'appli.
export const VENDEURS = [
  { id: 'exemple-vintage', nom: 'Vendeur exemple Vintage', quartier: '', whatsapp: '', tiktok: '', texte: 'Vestes en jean, chemises à motifs et vêtements de travail.' },
  { id: 'exemple-stock', nom: 'Vendeur exemple Stock', quartier: '', whatsapp: '', tiktok: '', texte: 'T-shirts et polos neufs, à l’unité ou par lot.' },
  { id: 'exemple-lin', nom: 'Vendeur exemple Lin', quartier: '', whatsapp: '', tiktok: '', texte: 'Chemises en lin à manches courtes et longues.' },
];

// prix en F CFA. photos : noms dans img/produits/ sans « -480.webp » / « -960.webp ».
// stock : nombre de pièces disponibles (1 = pièce unique, 0 = vendu).
// etat : facultatif, surtout pour le vintage. tiktok : adresse de la vidéo, facultatif.
export const ARTICLES = [
  { id: 'veste-jean-col-velours', nom: 'Veste en jean, col velours', univers: 'vintage', vendeur: 'exemple-vintage', prix: 15000, tailles: ['M'], stock: 1, etat: 'Très bon état', photos: ['veste-jean-col-velours'], texte: 'Jean brut épais, col en velours côtelé camel, quatre poches.', tiktok: '' },
  { id: 'chemise-lin-bleue', nom: 'Chemise en lin bleu ciel', univers: 'lin', vendeur: 'exemple-lin', prix: 12000, tailles: ['S', 'M', 'L', 'XL'], stock: 8, etat: '', photos: ['chemise-lin-bleue'], texte: 'Col mao, boutonnée sur toute la hauteur, manches courtes.', tiktok: '' },
  { id: 'tshirts-lot-4', nom: 'Lot de 4 t-shirts', univers: 'stock', vendeur: 'exemple-stock', prix: 14000, tailles: ['M', 'L', 'XL'], stock: 10, etat: 'Neuf', photos: ['tshirts-lot-4'], texte: 'Bleu vif, blanc, camel et bleu gris. Coton, col rond.', tiktok: '' },
  { id: 'veste-jean-delavee', nom: 'Veste en jean délavée', univers: 'vintage', vendeur: 'exemple-vintage', prix: 13000, tailles: ['L'], stock: 1, etat: 'Bon état', photos: ['veste-jean-delavee'], texte: 'Bleu clair très délavé, coupe large, boutons métal.', tiktok: '' },
  { id: 'chemise-lin-blanche', nom: 'Chemise en lin blanc', univers: 'lin', vendeur: 'exemple-lin', prix: 12000, tailles: ['S', 'M', 'L'], stock: 6, etat: '', photos: ['chemise-lin-blanche'], texte: 'Petite patte de boutonnage, manches courtes, coupe droite.', tiktok: '' },
  { id: 'chemise-rose', nom: 'Chemise rose à motifs', univers: 'vintage', vendeur: 'exemple-vintage', prix: 6000, tailles: ['S'], stock: 1, etat: 'Très bon état', photos: ['chemise-rose'], texte: 'Motif géométrique rose et blanc, manches courtes, se porte ouverte.', tiktok: '' },
  { id: 'polos-lot-3', nom: 'Lot de 3 polos', univers: 'stock', vendeur: 'exemple-stock', prix: 15000, tailles: ['M', 'L', 'XL'], stock: 7, etat: 'Neuf', photos: ['polos-lot-3'], texte: 'Un bleu, un noir, un blanc. Manches courtes.', tiktok: '' },
  { id: 'chemise-lin-marine', nom: 'Chemise en lin marine', univers: 'lin', vendeur: 'exemple-lin', prix: 12000, tailles: ['M', 'L', 'XL'], stock: 5, etat: '', photos: ['chemise-lin-marine'], texte: 'Bleu marine profond, encolure fendue, manches courtes.', tiktok: '' },
  { id: 'chemise-bleu-de-travail', nom: 'Chemise bleu de travail', univers: 'vintage', vendeur: 'exemple-vintage', prix: 8000, tailles: ['L'], stock: 1, etat: 'Bon état', photos: ['chemise-bleu-de-travail'], texte: 'Bleu franc, inscription imprimée dans le dos, manches longues.', tiktok: '' },
  { id: 'tshirts-unis', nom: 'T-shirt uni', univers: 'stock', vendeur: 'exemple-stock', prix: 4000, tailles: ['S', 'M', 'L', 'XL'], stock: 30, etat: 'Neuf', photos: ['tshirts-unis'], texte: 'Rouge, blanc, noir, marine, bordeaux ou jaune. Précisez la couleur sur WhatsApp.', tiktok: '' },
  { id: 'chemise-lin-grise', nom: 'Chemise en lin gris chiné', univers: 'lin', vendeur: 'exemple-lin', prix: 11000, tailles: ['S', 'M', 'L'], stock: 4, etat: '', photos: ['chemise-lin-grise'], texte: 'Encolure fendue sans bouton, coupe ample.', tiktok: '' },
  { id: 'chemise-a-motifs', nom: 'Chemise à grands motifs', univers: 'vintage', vendeur: 'exemple-vintage', prix: 5000, tailles: ['M', 'L'], stock: 6, etat: 'Bon état', photos: ['chemise-a-motifs'], texte: 'Portant de chemises colorées, chaque motif est différent. Choix sur WhatsApp.', tiktok: '' },
  { id: 'tshirts-lot-3', nom: 'Lot de 3 t-shirts', univers: 'stock', vendeur: 'exemple-stock', prix: 11000, tailles: ['M', 'L'], stock: 9, etat: 'Neuf', photos: ['tshirts-lot-3'], texte: 'Noir, taupe et bleu. Petit texte brodé sur la poitrine.', tiktok: '' },
  { id: 'chemise-lin-rayee', nom: 'Chemise rayée manches longues', univers: 'lin', vendeur: 'exemple-lin', prix: 13500, tailles: ['M', 'L'], stock: 3, etat: '', photos: ['chemise-lin-rayee'], texte: 'Rayures brique et écru, poche poitrine.', tiktok: '' },
];
