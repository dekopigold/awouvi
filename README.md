# Awouvi

Appli web installable (PWA) qui fait le pont entre l'acheteur et les boutiques de vêtements de Lomé : vintage, stock et lin. Le client choisit un vêtement, voit les boutiques qui l'ont avec leur prix et leurs tailles, puis commande. La commande arrive sur le WhatsApp **d'Awouvi**, avec le nom de la boutique choisie ; Awouvi la transmet à la boutique. Aucun paiement en ligne, aucun compte à créer pour le client.

Les vendeurs ajoutent eux-mêmes leurs photos, prix, tailles et stock dans l'**espace vendeur** (dossier `vendeur/`, voir [son mode d'emploi](vendeur/README.md)). Tant qu'il n'est pas ouvert, le site montre un catalogue **fictif**. Dès qu'il est ouvert et contient un article en ligne, les vrais articles remplacent tous les exemples.

## Modifier le contenu d'exemple

| Pour… | Modifier |
| --- | --- |
| Ajouter ou retirer un vêtement | `ARTICLES` dans `js/data.js` |
| Ajouter une boutique à un vêtement, changer son prix, ses tailles ou son stock | `offres` du vêtement dans `js/data.js` |
| Marquer un article vendu dans une boutique | `stock: 0` dans son offre |
| Ajouter une boutique (nom, quartier, présentation) | `BOUTIQUES` dans `js/data.js` |
| Mettre le numéro WhatsApp d'Awouvi, qui reçoit toutes les commandes | `SITE.whatsapp` dans `js/data.js` |
| Changer les couleurs | variables en haut de `css/style.css` |
| Ajouter une photo | deux fichiers dans `img/produits/` : `nom-480.webp` (480 × 600) et `nom-960.webp` (960 × 1200) |

**Ne jamais écrire le numéro d'une boutique dans le dépôt** : il est public. Garder ces numéros dans le téléphone d'Awouvi.

Pour remplacer une photo, donner un nouveau nom au fichier : les téléphones gardent les photos déjà chargées.

Après une modification, `npm test` vérifie le catalogue (identifiants, prix, boutiques, photos présentes) et le calcul des commandes.

## Avant l'ouverture

- [x] Numéro WhatsApp d'Awouvi
- [ ] Vraies boutiques, avec leur accord, créées dans l'espace vendeur
- [ ] Vrais articles ajoutés par les vendeurs, puis « Montrer les vrais articles » dans les réglages
- [ ] Mentions légales, conditions de vente et confidentialité relues et complétées
- [ ] Vider `ARTICLES` et `BOUTIQUES` et mettre `SITE.demo` à `false` dans `js/data.js` : sinon un client dont la première visite se fait pendant une panne de l'espace vendeur verrait les exemples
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
- `sw.js` : hors connexion. Le catalogue vient du réseau d'abord, donc les prix sont à jour ; la copie sert si le réseau manque ou si le site répond par une erreur. Aucun numéro de version à changer.
- `404.html` : adresse introuvable. Lors d'une panne de l'hébergement, seuls les téléphones qui ont déjà ouvert l'appli voient encore le site ou cette page.

## Sources

Polices Epilogue et Figtree, licence SIL OFL. Photos de démonstration sous licence Unsplash, à remplacer par celles des boutiques :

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
