// Réglages du site, et catalogue d'exemple.
// Les vraies boutiques et leurs articles viennent de l'espace vendeur (dossier vendeur/) :
// dès qu'il est ouvert et contient un article, il remplace tout l'exemple ci-dessous.
// ATTENTION : ce fichier est public. N'y écrivez jamais le numéro d'une boutique.
// Après une modification, les téléphones reçoivent la nouvelle version
// à la prochaine ouverture avec connexion.

export const SITE = {
  nom: 'Awouvi',
  // Numéro WhatsApp d'Awouvi : il reçoit TOUTES les commandes, qu'Awouvi transmet
  // ensuite à la boutique concernée.
  // Format international sans « + » ni espace, ex. '22890000000'.
  // Vide : WhatsApp s'ouvre et laisse choisir le contact.
  whatsapp: '22891512041',
  // Espace vendeur : c'est là que le site lit les vrais articles.
  vendeurs: 'https://vendeur.awouvi.pierredegboevi.com',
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
export const BOUTIQUES = [
  { id: 'exemple-a', nom: 'Boutique exemple A', quartier: '', texte: 'Vestes en jean et chemises vintage.' },
  { id: 'exemple-b', nom: 'Boutique exemple B', quartier: '', texte: 'T-shirts et polos neufs, à l’unité ou par lot.' },
  { id: 'exemple-c', nom: 'Boutique exemple C', quartier: '', texte: 'Chemises en lin à manches courtes et longues.' },
  { id: 'exemple-d', nom: 'Boutique exemple D', quartier: '', texte: 'Un peu de tout : lin, stock et vintage.' },
];

// Un article est un vêtement ; ses offres sont les boutiques qui l'ont.
// photos : noms dans img/produits/ sans « -480.webp » / « -960.webp ».
// offres : boutique, prix en F CFA, tailles, stock (1 = pièce unique, 0 = vendu),
//          etat facultatif, surtout pour le vintage.
export const ARTICLES = [
  { id: 'veste-jean-col-velours', nom: 'Veste en jean, col velours', univers: 'vintage', photos: ['veste-jean-col-velours'], texte: 'Jean brut épais, col en velours côtelé camel, quatre poches.', offres: [
    { boutique: 'exemple-a', prix: 15000, tailles: ['M'], stock: 1, etat: 'Très bon état' },
  ] },
  { id: 'chemise-lin-bleue', nom: 'Chemise en lin bleu ciel', univers: 'lin', photos: ['chemise-lin-bleue'], texte: 'Col mao, boutonnée sur toute la hauteur, manches courtes.', offres: [
    { boutique: 'exemple-c', prix: 12000, tailles: ['S', 'M', 'L', 'XL'], stock: 8, etat: '' },
    { boutique: 'exemple-d', prix: 11500, tailles: ['M', 'L'], stock: 3, etat: '' },
    { boutique: 'exemple-b', prix: 13000, tailles: ['L', 'XL'], stock: 5, etat: '' },
  ] },
  { id: 'tshirts-lot-4', nom: 'Lot de 4 t-shirts', univers: 'stock', photos: ['tshirts-lot-4'], texte: 'Bleu vif, blanc, camel et bleu gris. Coton, col rond.', offres: [
    { boutique: 'exemple-b', prix: 14000, tailles: ['M', 'L', 'XL'], stock: 10, etat: 'Neuf' },
    { boutique: 'exemple-d', prix: 15000, tailles: ['M', 'L'], stock: 4, etat: 'Neuf' },
  ] },
  { id: 'veste-jean-delavee', nom: 'Veste en jean délavée', univers: 'vintage', photos: ['veste-jean-delavee'], texte: 'Bleu clair très délavé, coupe large, boutons métal.', offres: [
    { boutique: 'exemple-a', prix: 13000, tailles: ['L'], stock: 1, etat: 'Bon état' },
    { boutique: 'exemple-d', prix: 12000, tailles: ['M'], stock: 1, etat: 'Bon état' },
  ] },
  { id: 'chemise-lin-blanche', nom: 'Chemise en lin blanc', univers: 'lin', photos: ['chemise-lin-blanche'], texte: 'Petite patte de boutonnage, manches courtes, coupe droite.', offres: [
    { boutique: 'exemple-c', prix: 12000, tailles: ['S', 'M', 'L'], stock: 6, etat: '' },
    { boutique: 'exemple-d', prix: 12500, tailles: ['M', 'L', 'XL'], stock: 4, etat: '' },
  ] },
  { id: 'chemise-rose', nom: 'Chemise rose à motifs', univers: 'vintage', photos: ['chemise-rose'], texte: 'Motif géométrique rose et blanc, manches courtes, se porte ouverte.', offres: [
    { boutique: 'exemple-a', prix: 6000, tailles: ['S'], stock: 1, etat: 'Très bon état' },
  ] },
  { id: 'polos-lot-3', nom: 'Lot de 3 polos', univers: 'stock', photos: ['polos-lot-3'], texte: 'Un bleu, un noir, un blanc. Manches courtes.', offres: [
    { boutique: 'exemple-b', prix: 15000, tailles: ['M', 'L', 'XL'], stock: 7, etat: 'Neuf' },
    { boutique: 'exemple-d', prix: 14500, tailles: ['L'], stock: 2, etat: 'Neuf' },
  ] },
  { id: 'chemise-lin-marine', nom: 'Chemise en lin marine', univers: 'lin', photos: ['chemise-lin-marine'], texte: 'Bleu marine profond, encolure fendue, manches courtes.', offres: [
    { boutique: 'exemple-c', prix: 12000, tailles: ['M', 'L', 'XL'], stock: 5, etat: '' },
    { boutique: 'exemple-d', prix: 12000, tailles: ['S', 'M'], stock: 2, etat: '' },
  ] },
  { id: 'chemise-bleu-de-travail', nom: 'Chemise bleu de travail', univers: 'vintage', photos: ['chemise-bleu-de-travail'], texte: 'Bleu franc, inscription imprimée dans le dos, manches longues.', offres: [
    { boutique: 'exemple-a', prix: 8000, tailles: ['L'], stock: 1, etat: 'Bon état' },
  ] },
  { id: 'tshirts-unis', nom: 'T-shirt uni', univers: 'stock', photos: ['tshirts-unis'], texte: 'Rouge, blanc, noir, marine, bordeaux ou jaune. Précisez la couleur sur WhatsApp.', offres: [
    { boutique: 'exemple-b', prix: 4000, tailles: ['S', 'M', 'L', 'XL'], stock: 30, etat: 'Neuf' },
    { boutique: 'exemple-d', prix: 4500, tailles: ['M', 'L'], stock: 12, etat: 'Neuf' },
    { boutique: 'exemple-a', prix: 5000, tailles: ['M'], stock: 3, etat: 'Neuf' },
  ] },
  { id: 'chemise-lin-grise', nom: 'Chemise en lin gris chiné', univers: 'lin', photos: ['chemise-lin-grise'], texte: 'Encolure fendue sans bouton, coupe ample.', offres: [
    { boutique: 'exemple-c', prix: 11000, tailles: ['S', 'M', 'L'], stock: 4, etat: '' },
  ] },
  { id: 'chemise-a-motifs', nom: 'Chemise à grands motifs', univers: 'vintage', photos: ['chemise-a-motifs'], texte: 'Portant de chemises colorées, chaque motif est différent. Choix sur WhatsApp.', offres: [
    { boutique: 'exemple-a', prix: 5000, tailles: ['M', 'L'], stock: 6, etat: 'Bon état' },
    { boutique: 'exemple-d', prix: 5500, tailles: ['L'], stock: 2, etat: 'Très bon état' },
  ] },
  { id: 'tshirts-lot-3', nom: 'Lot de 3 t-shirts', univers: 'stock', photos: ['tshirts-lot-3'], texte: 'Noir, taupe et bleu. Petit texte brodé sur la poitrine.', offres: [
    { boutique: 'exemple-b', prix: 11000, tailles: ['M', 'L'], stock: 9, etat: 'Neuf' },
  ] },
  { id: 'chemise-lin-rayee', nom: 'Chemise rayée manches longues', univers: 'lin', photos: ['chemise-lin-rayee'], texte: 'Rayures brique et écru, poche poitrine.', offres: [
    { boutique: 'exemple-c', prix: 13500, tailles: ['M', 'L'], stock: 3, etat: '' },
  ] },
];
