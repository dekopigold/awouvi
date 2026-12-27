import { reduire, reduireLogo } from './photo.js';
import { avecCle } from './classeur.js';

const SITE = 'https://awouvi.pierredegboevi.com/';
const PHOTOS_MAX = 4;
const TAILLES = ['S', 'M', 'L', 'XL', 'XXL', '3XL'];
const UNIVERS = [['vintage', 'Vintage'], ['stock', 'Stock'], ['lin', 'Lin']];
const ETATS = ['Neuf', 'Très bon état', 'Bon état', 'État correct'];

const $ = (s, r = document) => r.querySelector(s);
const contenu = $('#contenu');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icone = (n) => `<svg aria-hidden="true"><use href="#i-${n}"/></svg>`;
const prix = (n) => `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f')}\u00a0F\u00a0CFA`;
const image = (id, l = 480) => `/photos/${id}-${l}`;
const vignette = (a) => (a.photos.length ? image(a.photos[0]) : 'sans-photo.svg');
const nombre = (t) => (/^\d+$/.test(t = String(t).replace(/[\s.\u202f\u00a0]/g, '')) ? Number(t) : NaN);

let moi = null;        // réponse de /api/moi
let donnees = null;    // réponse de /api/gestion
let invitation = null; // code tout juste créé, montré une seule fois

// La page publique d'une boutique : l'adresse à mettre dans une bio ou un statut.
const pageDe = (b) => `${SITE}#b-${b.id}`;
async function copierLien(b, visible) {
  const lien = pageDe(b);
  try { await navigator.clipboard.writeText(lien); } catch { avertir(lien); return; }
  avertir(visible ? 'Lien copié' : 'Lien copié. La page s’ouvrira quand un article sera en ligne sur Awouvi.');
}

// Le logo, à toucher pour en choisir un autre.
const boutonLogo = (b) => `<span class="logo${b.logo ? '' : ' ajout'}">${b.logo ? `<img src="${image(b.logo, 240)}" alt="" width="64" height="64">` : `${icone('photo')}<span>Logo</span>`}<input class="fichiers" type="file" accept="image/*" data-logo aria-label="${b.logo ? 'Changer' : 'Ajouter'} le logo de ${esc(b.nom)}"></span>`;
async function envoyerLogo(champ, chemin) {
  const zone = champ.closest('.logo');
  zone.classList.add('envoi');
  champ.disabled = true;
  try {
    const f = new FormData();
    f.append('p240', await reduireLogo(champ.files[0]));
    return (await api('PUT', chemin, f)).logo;
  } finally { zone.classList.remove('envoi'); champ.disabled = false; champ.value = ''; }
}

let minuterie;
function avertir(texte) {
  const a = $('#avis');
  a.textContent = texte;
  a.classList.add('visible');
  clearTimeout(minuterie);
  minuterie = setTimeout(() => a.classList.remove('visible'), 3200);
}

async function api(methode, chemin, corps) {
  const formulaire = corps instanceof FormData;
  let r;
  try {
    r = await fetch(`/api/${chemin}`, {
      method: methode,
      headers: corps && !formulaire ? { 'content-type': 'application/json' } : {},
      body: corps && (formulaire ? corps : JSON.stringify(corps)),
    });
  } catch { throw new Error('Pas de connexion. Vérifiez votre réseau, puis réessayez.'); }
  const d = await r.json().catch(() => ({ erreur: 'Un problème est survenu. Réessayez dans un instant.' }));
  if (r.ok) return d;
  if (r.status === 401 && chemin !== 'connexion' && moi) { moi = null; donnees = null; afficher(); }
  throw Object.assign(new Error(d.erreur), { statut: r.status });
}

// Bloque le bouton pendant l'envoi et montre l'erreur à côté.
async function envoyer(bouton, faire, zone) {
  if (bouton.disabled) return;
  bouton.disabled = true;
  if (zone) zone.textContent = '';
  try { await faire(); } catch (e) {
    if (zone?.isConnected) { zone.textContent = e.message; zone.scrollIntoView({ block: 'nearest' }); } else avertir(e.message);
  } finally { bouton.disabled = false; }
}

// ---------- Connexion ----------
function connexion(message = '') {
  return {
    titre: 'Connexion',
    html: `
    <h1>Votre boutique sur Awouvi</h1>
    <p class="doux">Ajoutez vos photos, vos prix et votre stock. Entrez le code reçu d’Awouvi sur WhatsApp.</p>
    <form class="formulaire" id="connexion">
      <div class="champ code"><label for="code">Votre code</label>
        <input id="code" name="code" autocomplete="current-password" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX" required></div>
      <p class="erreur" role="alert">${esc(message)}</p>
      <button class="bouton large">Entrer</button>
    </form>
    <p class="note">Pas encore de code ? <a href="https://wa.me/22891512041?text=${encodeURIComponent('Bonjour, je voudrais un code pour gérer ma boutique sur Awouvi.')}" target="_blank" rel="noopener">Demandez-le à Awouvi sur WhatsApp</a>.</p>`,
    apres() {
      const f = $('#connexion');
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        envoyer($('button', f), () => entrer(f.code.value), $('.erreur', f));
      });
    },
  };
}

async function entrer(code) {
  await api('POST', 'connexion', { code });
  await charger();
  afficher();
}

async function charger() {
  moi = await api('GET', 'moi');
  if (moi.role === 'gestion') donnees = await api('GET', 'gestion');
}

// ---------- Boutique : liste ----------
const NOMS_STATUT = { 'en-ligne': 'En ligne', attente: 'En attente d’Awouvi', 'a-corriger': 'À corriger' };
const statut = (a) => (a.statut === 'en-ligne' && !a.stock ? '<span class="statut">Vendu</span>' : `<span class="statut ${a.statut}">${NOMS_STATUT[a.statut]}</span>`);

const compteurStock = (a) => `
  <div class="compteur" role="group" aria-label="Stock : ${esc(a.nom)}">
    <button type="button" data-stock="-1" data-id="${a.id}" aria-label="Un de moins"${a.stock ? '' : ' disabled'}>${icone('moins')}</button>
    <output>${a.stock}</output>
    <button type="button" data-stock="1" data-id="${a.id}" aria-label="Un de plus">${icone('plus')}</button>
  </div>`;

const ligneArticle = (a) => `
  <li class="${a.stock ? '' : 'epuise'}" data-ligne="${a.id}">
    <a class="vue" href="#article-${a.id}" tabindex="-1" aria-hidden="true"><img src="${vignette(a)}" alt="" width="84" height="105" loading="lazy"></a>
    <div>
      <h3><a href="#article-${a.id}">${esc(a.nom)}</a></h3>
      <small>${esc(a.tailles.join(', '))}</small><br>${statut(a)}
      ${a.motif ? `<p class="motif">${esc(a.motif)}</p>` : ''}
      <div class="ligne"><span class="prix">${prix(a.prix)}</span>${compteurStock(a)}</div>
    </div>
  </li>`;

function mesArticles() {
  const liste = moi.articles;
  return {
    titre: 'Mes articles',
    html: `
    <div class="entete"><h1>${esc(moi.boutique.nom)}</h1>${liste.length ? `<a class="bouton" href="#nouveau">${icone('plus')}Ajouter un article</a>` : ''}</div>
    ${liste.length && !moi.ouvert ? '<p class="note">Awouvi prépare l’ouverture. Vos articles apparaîtront sur le site dès que le catalogue sera ouvert.</p>' : ''}
    ${liste.length ? `<ul class="articles">${liste.map(ligneArticle).join('')}</ul>` : `
    <div class="vide"><h2>Ajoutez votre premier article</h2><p>Une photo, un prix, les tailles et le nombre de pièces. Cela prend une minute.</p><a class="bouton" href="#nouveau">${icone('plus')}Ajouter un article</a></div>`}`,
    apres() { $('.articles')?.addEventListener('click', changerStock); },
  };
}

// Plusieurs touches de suite : l'affichage suit le doigt, un seul envoi part à la fin.
const attentes = new Map();
function changerStock(e) {
  const b = e.target.closest('[data-stock]');
  if (!b) return;
  const a = moi.articles.find((x) => x.id === b.dataset.id);
  const attente = attentes.get(a.id) ?? { avant: a.stock };
  a.stock = Math.min(999, Math.max(0, a.stock + Number(b.dataset.stock)));
  const maj = () => {
    const l = $(`[data-ligne="${a.id}"]`);
    if (!l) return;
    $('output', l).textContent = a.stock;
    $('[data-stock="-1"]', l).disabled = !a.stock;
    l.classList.toggle('epuise', !a.stock);
    $('.statut', l).outerHTML = statut(a);
  };
  maj();
  clearTimeout(attente.minuterie);
  attente.minuterie = setTimeout(async () => {
    attentes.delete(a.id);
    try { await api('PATCH', `articles/${a.id}`, { stock: a.stock }); avertir(a.stock ? `Stock enregistré : ${a.stock}` : 'Marqué comme vendu'); } catch (err) {
      a.stock = attente.avant;
      maj();
      avertir(err.message);
    }
  }, 700);
  attentes.set(a.id, attente);
}

// ---------- Boutique : fiche ----------
function ficheArticle(id) {
  const a = id ? moi.articles.find((x) => x.id === id) : { nom: '', univers: '', texte: '', etat: '', prix: '', tailles: [], stock: 1, photos: [] };
  if (!a) return mesArticles();
  const autres = a.tailles.filter((t) => !TAILLES.includes(t));
  // Une photo : { id } une fois arrivée, { apercu, envoi } pendant l'envoi.
  let photos = a.photos.map((p) => ({ id: p }));
  return {
    titre: id ? a.nom : 'Nouvel article',
    html: `
    <a class="retour" href="#">${icone('retour')}Mes articles</a>
    <h1>${id ? 'Modifier l’article' : 'Nouvel article'}</h1>
    ${a.motif ? `<p class="note motif">À corriger : ${esc(a.motif)}</p>` : ''}
    <form class="formulaire" id="fiche" novalidate>
      <div class="champ"><label for="fichiers">Photos (facultatif)</label>
        <ul class="photos" id="photos"></ul>
        <small>${PHOTOS_MAX} photos au plus. La première est celle qu’on voit dans la liste. Sans photo, une image «\u00a0Photo à venir\u00a0» s’affiche. Vous pourrez en ajouter plus tard.</small></div>
      <div class="champ"><label for="nom">Nom de l’article</label><input id="nom" name="nom" maxlength="60" value="${esc(a.nom)}" placeholder="Chemise en lin blanc"></div>
      <fieldset class="champ"><legend>Catégorie</legend><div class="puces">${UNIVERS.map(([v, n]) => `<label class="puce"><input type="radio" name="univers" value="${v}"${a.univers === v ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
      <div class="champ"><label for="prix">Prix</label><div class="montant"><input id="prix" name="prix" inputmode="numeric" autocomplete="off" value="${a.prix}" placeholder="10000"><span>F CFA</span></div></div>
      <fieldset class="champ"><legend>Tailles disponibles</legend>
        <div class="puces">${TAILLES.map((t) => `<label class="puce"><input type="checkbox" name="taille" value="${t}"${a.tailles.includes(t) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <label class="champ"><small>Autres tailles ou pointures, séparées par une virgule</small><input name="autres" autocomplete="off" value="${esc(autres.join(', '))}" placeholder="40, 42"></label></fieldset>
      <div class="champ"><label for="stock">Nombre de pièces</label>
        <div class="compteur"><button type="button" data-pas="-1" aria-label="Une de moins">${icone('moins')}</button><input id="stock" name="stock" inputmode="numeric" autocomplete="off" value="${a.stock}"><button type="button" data-pas="1" aria-label="Une de plus">${icone('plus')}</button></div></div>
      <div class="champ"><label for="etat">État (facultatif)</label><select id="etat" name="etat"><option value="">Ne pas préciser</option>${ETATS.map((t) => `<option${a.etat === t ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="champ"><label for="texte">Description (facultatif)</label><textarea id="texte" name="texte" rows="3" maxlength="300" placeholder="Matière, coupe, couleur, petit défaut…">${esc(a.texte)}</textarea></div>
      <p class="erreur" role="alert"></p>
      <button class="bouton large" id="enregistrer">${id ? 'Enregistrer' : moi.validation ? 'Envoyer à Awouvi' : 'Publier'}</button>
      ${moi.validation ? `<small>${id ? 'Prix, tailles et stock changent tout de suite. Si vous changez la photo, le nom, la catégorie, l’état ou la description, Awouvi relit l’article avant de le remettre en ligne.' : 'Awouvi relit l’article, puis le met en ligne.'}</small>` : ''}
      ${id ? '<button class="discret danger" type="button" id="supprimer">Supprimer cet article</button>' : ''}
    </form>`,
    apres() {
      const f = $('#fiche');
      const erreur = $('.erreur', f);
      const zone = $('#photos');
      const dessiner = () => {
        zone.innerHTML = photos.map((p, i) => `<li class="${p.id ? '' : 'envoi'}"><img src="${p.apercu ?? image(p.id)}" alt="Photo ${i + 1}"><button type="button" data-oter="${i}" aria-label="Retirer la photo ${i + 1}">${icone('croix')}</button></li>`).join('')
          + (photos.length < PHOTOS_MAX ? `<li class="ajout">${icone('photo')}<span>${photos.length ? 'Ajouter' : 'Ajouter des photos'}</span><input class="fichiers" type="file" id="fichiers" accept="image/*" multiple aria-label="Ajouter des photos"></li>` : '');
      };
      zone.addEventListener('change', (e) => {
        erreur.textContent = '';
        for (const fichier of [...e.target.files].slice(0, PHOTOS_MAX - photos.length)) {
          const p = { apercu: URL.createObjectURL(fichier) };
          p.envoi = envoyerPhoto(fichier).then((idPhoto) => { p.id = idPhoto; }, (err) => {
            photos = photos.filter((x) => x !== p);
            erreur.textContent = err.message;
          }).finally(dessiner);
          photos.push(p);
        }
        dessiner();
      });
      zone.addEventListener('click', (e) => {
        const b = e.target.closest('[data-oter]');
        if (b) { photos.splice(Number(b.dataset.oter), 1); dessiner(); }
      });
      dessiner();
      f.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pas]');
        if (b) f.stock.value = Math.min(999, Math.max(0, (nombre(f.stock.value) || 0) + Number(b.dataset.pas)));
      });
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        envoyer($('#enregistrer'), async () => {
          await Promise.all(photos.map((p) => p.envoi));
          if (erreur.textContent) throw new Error(erreur.textContent);
          const d = new FormData(f);
          const corps = {
            nom: d.get('nom'), univers: d.get('univers'), texte: d.get('texte'), etat: d.get('etat'),
            prix: nombre(d.get('prix')), stock: nombre(d.get('stock')),
            tailles: [...d.getAll('taille'), ...d.get('autres').split(/[,;]/)],
            photos: photos.map((p) => p.id),
          };
          const r = await api(id ? 'PUT' : 'POST', id ? `articles/${id}` : 'articles', corps);
          moi.articles = id ? moi.articles.map((x) => (x.id === id ? r : x)) : [r, ...moi.articles];
          aller('');
          avertir(r.statut === 'attente' ? 'Envoyé, Awouvi va le relire' : 'Enregistré');
        }, erreur);
      });
      // Deux touches pour supprimer, sans fenêtre à fermer.
      $('#supprimer')?.addEventListener('click', (e) => {
        const b = e.target;
        if (!b.dataset.sur) { b.dataset.sur = '1'; b.textContent = 'Toucher encore pour supprimer définitivement'; return; }
        envoyer(b, async () => {
          await api('DELETE', `articles/${id}`);
          moi.articles = moi.articles.filter((x) => x.id !== id);
          aller('');
          avertir('Article supprimé');
        }, erreur);
      });
    },
  };
}

async function envoyerPhoto(fichier) {
  const { p480, p960 } = await reduire(fichier);
  const f = new FormData();
  f.append('p480', p480);
  f.append('p960', p960);
  return (await api('POST', 'photos', f)).id;
}

function maBoutique() {
  const b = moi.boutique;
  const publiee = moi.ouvert && moi.articles.some((a) => a.statut === 'en-ligne');
  return {
    titre: 'Ma boutique',
    html: `
    <h1>Ma boutique</h1>
    <div class="identite" id="identite">${boutonLogo(b)}<div><strong>Logo de la boutique</strong><small>${b.logo ? 'Touchez l’image pour la changer.' : 'Il s’affiche sur votre page Awouvi. Sans logo, on y voit un dessin de boutique.'}</small>
      ${b.logo ? '<button class="discret danger" type="button" id="oter-logo">Retirer le logo</button>' : ''}</div></div>
    <form class="formulaire" id="boutique">
      <div class="champ"><label for="quartier">Quartier</label><input id="quartier" name="quartier" maxlength="40" value="${esc(b.quartier)}" placeholder="Adidogomé"></div>
      <div class="champ"><label for="texte">Présentation</label><textarea id="texte" name="texte" rows="3" maxlength="160" placeholder="Ce que vous vendez, en une phrase">${esc(b.texte)}</textarea></div>
      <p class="erreur" role="alert"></p>
      <button class="bouton large">Enregistrer</button>
    </form>
    <section class="bloc"><h2>Le lien de ma boutique</h2>
      <p class="doux">Mettez-le dans votre bio TikTok et vos statuts : vos clients arrivent directement sur vos articles.</p>
      <div class="lien"><input id="lien" readonly value="${esc(pageDe(b))}" aria-label="Lien de ma boutique"><button class="bouton" type="button" id="copier-lien">${icone('lien')}Copier</button></div>
      <p class="note">${publiee ? `<a href="${esc(pageDe(b))}" target="_blank" rel="noopener">Voir ma page sur Awouvi</a>` : 'Votre page s’ouvrira dès qu’un de vos articles sera en ligne sur Awouvi.'}</p></section>
    <p class="bloc"><button class="discret" type="button" id="sortir">Se déconnecter</button></p>`,
    apres() {
      const f = $('#boutique');
      // On ne redessine que cette zone : le texte en cours de saisie reste.
      const changer = async (faire, dit) => {
        try { b.logo = await faire(); } catch (err) { avertir(err.message); return; }
        const neuf = document.createElement('template');
        neuf.innerHTML = maBoutique().html;
        $('#identite').replaceWith($('#identite', neuf.content));
        brancher();
        avertir(dit);
      };
      const brancher = () => {
        $('[data-logo]').addEventListener('change', (e) => { if (e.target.files.length) changer(() => envoyerLogo(e.target, 'logo'), 'Logo enregistré'); });
        $('#oter-logo')?.addEventListener('click', () => changer(async () => (await api('DELETE', 'logo')).logo, 'Logo retiré'));
      };
      brancher();
      $('#lien').addEventListener('focus', (e) => e.target.select());
      $('#copier-lien').addEventListener('click', () => copierLien(b, publiee));
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        envoyer($('button', f), async () => {
          const d = Object.fromEntries(new FormData(f));
          await api('PUT', 'boutique', d);
          Object.assign(moi.boutique, d);
          avertir('Enregistré');
        }, $('.erreur', f));
      });
      preparerSortie();
    },
  };
}

function preparerSortie() {
  $('#sortir').addEventListener('click', (e) => envoyer(e.target, async () => {
    await api('POST', 'deconnexion', {});
    moi = null; donnees = null; invitation = null;
    aller('');
  }));
}

// ---------- Gestion Awouvi ----------
const boutiqueDe = (id) => donnees.boutiques.find((b) => b.id === id);
// Le site ne montre une boutique que si elle est active, avec un article en ligne et le catalogue ouvert.
const estPublique = (b) => donnees.reglages.ouvert && b.active && donnees.articles.some((a) => a.boutique === b.id && a.statut === 'en-ligne');
const recharger = async () => { donnees = await api('GET', 'gestion'); afficher(); };

const aRelire = (a) => `
  <li class="relire">
    <div class="bande">${a.photos.map((p, i) => `<img src="${image(p, 960)}" alt="${esc(a.nom)}, photo ${i + 1}" loading="lazy">`).join('') || `<img src="${vignette(a)}" alt="Photo à venir">`}</div>
    <div><h3>${esc(a.nom)}</h3>
      <p><span class="prix">${prix(a.prix)}</span> · ${esc(a.tailles.join(', '))} · ${a.stock} en stock</p>
      <small>${[boutiqueDe(a.boutique).nom, UNIVERS.find(([v]) => v === a.univers)[1], a.etat].filter(Boolean).map(esc).join(' · ')}</small>
      ${a.texte ? `<p>${esc(a.texte)}</p>` : ''}</div>
    <form data-id="${a.id}" data-modifie="${a.modifie}">
      <div class="actions"><button class="bouton" type="button" data-publier>Mettre en ligne</button><button class="bouton second" type="button" data-corriger>Demander une correction</button></div>
      <div class="champ" hidden><label for="m-${a.id}">Que doit corriger le vendeur ?</label><input id="m-${a.id}" name="motif" maxlength="200" placeholder="La photo est floue"><button class="bouton">Envoyer</button></div>
      <p class="erreur" role="alert"></p>
    </form>
  </li>`;

function relecture() {
  const attente = donnees.articles.filter((a) => a.statut === 'attente').sort((a, b) => a.modifie - b.modifie);
  const reste = donnees.articles.filter((a) => a.statut !== 'attente');
  return {
    titre: 'Articles',
    html: `
    <h1>Articles à relire${attente.length ? ` (${attente.length})` : ''}</h1>
    ${attente.length ? `<ul>${attente.map(aRelire).join('')}</ul>` : `<div class="vide"><p>${donnees.boutiques.length ? 'Rien à relire pour l’instant.' : 'Commencez par créer une boutique, puis envoyez son code au vendeur.'}</p>${donnees.boutiques.length ? '' : '<a class="bouton" href="#boutiques">Créer une boutique</a>'}</div>`}
    ${reste.length ? `<section class="bloc"><h2>Les autres articles</h2><ul class="articles">${reste.map((a) => `
      <li class="${a.stock ? '' : 'epuise'}"><span class="vue"><img src="${vignette(a)}" alt="" width="84" height="105" loading="lazy"></span>
        <div><h3>${esc(a.nom)}</h3><small>${esc(boutiqueDe(a.boutique).nom)}</small><br>${statut(a)}${a.motif ? `<p class="motif">${esc(a.motif)}</p>` : ''}
          <div class="ligne"><span class="prix">${prix(a.prix)}</span><span>${a.stock} en stock</span></div>
          ${a.statut === 'en-ligne' ? `<form data-id="${a.id}" data-modifie="${a.modifie}"><button class="discret danger" type="button" data-corriger>Retirer du site</button><div class="champ" hidden><label for="m-${a.id}">Pourquoi ? Le vendeur verra ce message.</label><input id="m-${a.id}" name="motif" maxlength="200"><button class="bouton">Retirer</button></div><p class="erreur" role="alert"></p></form>` : ''}
        </div></li>`).join('')}</ul></section>` : ''}`,
    apres() {
      contenu.querySelectorAll('form[data-id]').forEach((f) => {
        const juger = (bouton, corps, dit) => envoyer(bouton, async () => {
          await api('PATCH', `gestion/articles/${f.dataset.id}`, { ...corps, modifie: Number(f.dataset.modifie) });
          await recharger();
          avertir(dit);
        }, $('.erreur', f));
        $('[data-publier]', f)?.addEventListener('click', (e) => juger(e.target, { statut: 'en-ligne' }, 'Article mis en ligne'));
        $('[data-corriger]', f).addEventListener('click', () => { $('.champ', f).hidden = false; f.motif.focus(); });
        f.addEventListener('submit', (e) => { e.preventDefault(); juger($('.champ .bouton', f), { statut: 'a-corriger', motif: f.motif.value }, 'Message laissé au vendeur'); });
      });
    },
  };
}

const messageInvitation = ({ nom, code }) => `Bonjour, voici l’espace de « ${nom} » sur Awouvi. Vous y ajoutez vos photos, vos prix et votre stock.

Touchez ce lien pour entrer :
${location.origin}/#code=${code}

Votre code : ${code}
Gardez-le pour vous : il ouvre votre boutique.`;

function gestionBoutiques() {
  return {
    titre: 'Boutiques',
    html: `
    <h1>Boutiques</h1>
    ${invitation ? `<section class="invitation" aria-labelledby="t-inv"><h2 id="t-inv">Code de ${esc(invitation.nom)}</h2>
      <p class="doux">Envoyez ce message au vendeur maintenant : le code ne sera plus affiché ensuite.</p>
      <textarea id="message" rows="9" readonly aria-label="Message pour le vendeur">${esc(messageInvitation(invitation))}</textarea>
      <div class="actions"><a class="bouton" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(messageInvitation(invitation))}">Envoyer sur WhatsApp</a><button class="bouton second" type="button" id="copier">Copier</button></div></section>` : ''}
    ${donnees.boutiques.length ? `<ul class="boutiques">${donnees.boutiques.map((b) => {
      const n = donnees.articles.filter((a) => a.boutique === b.id).length;
      return `<li data-id="${b.id}">${boutonLogo(b)}<div class="qui"><h3>${esc(b.nom)}</h3><small>${[b.quartier, `${n} article${n > 1 ? 's' : ''}`, b.active ? '' : 'en pause, cachée du site'].filter(Boolean).map(esc).join(' · ')}</small></div>
        <button class="rond" type="button" data-lien aria-label="Copier le lien de la page de ${esc(b.nom)}" title="Copier le lien de la page">${icone('lien')}</button>
        <div class="boutons"><button class="discret" type="button" data-code>Nouveau code</button><button class="discret" type="button" data-pause>${b.active ? 'Mettre en pause' : 'Réactiver'}</button>${b.logo ? '<button class="discret" type="button" data-oter-logo>Retirer le logo</button>' : ''}</div></li>`;
    }).join('')}</ul>` : ''}
    <section class="bloc"><h2>Créer une boutique</h2>
      <form class="formulaire" id="creer">
        <div class="champ"><label for="nom">Nom</label><input id="nom" name="nom" maxlength="40" required autocomplete="off"></div>
        <div class="champ"><label for="quartier">Quartier (facultatif)</label><input id="quartier" name="quartier" maxlength="40" autocomplete="off"></div>
        <p class="erreur" role="alert"></p>
        <button class="bouton large">Créer et obtenir le code</button>
      </form></section>`,
    apres() {
      const montrer = async (inv) => { invitation = inv; await recharger(); scrollTo(0, 0); };
      $('#creer').addEventListener('submit', (e) => {
        e.preventDefault();
        const f = e.target;
        envoyer($('.bouton', f), async () => montrer(await api('POST', 'gestion/boutiques', Object.fromEntries(new FormData(f)))), $('.erreur', f));
      });
      $('#copier')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText($('#message').value); avertir('Message copié'); } catch { $('#message').select(); }
      });
      $('.boutiques')?.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const boutique = boutiqueDe(b.closest('li').dataset.id);
        if ('lien' in b.dataset) copierLien(boutique, estPublique(boutique));
        else if ('oterLogo' in b.dataset) {
          envoyer(b, async () => { await api('DELETE', `gestion/boutiques/${boutique.id}/logo`); await recharger(); avertir('Logo retiré'); });
        } else if ('pause' in b.dataset) {
          envoyer(b, async () => { await api('PATCH', `gestion/boutiques/${boutique.id}`, { active: !boutique.active }); await recharger(); });
        } else if (!b.dataset.sur) {
          b.dataset.sur = '1';
          b.textContent = 'Toucher encore : l’ancien code ne marchera plus';
        } else {
          envoyer(b, async () => montrer({ nom: boutique.nom, ...await api('POST', `gestion/boutiques/${boutique.id}/code`, {}) }));
        }
      });
      $('.boutiques')?.addEventListener('change', async (e) => {
        if (!e.target.files?.length) return;
        try {
          await envoyerLogo(e.target, `gestion/boutiques/${e.target.closest('li').dataset.id}/logo`);
          await recharger();
          avertir('Logo enregistré');
        } catch (err) { avertir(err.message); }
      });
    },
  };
}

function reglages() {
  const r = donnees.reglages;
  const n = donnees.articles.filter((a) => a.statut === 'en-ligne' && boutiqueDe(a.boutique).active).length;
  return {
    titre: 'Réglages',
    html: `
    <h1>Réglages</h1>
    <label class="interrupteur"><input type="checkbox" name="ouvert"${r.ouvert ? ' checked' : ''}><span><strong>Montrer les vrais articles sur Awouvi</strong>
      <small>${n} article${n > 1 ? 's' : ''} prêt${n > 1 ? 's' : ''}. Dès qu’il y en a un, les articles d’exemple et le bandeau « Version de démonstration » disparaissent du site.</small></span></label>
    <label class="interrupteur"><input type="checkbox" name="validation"${r.validation ? ' checked' : ''}><span><strong>Relire les articles avant leur mise en ligne</strong>
      <small>Sans relecture, ce que le vendeur ajoute est public tout de suite. Les prix et le stock ne sont jamais relus.</small></span></label>
    <section class="bloc"><h2>Classeur Excel</h2>
      <p class="doux">Visites, articles vus, paniers, commandes et changements des boutiques. Sur ordinateur, il se met à jour à l’ouverture, puis toutes les 30 minutes.</p>
      <button class="bouton" type="button" id="classeur">Télécharger le classeur</button>
      <p class="note">Gardez-le pour vous : il donne accès au journal d’Awouvi.${donnees.classeur ? ' Un nouveau téléchargement coupe le classeur précédent.' : ''}</p>
      <p class="erreur" role="alert"></p></section>
    <p class="bloc"><button class="discret" type="button" id="sortir">Se déconnecter</button></p>`,
    apres() {
      $('#classeur').addEventListener('click', (e) => {
        const b = e.target;
        if (donnees.classeur && !b.dataset.sur) { b.dataset.sur = '1'; b.textContent = 'Toucher encore : l’ancien classeur ne marchera plus'; return; }
        envoyer(b, async () => {
          // Le modèle d'abord : s'il n'arrive pas, l'ancien classeur continue de marcher.
          const modele = await fetch('classeur-modele.xlsx').catch(() => null);
          if (!modele?.ok) throw new Error('Pas de connexion. Vérifiez votre réseau, puis réessayez.');
          const octets = new Uint8Array(await modele.arrayBuffer());
          const { cle } = await api('POST', 'gestion/classeur', {});
          const lien = document.createElement('a');
          lien.href = URL.createObjectURL(new Blob([avecCle(octets, cle)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
          lien.download = 'Awouvi-activites.xlsx';
          lien.click();
          setTimeout(() => URL.revokeObjectURL(lien.href), 60000);
          donnees.classeur = true;
          afficher();
          avertir('Classeur téléchargé');
        }, $('.erreur', b.parentElement));
      });
      contenu.addEventListener('change', async (e) => {
        const c = e.target;
        if (!c.closest('.interrupteur')) return;
        try { donnees.reglages = await api('PUT', 'gestion/reglages', { [c.name]: c.checked }); avertir('Enregistré'); } catch (err) { c.checked = !c.checked; avertir(err.message); }
      }, { signal: ecranOuvert.signal });
      preparerSortie();
    },
  };
}

// ---------- Navigation ----------
const NAV = {
  boutique: [['', 'Articles'], ['boutique', 'Ma boutique']],
  gestion: [['', 'Articles'], ['boutiques', 'Boutiques'], ['reglages', 'Réglages']],
};
let ecranOuvert = new AbortController();

function afficher(message) {
  ecranOuvert.abort();
  ecranOuvert = new AbortController();
  const r = location.hash.slice(1);
  let ecran;
  if (!moi) ecran = connexion(message);
  else if (moi.role === 'gestion') ecran = { boutiques: gestionBoutiques, reglages }[r]?.() ?? relecture();
  else if (r === 'nouveau') ecran = ficheArticle();
  else if (r.startsWith('article-')) ecran = ficheArticle(r.slice(8));
  else ecran = r === 'boutique' ? maBoutique() : mesArticles();
  $('#nav').innerHTML = moi ? NAV[moi.role].map(([lien, nom]) => `<a href="#${lien}"${lien === r ? ' aria-current="page"' : ''}>${nom}</a>`).join('') : '';
  contenu.innerHTML = ecran.html;
  document.title = `${ecran.titre} · Awouvi, espace vendeur`;
  ecran.apres?.();
}

function aller(lien) {
  if (location.hash.slice(1) === lien) afficher();
  else location.hash = lien;
}

addEventListener('hashchange', () => {
  if (location.hash.startsWith('#code=')) { demarrer(); return; }
  if (location.hash !== '#boutiques') invitation = null;
  afficher();
  scrollTo(0, 0);
  contenu.focus({ preventScroll: true });
});

// Au retour sur l'appli, on reprend l'état du serveur, sans effacer une saisie en cours.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !moi || attentes.size || contenu.querySelector('form')) return;
  try { await charger(); if (!contenu.querySelector('form') && !attentes.size) afficher(); } catch { /* réseau absent : on garde l'écran */ }
});

async function demarrer() {
  const code = location.hash.match(/^#code=([\w-]+)/)?.[1];
  // Le code du lien ne reste ni dans la barre d'adresse ni dans l'historique.
  if (code) history.replaceState(null, '', location.pathname);
  try {
    if (code) await entrer(code);
    else { await charger(); afficher(); }
  } catch (e) { moi = null; afficher(e.statut === 401 && !code ? '' : e.message); }
}
demarrer();
