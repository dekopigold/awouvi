import { SITE, UNIVERS, BOUTIQUES as BOUTIQUES_EXEMPLE, ARTICLES as ARTICLES_EXEMPLE } from './data.js';
import {
  formatPrix, filtrer, offresTriees, offresDisponibles, prixMinimum, taillesDe, comparerTailles,
  offreDe, resteEnStock, ajouter, enlever, nettoyer, nombreArticles, grouperParBoutique, totalGroupes,
  messageCommande, lienWhatsApp, choisirCatalogue,
} from './commande.js';

const $ = (s, r = document) => r.querySelector(s);
const contenu = $('#contenu');

// Remplis par appliquerCatalogue, au démarrage puis à chaque nouveauté.
let ARTICLES = [];
let BOUTIQUES = [];
let TAILLES = [];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icone = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const boutiqueDe = (id) => BOUTIQUES.find((b) => b.id === id);
const universDe = (a) => UNIVERS.find((u) => u.id === a.univers);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const versAwouvi = (texte) => lienWhatsApp(SITE.whatsapp, texte);
const sansNumero = SITE.whatsapp ? ''
  : '<small>Le numéro d’Awouvi n’est pas encore renseigné : WhatsApp vous laissera choisir le contact.</small>';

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

let panier = [];
let favoris = [];
const client = { nom: '', quartier: '', note: '', ...memoire.lire('client', {}) };
// Accord pour les nouveautés : jamais coché d'avance, donc pas gardé sur le téléphone.
let nouveautes = false;
const filtres = { univers: '', taille: '', texte: '', tri: '' };

function appliquerCatalogue(distant) {
  const c = choisirCatalogue(distant, { articles: ARTICLES_EXEMPLE, boutiques: BOUTIQUES_EXEMPLE, demo: SITE.demo });
  ARTICLES = c.articles;
  BOUTIQUES = c.boutiques;
  TAILLES = [...new Set(ARTICLES.flatMap(taillesDe))].sort(comparerTailles);
  // Relus à chaque fois : un article absent un instant ne vide pas le panier enregistré.
  panier = nettoyer(memoire.lire('panier', []), ARTICLES);
  favoris = [].concat(memoire.lire('favoris', [])).filter((id) => ARTICLES.some((a) => a.id === id));
  $('#demo').hidden = !c.demo;
  majCompteur();
}

async function lireCatalogue() {
  const r = await fetch(`${SITE.vendeurs}/api/catalogue`, { signal: AbortSignal.timeout?.(15000) });
  if (!r.ok) throw new Error(`catalogue : ${r.status}`);
  const c = await r.json();
  memoire.ecrire('catalogue', c);
  return c;
}

// ---------- Journal d'Awouvi ----------
// Ce qui se passe, jamais qui : ni nom, ni quartier, ni identifiant de téléphone.
function signaler(type, lignes) {
  try { navigator.sendBeacon(`${SITE.vendeurs}/api/activite`, JSON.stringify({ type, lignes })); } catch { /* sans conséquence pour le client */ }
}

const vus = new Set();
function signalerVue() {
  const id = location.hash.startsWith('#a-') && location.hash.slice(3);
  if (!id || vus.has(id)) return;
  vus.add(id);
  signaler('vue', [{ article: id }]);
}

// Toucher deux fois « Commander » pour le même contenu ne compte qu'une commande.
let derniereCommande = '';
function signalerCommande(groupes) {
  const lignes = groupes.flatMap((g) => g.lignes.map((l) => ({ article: l.article.id, taille: l.taille, quantite: l.quantite })));
  const resume = JSON.stringify(lignes);
  if (resume === derniereCommande) return;
  derniereCommande = resume;
  signaler('commande', lignes);
}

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
// Un nom de fichier du site, ou l'adresse d'une photo de l'espace vendeur (sans extension).
const adressePhoto = (nom, largeur) => (nom.startsWith('http') ? `${nom}-${largeur}` : `img/produits/${nom}-${largeur}.webp`);
// Sans nom : le vendeur n'a pas mis de photo, une image générique le dit.
const SANS_PHOTO = 'img/sans-photo.svg';
const photo = (nom, alt, tailles, extra = 'loading="lazy"') => (!nom
  ? `<img src="${SANS_PHOTO}" width="480" height="600" alt="Photo à venir" decoding="async" ${extra}>`
  : `<img${nom.startsWith('http') ? ' crossorigin="anonymous"' : ''} src="${esc(adressePhoto(nom, 480))}" srcset="${esc(adressePhoto(nom, 480))} 480w, ${esc(adressePhoto(nom, 960))} 960w" sizes="${tailles}" width="480" height="600" alt="${esc(alt)}" decoding="async" ${extra}>`);

// Sans logo : un dessin de boutique. Le nom est toujours écrit à côté.
const logoDe = (b) => (b.logo ? `<img class="logo" crossorigin="anonymous" src="${esc(b.logo)}" alt="" width="64" height="64" loading="lazy" decoding="async">`
  : `<span class="logo sans">${icone('boutiques')}</span>`);

const etiquette = (univers, prix, avant = '') => `<span class="etiquette ${univers}">${avant}${formatPrix(prix)}</span>`;

const etiquetteArticle = (a) => etiquette(a.univers, prixMinimum(a), offresDisponibles(a).length > 1 ? 'dès ' : '');

const boutonFavori = (a) => {
  const oui = favoris.includes(a.id);
  return `<button class="coeur" type="button" data-favori="${a.id}" aria-pressed="${oui}" aria-label="${oui ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${esc(a.nom)}">${icone('favoris')}</button>`;
};

const mentionTailles = (tailles) => `${tailles.length > 1 ? 'Tailles' : 'Taille'} ${esc(tailles.join(', '))}`;

const detailCarte = (a) => {
  const n = offresDisponibles(a).length;
  if (!n) return 'Vendu';
  return `${mentionTailles(taillesDe(a))}<br>${pluriel(n, 'boutique')}`;
};

const TAILLES_PHOTO = '(min-width: 1000px) 290px, (min-width: 640px) 33vw, 50vw';

const carte = (a) => `
  <li class="carte${offresDisponibles(a).length ? '' : ' vendu'}">
    <a href="#a-${a.id}">
      <span class="cliche">${photo(a.photos[0], '', TAILLES_PHOTO)}${etiquetteArticle(a)}</span>
      <strong>${esc(a.nom)}</strong>
      <small>${detailCarte(a)}</small>
    </a>
    ${boutonFavori(a)}
  </li>`;

// Chez une boutique, la carte montre le prix et les tailles de cette boutique.
const carteChez = (boutique, taillesPhoto = TAILLES_PHOTO) => (a) => {
  const o = offreDe(a, boutique);
  return `
  <li class="carte${o.stock ? '' : ' vendu'}">
    <a href="#a-${a.id}">
      <span class="cliche">${photo(a.photos[0], '', taillesPhoto)}${etiquette(a.univers, o.prix)}</span>
      <strong>${esc(a.nom)}</strong>
      <small>${o.stock ? mentionTailles(o.tailles) : 'Vendu'}</small>
    </a>
    ${boutonFavori(a)}
  </li>`;
};

// Les articles de la boutique, ceux encore en stock d'abord.
const articlesDe = (boutique) => filtrer(ARTICLES, { boutique })
  .sort((a, b) => (offreDe(b, boutique).stock > 0) - (offreDe(a, boutique).stock > 0));

const grille = (articles) => `<ul class="grille">${articles.map(carte).join('')}</ul>`;

const vide = (titre, texte, lien, libelle) =>
  `<div class="vide"><h2>${titre}</h2><p>${texte}</p><a class="bouton" href="${lien}">${libelle}</a></div>`;

const retour = (lien, libelle) => `<a class="retour" href="${lien}">${icone('retour')}${esc(libelle)}</a>`;

const caseNouveautes = () => `
  <label class="nouveautes"><input type="checkbox" id="nouveautes"${nouveautes ? ' checked' : ''}>
    <span>Je veux recevoir les nouveautés chaque semaine<small>Sur WhatsApp. Enregistrez notre numéro pour les recevoir, et écrivez STOP pour arrêter.</small></span></label>`;

function suivreNouveautes(maj) {
  $('#nouveautes')?.addEventListener('change', (e) => { nouveautes = e.target.checked; maj(); });
}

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
        <p>Choisissez un vêtement, voyez les boutiques de Lomé qui l’ont, et commandez sur WhatsApp. Awouvi fait le lien.</p>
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
      ${grille(ARTICLES.filter((a) => offresDisponibles(a).length).slice(0, 8))}
    </section>

    <section class="bloc">
      <div class="entete"><h2>Les boutiques</h2><a href="#boutiques">Voir leurs vêtements</a></div>
      <ul class="boutiques">${BOUTIQUES.map((b) => {
        const siens = articlesDe(b.id);
        return `<li><a href="#b-${b.id}"><span class="pile">${siens.slice(0, 3).map((a) => photo(a.photos[0], '', '120px')).join('')}</span><span class="enseigne">${logoDe(b)}<span><strong>${esc(b.nom)}</strong><small>${pluriel(siens.length, 'article')}${b.quartier ? ` · ${esc(b.quartier)}` : ''}</small></span></span></a></li>`;
      }).join('')}</ul>
    </section>

    <section class="bloc comment">
      <h2>Awouvi fait le pont</h2>
      <ol>
        <li><strong>Choisissez le vêtement</strong>Sa page montre les boutiques qui l’ont, avec leur prix et leurs tailles.</li>
        <li><strong>Commandez à Awouvi</strong>Le message WhatsApp est déjà écrit, avec la boutique que vous avez choisie.</li>
        <li><strong>On s’occupe de la boutique</strong>Awouvi lui transmet la commande et revient vers vous pour la livraison et le paiement.</li>
      </ol>
    </section>

    <section class="appel">
      <div class="cadre">
        <h2>Vous vendez des vêtements sur TikTok ?</h2>
        <p>Montrez vos articles sur Awouvi. Vos clients les retrouvent même quand la vidéo est passée, et nous vous transmettons leurs commandes.</p>
        <a class="bouton clair" target="_blank" rel="noopener" href="${esc(versAwouvi('Bonjour, je vends des vêtements et je voudrais présenter mes articles sur Awouvi.'))}">${icone('whatsapp')}Proposer ma boutique</a>
        <p class="deja"><a href="${SITE.vendeurs}/">J’ai déjà un code : ouvrir mon espace vendeur</a></p>
      </div>
    </section>`,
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

function blocOffre(a, o) {
  const b = boutiqueDe(o.boutique);
  const unique = o.tailles.length === 1;
  const dispo = o.stock < 1 ? 'Vendu' : o.stock === 1 ? 'Pièce unique' : `${o.stock} pièces`;
  return `
    <li class="offre${o.stock < 1 ? ' epuisee' : ''}">
      <form data-boutique="${o.boutique}">
        <div class="tete-offre">
          <div><h3><a href="#b-${b.id}">${esc(b.nom)}</a></h3><small>${[b.quartier, o.etat, dispo].filter(Boolean).map(esc).join(' · ')}</small></div>
          ${etiquette(a.univers, o.prix)}
        </div>
        ${o.stock < 1 ? '' : `
        <fieldset class="tailles"><legend class="cache">Taille chez ${esc(b.nom)}</legend>
          ${o.tailles.map((t) => `<label class="puce"><input type="radio" name="taille" value="${esc(t)}"${unique ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}
        </fieldset>
        <p class="erreur" role="alert"></p>
        <div class="actions">
          <a class="bouton commander" target="_blank" rel="noopener" href="${esc(versAwouvi(''))}" aria-label="Commander chez ${esc(b.nom)}">${icone('whatsapp')}Commander</a>
          <button class="bouton second" aria-label="Ajouter au panier, ${esc(b.nom)}">Ajouter au panier</button>
        </div>`}
      </form>
    </li>`;
}

function article(id) {
  const a = ARTICLES.find((x) => x.id === id);
  if (!a) return introuvable();
  const autres = ARTICLES.filter((x) => x.id !== a.id && x.univers === a.univers && offresDisponibles(x).length).slice(0, 4);
  const n = offresDisponibles(a).length;
  return {
    titre: a.nom,
    html: `
    <article class="bloc fiche">
      ${retour('#articles', 'Articles')}
      <div class="photos">${(a.photos.length ? a.photos : ['']).map((p, i) => photo(p, i ? `${a.nom}, photo ${i + 1}` : a.nom, '(min-width: 900px) 520px, 100vw', i ? 'loading="lazy"' : '')).join('')}</div>
      <div class="infos">
        <div class="titre">
          <h1>${esc(a.nom)}</h1>
          ${boutonFavori(a)}
          <button class="coeur" type="button" id="partager" aria-label="Partager cet article">${icone('partager')}</button>
        </div>
        <p class="description">${esc(a.texte)}</p>
        ${a.tiktok ? `<a class="lien-video" target="_blank" rel="noopener" href="${esc(a.tiktok)}">${icone('video')}Voir la vidéo TikTok</a>` : ''}
        <h2>${n ? `${pluriel(n, 'boutique')} ${n > 1 ? 'l’ont' : 'l’a'} en stock` : 'Vendu partout'}</h2>
        ${n ? caseNouveautes() : ''}
        <ul class="offres">${offresTriees(a).map((o) => blocOffre(a, o)).join('')}</ul>
        ${n ? '<p class="relais">Votre commande arrive chez Awouvi, qui la transmet à la boutique.</p>' + sansNumero : ''}
        <a class="voir-panier" href="#panier" id="voir-panier" hidden>Voir le panier</a>
      </div>
    </article>
    ${autres.length ? `<section class="bloc"><h2>Aussi en ${esc(universDe(a).nom.toLowerCase())}</h2>${grille(autres)}</section>` : ''}`,
    apres() {
      const tailleDe = (f) => new FormData(f).get('taille');
      const maj = () => {
        for (const f of document.querySelectorAll('.offre form')) {
          const bouton = $('button', f);
          if (!bouton) continue;
          const boutique = f.dataset.boutique;
          const reste = resteEnStock(panier, a, boutique);
          bouton.disabled = !reste;
          bouton.textContent = reste ? 'Ajouter au panier' : 'Dans le panier';
          const taille = tailleDe(f);
          if (taille) {
            const groupes = grouperParBoutique(ajouter([], a, boutique, taille), ARTICLES, BOUTIQUES);
            $('.commander', f).href = versAwouvi(messageCommande(groupes, { ...client, nouveautes }, SITE.nom));
          }
        }
        $('#voir-panier').hidden = !panier.some((l) => l.article === a.id);
      };
      const tailleChoisie = (f) => {
        const taille = tailleDe(f);
        $('.erreur', f).textContent = taille ? '' : 'Choisissez d’abord une taille.';
        return taille;
      };
      const liste = $('.offres');
      liste.addEventListener('submit', (e) => {
        e.preventDefault();
        const taille = tailleChoisie(e.target);
        if (!taille) return;
        changerPanier(ajouter(panier, a, e.target.dataset.boutique, taille));
        signaler('panier', [{ article: a.id }]);
        avertir(`Ajouté au panier, taille ${taille}`);
        maj();
      });
      liste.addEventListener('click', (e) => {
        const lien = e.target.closest('.commander');
        if (!lien) return;
        const f = lien.closest('form');
        const taille = tailleChoisie(f);
        if (!taille) { e.preventDefault(); return; }
        signalerCommande(grouperParBoutique(ajouter([], a, f.dataset.boutique, taille), ARTICLES, BOUTIQUES));
      });
      liste.addEventListener('change', (e) => { $('.erreur', e.target.form).textContent = ''; maj(); });
      $('#partager').addEventListener('click', () => partager(a.nom, `${a.nom}, ${offresDisponibles(a).length > 1 ? 'dès ' : ''}${formatPrix(prixMinimum(a))}`));
      suivreNouveautes(maj);
      maj();
    },
  };
}

async function partager(title, text) {
  const url = location.href;
  try {
    if (navigator.share) return await navigator.share({ title, text, url });
    await navigator.clipboard.writeText(url);
    avertir('Lien copié');
  } catch (e) {
    if (e.name !== 'AbortError') avertir('Le partage n’est pas possible ici');
  }
}

function pageBoutiques() {
  return {
    titre: 'Boutiques',
    html: `
    <section class="bloc">
      <h1>Boutiques</h1>
      ${BOUTIQUES.map((b) => {
        const siens = articlesDe(b.id);
        return `
      <section class="rayon" aria-labelledby="r-${b.id}">
        <div class="entete">
          <div class="enseigne">${logoDe(b)}<div><h2 id="r-${b.id}"><a href="#b-${b.id}">${esc(b.nom)}</a></h2><p>${[b.quartier, b.texte].filter(Boolean).map(esc).join(' · ')}</p></div></div>
          ${siens.length ? `<a href="#b-${b.id}" aria-label="Voir ${siens.length > 1 ? `les ${siens.length} articles` : 'l’article'} de ${esc(b.nom)}">Tout voir (${siens.length})</a>` : ''}
        </div>
        ${siens.length ? `<ul class="rail">${siens.slice(0, 8).map(carteChez(b.id, '220px')).join('')}</ul>` : '<p>Pas encore d’article.</p>'}
      </section>`;
      }).join('')}
    </section>`,
  };
}

function pageBoutique(id) {
  const b = boutiqueDe(id);
  if (!b) return introuvable();
  return {
    titre: b.nom,
    html: `
    <section class="bloc">
      ${retour('#boutiques', 'Boutiques')}
      <div class="titre">${logoDe(b)}<h1>${esc(b.nom)}</h1>
        <button class="coeur" type="button" id="partager" aria-label="Partager cette boutique">${icone('partager')}</button></div>
      <p class="chapeau">${esc(b.texte)}${b.quartier ? ` ${esc(b.quartier)}.` : ''}</p>
      <div class="actions">
        <a class="bouton" target="_blank" rel="noopener" href="${esc(versAwouvi(`Bonjour ${SITE.nom}, j’ai une question sur les articles de « ${b.nom} ».`))}">${icone('whatsapp')}Poser une question à Awouvi</a>
      </div>
      <ul class="grille">${articlesDe(b.id).map(carteChez(b.id)).join('')}</ul>
    </section>`,
    apres() { $('#partager').addEventListener('click', () => partager(b.nom, `${b.nom} sur ${SITE.nom}`)); },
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
  const groupes = grouperParBoutique(panier, ARTICLES, BOUTIQUES);
  if (!groupes.length) {
    return {
      titre: 'Panier',
      html: `<section class="bloc"><h1>Panier</h1>${vide('Votre panier est vide', 'Ajoutez un article et sa taille, puis envoyez la commande sur WhatsApp.', '#articles', 'Voir les articles')}</section>`,
    };
  }
  const lien = () => versAwouvi(messageCommande(groupes, { ...client, nouveautes }, SITE.nom));
  const cle = (l) => `data-article="${l.article.id}" data-boutique="${l.boutique}" data-taille="${esc(l.taille)}"`;
  return {
    titre: 'Panier',
    html: `
    <section class="bloc panier">
      <h1>Panier</h1>
      <p class="chapeau">Une seule commande, envoyée à Awouvi. Nous la transmettons ${groupes.length > 1 ? `aux ${groupes.length} boutiques` : 'à la boutique'}.</p>
      <details class="client"${matchMedia('(min-width: 901px)').matches || client.nom || client.quartier ? ' open' : ''}>
        <summary>Nom et quartier (facultatif)</summary>
        <form id="client">
          <label>Votre nom <input id="c-nom" name="nom" autocomplete="name" value="${esc(client.nom)}"></label>
          <label>Quartier <input id="c-quartier" name="quartier" autocomplete="address-level3" value="${esc(client.quartier)}"></label>
          <label>Précision <textarea id="c-note" name="note" rows="2" placeholder="Couleur, heure, repère…">${esc(client.note)}</textarea></label>
          <small>Ces informations restent sur ce téléphone et sont ajoutées à votre message WhatsApp.</small>
        </form>
      </details>
      <div class="commandes">
        ${groupes.map((g) => `
        <section class="commande">
          <h2>${esc(g.boutique.nom)}</h2>
          <ul>${g.lignes.map((l) => `
            <li>
              <a href="#a-${l.article.id}">${photo(l.article.photos[0], '', '80px')}</a>
              <div><a href="#a-${l.article.id}"><strong>${esc(l.article.nom)}</strong></a><small>Taille ${esc(l.taille)}</small><b>${formatPrix(l.prix * l.quantite)}</b></div>
              <div class="quantite" role="group" aria-label="Quantité : ${esc(l.article.nom)}, taille ${esc(l.taille)}">
                <button type="button" data-action="moins" ${cle(l)} aria-label="${l.quantite === 1 ? 'Retirer' : 'Un de moins'}">${icone('moins')}</button>
                <span>${l.quantite}</span>
                <button type="button" data-action="plus" ${cle(l)} aria-label="Un de plus"${resteEnStock(panier, l.article, l.boutique) ? '' : ' disabled'}>${icone('plus')}</button>
              </div>
            </li>`).join('')}</ul>
        </section>`).join('')}
        <p class="total"><span>Total des articles</span><strong>${formatPrix(totalGroupes(groupes))}</strong></p>
        ${caseNouveautes()}
        <a class="bouton envoyer" id="envoyer" target="_blank" rel="noopener" href="${esc(lien())}">${icone('whatsapp')}Commander sur WhatsApp</a>
        ${sansNumero}
        <button class="discret" type="button" id="vider" hidden>Commande envoyée, vider le panier</button>
      </div>
    </section>`,
    apres() {
      suivreNouveautes(() => { $('#envoyer').href = lien(); });
      $('#client').addEventListener('submit', (e) => e.preventDefault());
      $('#client').addEventListener('input', (e) => {
        client[e.target.name] = e.target.value;
        memoire.ecrire('client', client);
        $('#envoyer').href = lien();
      });
      // On ne sait pas si le message est vraiment parti : c'est le client qui le dit.
      $('#envoyer').addEventListener('click', () => { $('#vider').hidden = false; signalerCommande(groupes); });
      $('#vider').addEventListener('click', () => { changerPanier([]); afficher(); contenu.focus(); });
      $('.commandes').addEventListener('click', (e) => {
        const b = e.target.closest('[data-action]');
        if (!b) return;
        const { action, article: id, boutique, taille } = b.dataset;
        changerPanier(action === 'plus'
          ? ajouter(panier, ARTICLES.find((a) => a.id === id), boutique, taille)
          : enlever(panier, id, boutique, taille));
        const y = scrollY;
        afficher();
        scrollTo(0, y);
        const meme = [...document.querySelectorAll(`[data-action="${action}"]`)]
          .find((x) => x.dataset.article === id && x.dataset.boutique === boutique && x.dataset.taille === taille && !x.disabled);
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
      <p>${SITE.nom} met en relation des acheteurs et des boutiques de vêtements de Lomé, au Togo. Site réalisé par DEKOPI GOLD.</p>
      <h2 id="s-confidentialite">Confidentialité</h2>
      <p>Il n’y a ni compte à créer ni paiement en ligne. Votre nom, votre quartier, le panier et les favoris sont enregistrés sur votre téléphone. Votre nom et votre quartier ne partent que si vous envoyez vous-même le message WhatsApp à Awouvi, qui transmet à la boutique ce qu’il lui faut pour préparer la commande.</p>
      <p>Awouvi compte les visites, les articles vus ou mis au panier, et note les articles des commandes ouvertes sur WhatsApp. Ce journal ne contient ni votre nom, ni votre numéro, ni votre quartier.</p>
      <p>Si vous cochez « Je veux recevoir les nouveautés chaque semaine », votre message le précise et Awouvi garde votre numéro pour vous écrire sur WhatsApp. La case est facultative et n’est jamais cochée d’avance. Pour arrêter et faire effacer votre numéro, écrivez STOP à Awouvi.</p>
      <p>Les boutiques ont un espace à part, ouvert par un code. Awouvi y garde le nom de la boutique, son quartier, sa présentation, ses articles et la liste des changements faits, et un cookie garde le vendeur connecté.</p>
      <p>Pour effacer ce qui est sur votre téléphone, supprimez les données du site dans les réglages de votre navigateur.</p>
      <button class="bouton second" type="button" id="oublier">Effacer mes informations</button>
      <h2 id="s-conditions">Conditions de vente</h2>
      <p>${SITE.nom} est un intermédiaire : les articles sont vendus par les boutiques. Votre commande arrive sur le WhatsApp d’Awouvi, qui la transmet à la boutique choisie. La vente est conclue après confirmation de la disponibilité, de la livraison, du paiement et des conditions de retour dans cette conversation.</p>
      <h2>Photos</h2>
      <p>Les photos de démonstration viennent d’Unsplash : @prince_perry, @tonnnyj, @arlindphotography, @smokthebikini, @helloimnik, @valentinlacoste, @julie_stn, @roger3010, @mohammadsalman et @blueeyeaa.</p>
    </section>`,
    apres() {
      $(`#s-${section}`)?.scrollIntoView();
      $('#oublier').addEventListener('click', () => {
        Object.assign(client, { nom: '', quartier: '', note: '' });
        nouveautes = false;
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
  accueil, articles, boutiques: pageBoutiques, favoris: pageFavoris, panier: pagePanier,
  mentions: () => informations('mentions'),
  confidentialite: () => informations('confidentialite'),
  conditions: () => informations('conditions'),
};

function afficher() {
  const r = location.hash.slice(1) || 'accueil';
  const ecran = r.startsWith('a-') ? article(r.slice(2))
    : r.startsWith('b-') ? pageBoutique(r.slice(2))
    : Object.hasOwn(ecrans, r) ? ecrans[r]() : introuvable();
  contenu.innerHTML = ecran.html;
  document.title = ecran.titre ? `${ecran.titre} · ${SITE.nom}` : `${SITE.nom} : vêtements vintage, stock et lin à Lomé`;
  const actif = r.startsWith('a-') ? 'articles' : r.startsWith('b-') ? 'boutiques' : r;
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
  signalerVue();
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
    // 24 au plus : un vrai catalogue peut en compter des centaines.
    const photos = [...new Set(ARTICLES.map((a) => a.photos[0]).filter(Boolean))].slice(0, 24).map((p) => adressePhoto(p, 480));
    r.active?.postMessage({ garder: photos });
  }).catch(() => { /* pas de hors connexion ici, le reste fonctionne */ });
}

$('#annee').textContent = new Date().getFullYear();
if (SITE.avertissement) { $('#avertissement').textContent = SITE.avertissement; $('#avertissement').hidden = false; }
majConnexion();
// index.html répare l'appli si cette marque manque (voir le script en bas de la page).
document.documentElement.dataset.pret = '1';

// Le dernier catalogue vu s'affiche tout de suite, le nouveau arrive ensuite.
// À la première visite on attend le réseau, 4 secondes au plus.
const copie = memoire.lire('catalogue', null);
const nouveau = lireCatalogue().catch(() => null);
appliquerCatalogue(copie ?? await Promise.race([nouveau, new Promise((ok) => setTimeout(ok, 4000, null))]));
afficher();
// Une visite par ouverture de l'appli, même si la page est rechargée.
try {
  if (!sessionStorage.getItem('awouvi-visite')) { sessionStorage.setItem('awouvi-visite', '1'); signaler('visite'); }
} catch { signaler('visite'); }
signalerVue();
nouveau.then((c) => {
  if (!c || JSON.stringify([c.articles, c.boutiques]) === JSON.stringify([ARTICLES, BOUTIQUES])) return;
  if (!choisirCatalogue(c, null) && ARTICLES === ARTICLES_EXEMPLE) return;
  appliquerCatalogue(c);
  // Sans couper une saisie ou un choix de taille ; sinon l'écran suivant sera à jour.
  if (contenu.contains(document.activeElement) && document.activeElement !== contenu || $('.offre input:checked')) return;
  const y = scrollY;
  afficher();
  scrollTo(0, y);
});
