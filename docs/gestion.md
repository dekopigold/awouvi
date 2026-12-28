# Gestion du site

Pour la personne qui tient Awouvi : contenu d'exemple, ouverture et mise en ligne. L'espace vendeur a [son propre mode d'emploi](../vendeur/README.md).

## Modifier le contenu d'exemple

Ce contenu s'affiche seulement quand l'espace vendeur est fermé, sans article en ligne, ou injoignable lors d'une première visite.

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

## Ouverture : ce qui reste à faire

- [x] Numéro WhatsApp d'Awouvi
- [ ] Vraies boutiques, avec leur accord, créées dans l'espace vendeur
- [x] Vrais articles ajoutés par les vendeurs, puis « Montrer les vrais articles » dans les réglages
- [ ] Mentions légales, conditions de vente et confidentialité relues et complétées
- [ ] Vider `ARTICLES` et `BOUTIQUES` et mettre `SITE.demo` à `false` dans `js/data.js` : sinon un client dont la première visite se fait pendant une panne de l'espace vendeur verrait les exemples
- [ ] Retirer la ligne `<meta name="robots" content="noindex">` de `index.html`

## Mise en ligne

Site : https://awouvi.pierredegboevi.com. GitHub Pages publie la branche `main` à chaque fusion.

- `CNAME` contient l'adresse du site. Ne pas supprimer ce fichier.
- Dans Cloudflare, l'enregistrement est un `CNAME` nommé `awouvi`, vers `dekopigold.github.io`, en « DNS only » (nuage gris) pour que GitHub gère le certificat HTTPS.
- Pour changer d'adresse : `CNAME`, l'enregistrement Cloudflare, et `og:url` et `og:image` dans `index.html`.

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
