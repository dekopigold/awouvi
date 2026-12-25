# Awouvi

Appli web installable (PWA) qui réunit des vendeurs de vêtements de Lomé, dont beaucoup sont connus par TikTok : vintage, stock et lin. Le client choisit ses articles, puis envoie sa commande sur le WhatsApp de chaque vendeur. Aucun paiement en ligne, aucun compte à créer.

Le catalogue actuel est **fictif** : articles, prix et vendeurs sont des exemples.

## Modifier le contenu

| Pour… | Modifier |
| --- | --- |
| Ajouter ou retirer un article, changer un prix ou un stock | `ARTICLES` dans `js/data.js` |
| Marquer un article vendu | `stock: 0` dans `js/data.js` |
| Ajouter un vendeur (WhatsApp, TikTok, quartier) | `VENDEURS` dans `js/data.js` |
| Mettre le numéro WhatsApp d'Awouvi | `SITE.whatsapp` dans `js/data.js` |
| Changer les couleurs | variables en haut de `css/style.css` |
| Ajouter une photo | deux fichiers dans `img/produits/` : `nom-480.webp` (480 × 600) et `nom-960.webp` (960 × 1200) |

Pour remplacer une photo, donner un nouveau nom au fichier : les téléphones gardent les photos déjà chargées.

Après une modification, `npm test` vérifie le catalogue (identifiants, prix, vendeurs, photos présentes) et le calcul des commandes.

## Avant l'ouverture

- [ ] Numéro WhatsApp d'Awouvi
- [ ] Vrais vendeurs, avec leur accord : nom, WhatsApp, compte TikTok, quartier
- [ ] Vrais articles : photos, prix, tailles, stock
- [ ] Mentions légales, conditions de vente et confidentialité relues et complétées
- [ ] Mettre `SITE.demo` à `false` dans `js/data.js`
- [ ] Retirer la ligne `<meta name="robots" content="noindex">` de `index.html`

## Mise en ligne

Site : https://awouvi.pierredegboevi.com. GitHub Pages publie la branche `main` à chaque fusion.

- `CNAME` contient l'adresse du site. Ne pas supprimer ce fichier.
- Dans Cloudflare, l'enregistrement est un `CNAME` nommé `awouvi`, vers `dekopigold.github.io`, en « DNS only » (nuage gris) pour que GitHub gère le certificat HTTPS.
- Pour changer d'adresse : `CNAME`, l'enregistrement Cloudflare, et `og:url` et `og:image` dans `index.html`.

## Technique

HTML, CSS et JavaScript sans dépendance ni compilation. Essai local : `npm start`, puis http://localhost:8080.

- `js/commande.js` : règles du panier, du stock et du message WhatsApp (testées)
- `js/main.js` : écrans et navigation par `#`
- `sw.js` : hors connexion. Le catalogue vient du réseau d'abord, donc les prix sont à jour ; la copie sert si le réseau manque. Aucun numéro de version à changer.

## Sources

Polices Epilogue et Figtree, licence SIL OFL. Photos de démonstration sous licence Unsplash, à remplacer par celles des vendeurs :

| Fichier | Page Unsplash (`unsplash.com/photos/…`) | Auteur |
| --- | --- | --- |
| `accueil`, `partage` | gPrJi5R4RAk | @prince_perry |
| `chemise-lin-blanche`, `-bleue`, `-grise`, `-marine` | S4f4apZd-hA, SI7Hmk8MXQU, maHb1ki_X3o, 8UsQoiJLNNQ | @tonnnyj |
| `chemise-lin-rayee` | v3v44H2SPQ8 | @arlindphotography |
| `veste-jean-col-velours` | QRN47la37gw | @smokthebikini |
| `veste-jean-delavee` | MR2GiPB2e-s | @helloimnik |
| `chemise-bleu-de-travail` | O2asTKOuom8 | @valentinlacoste |
| `chemise-rose` | bl0vEWscxkc | @julie_stn |
| `chemise-a-motifs` | 25TMOtPeR1M | @roger3010 |
| `tshirts-unis` | tWOz2_EK5EQ | @mohammadsalman |
| `tshirts-lot-3`, `tshirts-lot-4`, `polos-lot-3` | 4Ralh5oP2Ks, 3heVBZoJXGU, QKGZnrgnW0M | @blueeyeaa |
