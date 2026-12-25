# Espace vendeur

https://vendeur.awouvi.pierredegboevi.com

- **Le vendeur** entre avec le code reçu sur WhatsApp. Il ajoute ses articles (photos, prix, tailles, nombre de pièces), change son stock d'une touche, met son logo, copie le lien de sa page et ne voit que sa boutique.
- **Awouvi** entre par la même page avec le code de gestion : créer une boutique et envoyer son code, ajouter son logo, copier le lien de sa page, relire les articles, les retirer, mettre une boutique en pause, ouvrir le catalogue.

Prix, tailles et stock changent tout de suite sur le site. Un nouvel article, ou une photo, un nom, une catégorie, un état ou une description modifiés, attend la relecture d'Awouvi (réglage désactivable). Les numéros de téléphone sont refusés dans les textes : les commandes passent par Awouvi.

## Technique

Un Worker Cloudflare (`src/`), une base D1 `awouvi-vendeurs` (`schema.sql`), un espace KV `awouvi-photos` et des pages sans dépendance (`public/`). Tout tient dans l'offre gratuite de Cloudflare ; au-delà de ses limites quotidiennes, le service s'arrête jusqu'au lendemain, sans facture.

- Le site public lit `GET /api/catalogue` et `/photos/…`. Tout le reste demande une session.
- Les photos sont facultatives : sans elles, le site et l'espace montrent `sans-photo.svg`.
- Les photos sont réduites et recadrées en 4:5 sur le téléphone avant l'envoi. Les logos tiennent en entier dans un carré blanc de 240 px.
- Seules les empreintes des codes et des sessions sont gardées. Un code perdu ne se retrouve pas : on en crée un nouveau, l'ancien ne marche plus.

## Mise en ligne

1. Cloudflare, Workers & Pages, Create application, GitHub, dépôt `awouvi`. Nom `awouvi-vendeurs`, dossier racine (Path) `vendeur`, commande de déploiement `npx wrangler deploy`.
2. Dans le Worker, Settings, Variables and Secrets : ajouter le **secret** `ADMIN_CODE`, 12 signes au moins. Sans lui, personne n'entre en gestion.

`wrangler.jsonc` crée l'adresse et son certificat. Ensuite, chaque fusion dans `main` met l'espace à jour. Une modification de `schema.sql` s'applique à la main : `npx wrangler d1 execute awouvi-vendeurs --remote --file schema.sql`. Ce fichier crée ce qui manque mais ne modifie pas une table existante. Colonne ajoutée après la première mise en ligne, à appliquer avant la fusion : `ALTER TABLE boutiques ADD COLUMN logo TEXT NOT NULL DEFAULT ''`.

## Essai local

```
cd vendeur && npm install
echo 'ADMIN_CODE=un-code-pour-essayer' > .dev.vars
npm run base
npm start
```

`npm test` vérifie les droits, les codes, la validation et les photos.
