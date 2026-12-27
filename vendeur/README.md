# Espace vendeur

https://vendeur.awouvi.pierredegboevi.com

- **Le vendeur** entre avec le code reçu sur WhatsApp. Il ajoute ses articles (photos, prix, tailles, nombre de pièces), change son stock d'une touche, met son logo, copie le lien de sa page et ne voit que sa boutique.
- **Awouvi** entre par la même page avec le code de gestion : créer une boutique et envoyer son code, ajouter son logo, copier le lien de sa page, relire les articles, les retirer, mettre une boutique en pause, ouvrir le catalogue.

Prix, tailles et stock changent tout de suite sur le site. Un nouvel article, ou une photo, un nom, une catégorie, un état ou une description modifiés, attend la relecture d'Awouvi (réglage désactivable). Les numéros de téléphone sont refusés dans les textes : les commandes passent par Awouvi.

## Classeur Excel

Dans Réglages, « Télécharger le classeur » donne `Awouvi-activites.xlsx` : une feuille Résumé et une feuille Journal, reliées à `GET /api/journal`. Il demande Excel pour Windows (2016 ou plus récent) et se met à jour à l'ouverture, puis toutes les 30 minutes.

- Le journal note les visites, articles vus, ajouts au panier et commandes ouvertes sur WhatsApp, ainsi que les changements faits par les boutiques et par Awouvi. **Jamais le nom, le numéro ou le quartier d'un client** : la page Confidentialité du site le promet.
- Visites, vues et paniers tiennent en une ligne par jour et par article. Excel reçoit les 10 000 lignes les plus récentes.
- Le classeur contient sa clé d'accès. Un nouveau téléchargement en crée une autre et coupe l'ancien classeur.
- `public/classeur-modele.xlsx` est fabriqué par `python3 outil/modele.py` ; ne pas l'enregistrer depuis Excel, `public/classeur.js` ne saurait plus y mettre la clé.

## Technique

Un Worker Cloudflare (`src/`), une base D1 `awouvi-vendeurs` (`schema.sql`), un espace KV `awouvi-photos` et des pages sans dépendance (`public/`). Tout tient dans l'offre gratuite de Cloudflare ; au-delà de ses limites quotidiennes, le service s'arrête jusqu'au lendemain, sans facture.

- Le site public lit `GET /api/catalogue` et `/photos/…`, et envoie `POST /api/activite`. `GET /api/journal` demande la clé du classeur. Tout le reste demande une session.
- Les photos sont facultatives : sans elles, le site et l'espace montrent `sans-photo.svg`.
- Les photos sont réduites et recadrées en 4:5 sur le téléphone avant l'envoi. Les logos tiennent en entier dans un carré blanc de 240 px.
- Seules les empreintes des codes et des sessions sont gardées. Un code perdu ne se retrouve pas : on en crée un nouveau, l'ancien ne marche plus.

## Mise en ligne

1. Cloudflare, Workers & Pages, Create application, GitHub, dépôt `awouvi`. Nom `awouvi-vendeurs`, dossier racine (Path) `vendeur`, commande de déploiement `npx wrangler deploy`.
2. Dans le Worker, Settings, Variables and Secrets : ajouter le **secret** `ADMIN_CODE`, 12 signes au moins. Sans lui, personne n'entre en gestion.

`wrangler.jsonc` crée l'adresse et son certificat. Ensuite, chaque fusion dans `main` met l'espace à jour. Une modification de `schema.sql` s'applique à la main : `npx wrangler d1 execute awouvi-vendeurs --remote --file schema.sql`. Ce fichier crée ce qui manque mais ne modifie pas une table existante. Colonne ajoutée après la première mise en ligne, à appliquer avant la fusion : `ALTER TABLE boutiques ADD COLUMN logo TEXT NOT NULL DEFAULT ''`. Les tables `journal` et `acces` doivent aussi être créées avant la fusion qui les utilise.

## Essai local

```
cd vendeur && npm install
echo 'ADMIN_CODE=un-code-pour-essayer' > .dev.vars
npm run base
npm start
```

`npm test` vérifie les droits, les codes, la validation, les photos, le journal et le classeur (Python 3 requis pour ce dernier).
