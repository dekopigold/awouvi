<p align="center"><img src="img/icones/icone.svg" alt="" width="88"></p>

<h1 align="center">Awouvi</h1>

<p align="center">
  Trouver un vêtement dans les boutiques de Lomé, comparer les prix et les tailles, commander sur WhatsApp.<br>
  <em>A mobile web app to find clothes in the shops of Lomé, Togo, and order on WhatsApp.</em>
</p>

<p align="center"><strong><a href="https://awouvi.pierredegboevi.com">Ouvrir l'appli</a></strong></p>

![Trois écrans d'Awouvi, avec le catalogue d'exemple : la liste des articles, la page d'une veste avec son prix et sa taille, et le panier prêt à être envoyé sur WhatsApp](docs/apercu.webp)

Quand une boutique de Lomé montre un vêtement sur TikTok, il devient difficile à retrouver une fois la vidéo passée. Awouvi rassemble les articles des boutiques, vintage, stock et lin, avec leur prix, leurs tailles et la boutique qui les a.

Le client n'a pas de compte à créer et ne paie rien en ligne. Sa commande part dans un message WhatsApp déjà rédigé.

**Où en est le projet :** le site est en ligne et les premières boutiques y ajoutent leurs articles. Le catalogue est encore petit. Les captures ci-dessus montrent le catalogue d'exemple, avec des boutiques et des prix fictifs.

## Ce que fait l'appli

Pour le client :

- chercher un article, filtrer par univers et par taille, trier par prix ;
- voir la boutique, le prix, les tailles et le stock de chaque article ;
- garder des favoris et un panier, même avec plusieurs boutiques ;
- installer Awouvi sur son téléphone et revoir hors connexion le catalogue déjà chargé.

Pour la boutique, dans l'[espace vendeur](vendeur/README.md) : ajouter ses photos, ses prix et ses tailles depuis son téléphone, et changer son stock d'une touche.

## Comment ça marche

```mermaid
flowchart LR
  V[Boutique] -->|photos, prix, stock| E[Espace vendeur]
  E -->|catalogue| A[Appli Awouvi]
  C[Client] -->|choisit| A
  A -->|message déjà écrit| W[WhatsApp d'Awouvi]
  W -->|transmet la commande| V
```

| Partie | Technique |
| --- | --- |
| Appli client | HTML, CSS et JavaScript, sans framework ni compilation, sur GitHub Pages |
| Hors connexion | Un service worker : réseau d'abord pour les prix, copie d'abord pour les photos |
| Espace vendeur | Un Worker Cloudflare, une base D1 et un espace KV, dans l'offre gratuite |

Le journal d'activité compte les visites, les articles vus et les commandes, sans jamais enregistrer le nom, le numéro ni le quartier d'un client.

## Essayer le code

Il faut Python 3 pour le petit serveur local, et Node.js pour les tests. Il n'y a rien à installer pour l'appli client.

```
git clone https://github.com/dekopigold/awouvi.git
cd awouvi
npm start
```

Ouvrez ensuite http://localhost:8080. L'appli locale lit le vrai catalogue, et le bouton « Commander » ouvre une conversation avec le vrai numéro d'Awouvi : n'envoyez pas de message d'essai.

`npm test` vérifie le catalogue d'exemple, le panier et le message de commande.

| Fichier | Rôle |
| --- | --- |
| `js/commande.js` | Règles du panier, du stock et du message WhatsApp |
| `js/main.js` | Écrans et navigation |
| `js/data.js` | Réglages et catalogue d'exemple |
| `sw.js` | Hors connexion |
| `404.html` | Adresse introuvable, ou panne de l'hébergement |
| `vendeur/` | Espace vendeur, avec [son mode d'emploi](vendeur/README.md) |

Le contenu, l'ouverture, la mise en ligne et les crédits photo sont décrits dans [Gestion du site](docs/gestion.md).

## Donner un avis

Une idée ou un problème ? [Ouvrez une issue](https://github.com/dekopigold/awouvi/issues/new). Si le projet vous plaît, une étoile aide d'autres personnes à le trouver.

Réalisé par [Pierre DEKOPI](https://github.com/dekopigold). Polices Epilogue et Figtree (SIL OFL). [Photos de démonstration](docs/gestion.md#sources) : Unsplash.
