import { SITE, UNIVERS, VENDEURS, ARTICLES } from './data.js';
import {
  formatPrix, filtrer, resteEnStock, ajouter, enlever, nettoyer,
  nombreArticles, grouperParVendeur, messageCommande, lienWhatsApp,
} from './commande.js';

const $ = (s, r = document) => r.querySelector(s);
const contenu = $('#contenu');
const plusieursVendeurs = VENDEURS.length > 1;
const TAILLES = [...new Set(ARTICLES.flatMap((a) => a.tailles))]
  .sort((a, b) => ordreTaille(a) - ordreTaille(b) || a.localeCompare(b, 'fr', { numeric: true }));

function ordreTaille(t) {
  const i = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'].indexOf(t);
  return i < 0 ? 99 : i;
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icone = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const vendeurDe = (a) => VENDEURS.find((v) => v.id === a.vendeur);
const universDe = (a) => UNIVERS.find((u) => u.id === a.univers);

// ---------- Mémoire du téléphone ----------
// Le stockage peut être refusé (navigation privée) : l'appli marche quand même.
const memoire = {
  lire(cle, defaut) {
    try { return JSON.parse(localStorage.getItem(`awouvi-${cle}`)) ?? defaut; } catch { return defaut; }
  },
  ecrire(cle, valeur) {
    try { localStorage.setItem(`awouvi-${cle}`, JSON.stringify(valeur)); } catch { /* sans mémoire */ }
  },
};

let panier = nettoyer(memoire.lire('panier', []), ARTICLES);
let favoris = [].concat(memoire.lire('favoris', [])).filter((id) => ARTICLES.some((a) => a.id === id));
const client = { nom: '', quartier: '', note: '', ...memoire.lire('client', {}) };
const filtres = { univers: '', taille: '', texte: '', tri: '' };

function changerPanier(nouveau) {
  panier = nouveau;
  memoire.ecrire('panier', panier);
  majCompteur();
}

function majCompteur() {
  const n = nombreArticles(panier);
  const c = $('#compteur');
  c.hidden = !n;
  c.textContent = n;
  c.setAttribute('aria-label', `${n} article${n > 1 ? 's' : ''}`);
}

let minuterie;
function avertir(texte) {
  const a = $('#avis');
  a.textContent = texte;
  a.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => a.classList.remove('visible'), 2600);
}

// ---------- Morceaux d'écran ----------
const photo = (nom, alt, tailles, extra = 'loading="lazy"') =>
  `<img src="img/produits/${nom}-480.webp" srcset="img/produits/${nom}-480.webp 480w, img/produits/${nom}-960.webp 960w" sizes="${tailles}" width="480" height="600" alt="${esc(alt)}" decoding="async" ${extra}>`;

const etiquette = (a) => `<span class="etiquette ${a.univers}">${formatPrix(a.prix)}</span>`;

const boutonFavori = (a) => {
  const oui = favoris.includes(a.id);
  return `<button class="coeur" type="button" data-favori="${a.id}" aria-pressed="${oui}" aria-label="${oui ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${esc(a.nom)}">${icone('favoris')}</button>`;
};

const detailCarte = (a) =>
  a.stock < 1 ? 'Vendu' : `${a.tailles.length > 1 ? 'Tailles' : 'Taille'} ${esc(a.tailles.join(', '))}${a.stock === 1 ? ' · pièce unique' : ''}`;

const carte = (a) => `
  <li class="carte${a.stock < 1 ? ' vendu' : ''}">
    <a href="#a-${a.id}">
      <span class="cliche">${photo(a.photos[0], '', '(min-width: 1000px) 290px, (min-width: 640px) 33vw, 50vw')}${etiquette(a)}</span>
      <strong>${esc(a.nom)}</strong>
      <small>${detailCarte(a)}</small>
    </a>
    ${boutonFavori(a)}
  </li>`;

const grille = (articles) => `<ul class="grille">${articles.map(carte).join('')}</ul>`;

const vide = (titre, texte, lien, libelle) =>
  `<div class="vide"><h2>${titre}</h2><p>${texte}</p><a class="bouton" href="${lien}">${libelle}</a></div>`;

const retour = (lien, libelle) => `<a class="retour" href="${lien}">${icone('retour')}${esc(libelle)}</a>`;

// ---------- Écrans ----------
function accueil() {
  return {
    html: `
    <section class="une">
      <picture>
        <source media="(max-width: 700px)" srcset="img/accueil-880.webp">
        <img src="img/accueil-1920.webp" srcset="img/accueil-1280.webp 1280w, img/accueil-1920.webp 1920w" sizes="100vw" width="1920" height="1081" alt="Chemises et vestes de seconde main serrées sur des cintres en bois" fetchpriority="high">
      </picture>
      <div class="cadre">
        <h1>Vintage, stock et lin, sur le même portant.</h1>
        <p>${plusieursVendeurs ? 'Les vêtements de plusieurs vendeurs de Lomé.' : 'Des vêtements choisis à Lomé.'} Vous choisissez ici, vous commandez sur WhatsApp.</p>
        <div class="actions">
          <a class="bouton clair" href="#articles">Voir les articles</a>
          <button class="bouton contour" type="button" id="installer" hidden>Installer l’appli</button>
        </div>
        <p class="aide" id="aide-installer" hidden>Sur iPhone : touchez Partager dans Safari, puis « Sur l’écran d’accueil ».</p>
      </div>
      <small class="credit">Photo : @prince_perry, Unsplash</small>
    </section>

    <nav class="univers" aria-label="Choisir un univers">
      ${UNIVERS.map((u) => `<a class="${u.id}" href="#articles" data-univers="${u.id}">
        <span><strong>${u.nom}</strong><span>${u.phrase}</span></span>${photo(u.photo, '', '(min-width: 700px) 20vw, 34vw', '')}</a>`).join('')}
    </nav>

    <section class="bloc">
      <div class="entete"><h2>À découvrir</h2><a href="#articles">Tous les articles (${ARTICLES.length})</a></div>
      ${grille(ARTICLES.filter((a) => a.stock > 0).slice(0, 8))}
    </section>

    ${plusieursVendeurs ? `<section class="bloc">
      <h2>Les vendeurs</h2>
      <ul class="vendeurs">${VENDEURS.map((v) => {
        const siens = ARTICLES.filter((a) => a.vendeur === v.id);
        return `<li><a href="#v-${v.id}"><span class="pile">${siens.slice(0, 3).map((a) => photo(a.photos[0], '', '120px')).join('')}</span><strong>${esc(v.nom)}</strong><small>${siens.length} articles${v.quartier ? ` · ${esc(v.quartier)}` : ''}</small></a></li>`;
      }).join('')}</ul>
    </section>` : ''}

    <section class="bloc comment">
      <h2>Commander sans payer en ligne</h2>
      <ol>
        <li><strong>Remplissez le panier</strong>Choisissez les articles et les tailles qui vous plaisent.</li>
        <li><strong>Envoyez la commande</strong>Le message WhatsApp est déjà écrit${plusieursVendeurs ? ', un par vendeur' : ''}.</li>
        <li><strong>Convenez de la suite</strong>La livraison et le paiement se décident avec ${plusieursVendeurs ? 'le vendeur' : 'nous'}, dans la conversation.</li>
      </ol>
    </section>

    ${plusieursVendeurs ? `<section class="appel">
      <div class="cadre">
        <h2>Vous vendez des vêtements sur TikTok ?</h2>
        <p>Montrez vos articles sur Awouvi. Vos clients les retrouvent même quand la vidéo est passée, et la commande arrive sur votre WhatsApp.</p>
        <a class="bouton clair" target="_blank" rel="noopener" href="${esc(lienWhatsApp(SITE.whatsapp, 'Bonjour, je vends des vêtements et je voudrais présenter mes articles sur Awouvi.'))}">${icone('whatsapp')}Proposer ma boutique</a>
      </div>
    </section>` : ''}`,
    apres: preparerInstallation,
  };
}

function articles() {
  const option = (v, t, choisi) => `<option value="${v}"${v === choisi ? ' selected' : ''}>${t}</option>`;
  return {
    titre: 'Articles',
    html: `
    <section class="bloc">
      <h1>Articles</h1>
      <form class="filtres" id="filtres" role="search">
        <input type="search" name="texte" id="recherche" placeholder="Chercher une veste, un polo…" aria-label="Chercher un article" value="${esc(filtres.texte)}" enterkeyhint="search">
        <fieldset><legend class="cache">Univers</legend>
          ${[{ id: '', nom: 'Tout' }, ...UNIVERS].map((u) => `<label class="puce ${u.id}"><input type="radio" name="univers" value="${u.id}"${filtres.univers === u.id ? ' checked' : ''}><span>${u.nom}</span></label>`).join('')}
        </fieldset>
        <select name="taille" aria-label="Taille">${option('', 'Toutes tailles', filtres.taille)}${TAILLES.map((t) => option(esc(t), `Taille ${esc(t)}`, filtres.taille)).join('')}</select>
        <select name="tri" aria-label="Trier">${option('', 'Notre sélection', filtres.tri)}${option('prix-croissant', 'Prix croissant', filtres.tri)}${option('prix-decroissant', 'Prix décroissant', filtres.tri)}</select>
      </form>
      <p class="resultat" id="nombre" role="status"></p>
      <div id="resultats"></div>
    </section>`,
    apres() {
      const form = $('#filtres');
      const maj = () => {
        const liste = filtrer(ARTICLES, filtres);
        $('#nombre').textContent = `${liste.length} article${liste.length > 1 ? 's' : ''}`;
        $('#resultats').innerHTML = liste.length ? grille(liste)
          : '<div class="vide"><h2>Rien avec ces critères</h2><p>Essayez une autre taille ou un mot plus court.</p><button class="bouton" type="button" id="effacer">Effacer les filtres</button></div>';
      };
      form.addEventListener('input', () => { Object.assign(filtres, Object.fromEntries(new FormData(form))); maj(); });
      form.addEventListener('submit', (e) => { e.preventDefault(); $('#recherche').blur(); });
      $('#resultats').addEventListener('click', (e) => {
        if (e.target.id !== 'effacer') return;
        Object.assign(filtres, { univers: '', taille: '', texte: '', tri: '' });
        afficher();
      });
      maj();
    },
  };
}

function article(id) {
  const a = ARTICLES.find((x) => x.id === id);
  if (!a) return introuvable();
  const v = vendeurDe(a);
  const autres = ARTICLES.filter((x) => x.id !== a.id && x.univers === a.univers && x.stock > 0).slice(0, 4);
  const unique = a.tailles.length === 1;
  return {
    titre: a.nom,
    html: `
    <article class="bloc fiche">
      ${retour('#articles', 'Articles')}
      <div class="photos">${a.photos.map((p, i) => photo(p, i ? `${a.nom}, photo ${i + 1}` : a.nom, '(min-width: 900px) 520px, 100vw', i ? 'loading="lazy"' : '')).join('')}</div>
      <div class="infos">
        <h1>${esc(a.nom)}</h1>
        ${etiquette(a)}
        <form id="ajout">
          <fieldset class="tailles"${a.stock < 1 ? ' disabled' : ''}><legend>Taille</legend>
            ${a.tailles.map((t) => `<label class="puce"><input type="radio" name="taille" value="${esc(t)}"${unique ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}
          </fieldset>
          <p class="erreur" id="erreur" role="alert"></p>
          <div class="actions">
            <button class="bouton" id="bouton-ajout"></button>
            ${boutonFavori(a)}
            <button class="coeur" type="button" id="partager" aria-label="Partager cet article">${icone('partager')}</button>
          </div>
        </form>
        <a class="voir-panier" href="#panier" id="voir-panier" hidden>Voir le panier</a>
        <p class="description">${esc(a.texte)}</p>
        <dl>
          <div><dt>Univers</dt><dd>${esc(universDe(a).nom)}</dd></div>
          ${a.etat ? `<div><dt>État</dt><dd>${esc(a.etat)}</dd></div>` : ''}
          <div><dt>Disponible</dt><dd>${a.stock < 1 ? 'Vendu' : a.stock === 1 ? 'Pièce unique' : `${a.stock} pièces`}</dd></div>
          ${plusieursVendeurs ? `<div><dt>Vendeur</dt><dd><a href="#v-${v.id}">${esc(v.nom)}</a></dd></div>` : ''}
        </dl>
        ${a.tiktok ? `<a class="lien-video" target="_blank" rel="noopener" href="${esc(a.tiktok)}">${icone('video')}Voir la vidéo TikTok</a>` : ''}
      </div>
    </article>
    ${autres.length ? `<section class="bloc"><h2>Aussi en ${esc(universDe(a).nom.toLowerCase())}</h2>${grille(autres)}</section>` : ''}`,
    apres() {
      const bouton = $('#bouton-ajout');
      const maj = () => {
        const reste = resteEnStock(panier, a);
        bouton.disabled = !reste;
        bouton.textContent = a.stock < 1 ? 'Vendu' : reste ? 'Ajouter au panier' : 'Tout est dans le panier';
        $('#voir-panier').hidden = !panier.some((l) => l.article === a.id);
      };
      $('#ajout').addEventListener('submit', (e) => {
        e.preventDefault();
        const taille = new FormData(e.target).get('taille');
        $('#erreur').textContent = taille ? '' : 'Choisissez d’abord une taille.';
        if (!taille) return;
        changerPanier(ajouter(panier, a, taille));
        avertir(`Ajouté au panier, taille ${taille}`);
        maj();
      });
      $('#ajout').addEventListener('change', () => { $('#erreur').textContent = ''; });
      $('#partager').addEventListener('click', () => partager(a));
      maj();
    },
  };
}

async function partager(a) {
  const url = location.href;
  try {
    if (navigator.share) return await navigator.share({ title: a.nom, text: `${a.nom}, ${formatPrix(a.prix)}`, url });
    await navigator.clipboard.writeText(url);
    avertir('Lien copié');
  } catch (e) {
    if (e.name !== 'AbortError') avertir('Le partage n’est pas possible ici');
  }
}

function vendeur(id) {
  const v = VENDEURS.find((x) => x.id === id);
  if (!v || !plusieursVendeurs) return introuvable();
  return {
    titre: v.nom,
    html: `
    <section class="bloc">
      ${retour('#accueil', 'Accueil')}
      <h1>${esc(v.nom)}</h1>
      <p class="chapeau">${esc(v.texte)}${v.quartier ? ` ${esc(v.quartier)}.` : ''}</p>
      <div class="actions">
        <a class="bouton" target="_blank" rel="noopener" href="${esc(lienWhatsApp(v.whatsapp, `Bonjour, j’ai vu vos articles sur ${SITE.nom}.`))}">${icone('whatsapp')}Écrire sur WhatsApp</a>
        ${v.tiktok ? `<a class="bouton second" target="_blank" rel="noopener" href="${esc(v.tiktok)}">${icone('video')}Voir le TikTok</a>` : ''}
      </div>
      ${grille(filtrer(ARTICLES, { vendeur: v.id }))}
    </section>`,
  };
}

function pageFavoris() {
  const liste = ARTICLES.filter((a) => favoris.includes(a.id));
  return {
    titre: 'Favoris',
    html: `<section class="bloc"><h1>Favoris</h1>${liste.length ? grille(liste)
      : vide('Aucun favori pour l’instant', 'Touchez le cœur d’un article pour le retrouver ici, même sans connexion.', '#articles', 'Voir les articles')}</section>`,
  };
}

function pagePanier() {
  const groupes = grouperParVendeur(panier, ARTICLES, VENDEURS);
  if (!groupes.length) {
    return {
      titre: 'Panier',
      html: `<section class="bloc"><h1>Panier</h1>${vide('Votre panier est vide', 'Ajoutez un article et sa taille, puis envoyez la commande sur WhatsApp.', '#articles', 'Voir les articles')}</section>`,
    };
  }
  const lien = (g) => lienWhatsApp(g.vendeur.whatsapp, messageCommande(g, client, SITE.nom));
  const nomme = (g) => (plusieursVendeurs ? esc(g.vendeur.nom) : SITE.nom);
  return {
    titre: 'Panier',
    html: `
    <section class="bloc panier">
      <h1>Panier</h1>
      ${groupes.length > 1 ? `<p class="chapeau">Vos articles viennent de ${groupes.length} vendeurs : envoyez une commande à chacun.</p>` : ''}
      <details class="client"${matchMedia('(min-width: 901px)').matches || client.nom || client.quartier ? ' open' : ''}>
      <summary>Nom et quartier (facultatif)</summary>
      <form id="client">
        <label>Votre nom <input id="c-nom" name="nom" autocomplete="name" value="${esc(client.nom)}"></label>
        <label>Quartier <input id="c-quartier" name="quartier" autocomplete="address-level3" value="${esc(client.quartier)}"></label>
        <label>Précision <textarea id="c-note" name="note" rows="2" placeholder="Couleur, heure, repère…">${esc(client.note)}</textarea></label>
        <small>Ces informations restent sur ce téléphone et sont ajoutées à votre message WhatsApp.</small>
      </form></details>
      <div class="commandes">
      ${groupes.map((g) => `
        <section class="commande" data-vendeur="${g.vendeur.id}">
          <h2>${nomme(g)}</h2>
          <ul>${g.lignes.map((l) => `
            <li>
              <a href="#a-${l.article.id}">${photo(l.article.photos[0], '', '80px')}</a>
              <div><a href="#a-${l.article.id}"><strong>${esc(l.article.nom)}</strong></a><small>Taille ${esc(l.taille)}</small><b>${formatPrix(l.article.prix * l.quantite)}</b></div>
              <div class="quantite" role="group" aria-label="Quantité : ${esc(l.article.nom)}, taille ${esc(l.taille)}">
                <button type="button" data-moins="${l.article.id}" data-taille="${esc(l.taille)}" aria-label="${l.quantite === 1 ? 'Retirer' : 'Un de moins'}">${icone('moins')}</button>
                <span>${l.quantite}</span>
                <button type="button" data-plus="${l.article.id}" data-taille="${esc(l.taille)}" aria-label="Un de plus"${resteEnStock(panier, l.article) ? '' : ' disabled'}>${icone('plus')}</button>
              </div>
            </li>`).join('')}</ul>
          <p class="total"><span>Total des articles</span><strong>${formatPrix(g.total)}</strong></p>
          <a class="bouton whatsapp" target="_blank" rel="noopener" data-envoi="${g.vendeur.id}" href="${esc(lien(g))}">${icone('whatsapp')}Envoyer sur WhatsApp</a>
          ${g.vendeur.whatsapp ? '' : '<small>Le numéro du vendeur n’est pas encore renseigné : WhatsApp vous laissera choisir le contact.</small>'}
          <button class="discret" type="button" data-vider="${g.vendeur.id}" hidden>Commande envoyée, retirer ces articles</button>
        </section>`).join('')}
      </div>
    </section>`,
    apres() {
      $('#client').addEventListener('submit', (e) => e.preventDefault());
      $('#client').addEventListener('input', (e) => {
        client[e.target.name] = e.target.value;
        memoire.ecrire('client', client);
        for (const g of groupes) $(`[data-envoi="${g.vendeur.id}"]`).href = lien(g);
      });
      $('.commandes').addEventListener('click', (e) => {
        const b = e.target.closest('[data-plus],[data-moins],[data-vider],[data-envoi]');
        if (!b) return;
        const { plus, moins, taille, vider, envoi } = b.dataset;
        // On ne sait pas si le message est vraiment parti : c'est le client qui le dit.
        if (envoi) { $(`[data-vider="${envoi}"]`).hidden = false; return; }
        if (plus) changerPanier(ajouter(panier, ARTICLES.find((a) => a.id === plus), taille));
        if (moins) changerPanier(enlever(panier, moins, taille));
        if (vider) changerPanier(panier.filter((l) => ARTICLES.find((a) => a.id === l.article).vendeur !== vider));
        const y = scrollY;
        afficher();
        scrollTo(0, y);
        const cible = plus ? 'plus' : 'moins';
        const meme = [...document.querySelectorAll(`[data-${cible}]`)].find((x) => x.dataset[cible] === (plus || moins) && x.dataset.taille === taille && !x.disabled);
        (meme || contenu).focus({ preventScroll: true });
      });
    },
  };
}

function informations(section) {
  return {
    titre: 'Informations',
    html: `
    <section class="bloc texte">
      <h1>Informations</h1>
      <h2 id="s-mentions">Mentions légales</h2>
      <p>${SITE.nom} présente des vêtements vendus à Lomé, au Togo. Site réalisé par DEKOPI GOLD.</p>
      <h2 id="s-confidentialite">Confidentialité</h2>
      <p>Il n’y a ni compte à créer ni paiement en ligne. Le panier, les favoris, votre nom et votre quartier sont enregistrés seulement sur votre téléphone. Ils ne partent que si vous envoyez vous-même le message WhatsApp.</p>
      <p>Pour tout effacer, supprimez les données du site dans les réglages de votre navigateur.</p>
      <button class="bouton second" type="button" id="oublier">Effacer mes informations</button>
      <h2 id="s-conditions">Conditions de vente</h2>
      <p>${SITE.nom} transmet votre choix ${plusieursVendeurs ? 'au vendeur' : 'à la boutique'} par WhatsApp. La vente est conclue dans cette conversation : disponibilité, livraison, paiement et retour y sont précisés avant tout achat.</p>
      <h2>Photos</h2>
      <p>Les photos de démonstration viennent d’Unsplash : @prince_perry, @tonnnyj, @arlindphotography, @smokthebikini, @helloimnik, @valentinlacoste, @julie_stn, @roger3010, @mohammadsalman et @blueeyeaa.</p>
    </section>`,
    apres() {
      $(`#s-${section}`)?.scrollIntoView();
      $('#oublier').addEventListener('click', () => {
        Object.assign(client, { nom: '', quartier: '', note: '' });
        favoris = [];
        memoire.ecrire('client', client);
        memoire.ecrire('favoris', favoris);
        changerPanier([]);
        avertir('Panier, favoris et informations effacés');
      });
    },
  };
}

const introuvable = () => ({
  titre: 'Introuvable',
  html: `<section class="bloc"><h1>Introuvable</h1>${vide('Cette page n’existe plus', 'L’article a peut-être été vendu ou retiré.', '#articles', 'Voir les articles')}</section>`,
});

// ---------- Navigation ----------
const ecrans = {
  accueil, articles, favoris: pageFavoris, panier: pagePanier,
  mentions: () => informations('mentions'),
  confidentialite: () => informations('confidentialite'),
  conditions: () => informations('conditions'),
};

function afficher() {
  const r = location.hash.slice(1) || 'accueil';
  const ecran = r.startsWith('a-') ? article(r.slice(2))
    : r.startsWith('v-') ? vendeur(r.slice(2))
    : Object.hasOwn(ecrans, r) ? ecrans[r]() : introuvable();
  contenu.innerHTML = ecran.html;
  document.title = ecran.titre ? `${ecran.titre} · ${SITE.nom}` : `${SITE.nom} : vêtements vintage, stock et lin à Lomé`;
  const actif = r.startsWith('a-') || r.startsWith('v-') ? 'articles' : r;
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === actif) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  ecran.apres?.();
}

// Position de défilement par écran : le bouton retour ramène au même endroit de la liste.
const positions = new Map();
let ecranActuel = location.hash;
let clicLien = false;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('scroll', () => positions.set(ecranActuel, scrollY), { passive: true });

addEventListener('hashchange', () => {
  const y = clicLien ? 0 : positions.get(location.hash) ?? 0;
  clicLien = false;
  ecranActuel = location.hash;
  scrollTo(0, 0);
  afficher();
  if (y) scrollTo(0, y);
  contenu.focus({ preventScroll: true });
});

document.addEventListener('click', (e) => {
  const lien = e.target.closest('a[href^="#"]');
  if (lien) {
    if (lien.hash === '#contenu') { e.preventDefault(); contenu.focus(); return; }
    if (lien.dataset.univers) Object.assign(filtres, { univers: lien.dataset.univers, taille: '', texte: '', tri: '' });
    if (lien.hash === location.hash) scrollTo(0, 0);
    else clicLien = true;
    return;
  }
  const b = e.target.closest('[data-favori]');
  if (!b) return;
  const id = b.dataset.favori;
  const oui = !favoris.includes(id);
  favoris = oui ? [...favoris, id] : favoris.filter((x) => x !== id);
  memoire.ecrire('favoris', favoris);
  avertir(oui ? 'Ajouté aux favoris' : 'Retiré des favoris');
  if (location.hash === '#favoris') { afficher(); return; }
  const nom = ARTICLES.find((a) => a.id === id).nom;
  document.querySelectorAll(`[data-favori="${id}"]`).forEach((x) => {
    x.setAttribute('aria-pressed', oui);
    x.setAttribute('aria-label', `${oui ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${nom}`);
  });
});

// ---------- Installation et hors connexion ----------
let invitation = null;
const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const iphone = /iphone|ipad|ipod/i.test(navigator.userAgent);

function preparerInstallation() {
  const b = $('#installer');
  if (!b) return;
  b.hidden = installee || !(invitation || iphone);
  b.onclick = async () => {
    if (!invitation) { $('#aide-installer').hidden = false; return; }
    invitation.prompt();
    await invitation.userChoice;
    invitation = null;
    b.hidden = true;
  };
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); invitation = e; preparerInstallation(); });
addEventListener('appinstalled', () => { invitation = null; avertir('Awouvi est installée'); });

const majConnexion = () => { $('#hors-ligne').hidden = navigator.onLine; };
addEventListener('online', majConnexion);
addEventListener('offline', majConnexion);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((r) => {
    // Petites photos gardées pour le hors connexion, sauf si le client économise ses données.
    if (navigator.connection?.saveData) return;
    const photos = [...new Set(ARTICLES.flatMap((a) => a.photos))].map((p) => `img/produits/${p}-480.webp`);
    r.active?.postMessage({ garder: photos });
  }).catch(() => { /* pas de hors connexion ici, le reste fonctionne */ });
}

$('#demo').hidden = !SITE.demo;
$('#annee').textContent = new Date().getFullYear();
if (SITE.avertissement) { $('#avertissement').textContent = SITE.avertissement; $('#avertissement').hidden = false; }
majConnexion();
majCompteur();
afficher();
