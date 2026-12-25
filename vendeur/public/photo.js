// Réduit une photo sur le téléphone avant l'envoi : quelques centaines de Ko au lieu de plusieurs Mo.
// Le site montre les photos en 4:5, elles sont donc recadrées au centre dans ce format.
// Un logo garde toute son image, dans un carré blanc.
const POIDS = { 240: 100000, 480: 250000, 960: 900000 };

async function ouvrir(fichier) {
  try { return await createImageBitmap(fichier, { imageOrientation: 'from-image' }); } catch { /* ancien téléphone */ }
  const url = URL.createObjectURL(fichier);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally { URL.revokeObjectURL(url); }
}

const encoder = (toile, type, qualite) => new Promise((ok) => toile.toBlob(ok, type, qualite));

async function version(image, largeur, { rapport = 1.25, cadrer = Math.max } = {}) {
  const l = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const hauteur = largeur * rapport;
  const echelle = cadrer(largeur / l, hauteur / h);
  const toile = document.createElement('canvas');
  toile.width = largeur;
  toile.height = hauteur;
  const ctx = toile.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, largeur, hauteur);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, (largeur - l * echelle) / 2, (hauteur - h * echelle) / 2, l * echelle, h * echelle);
  for (const qualite of [0.8, 0.65, 0.5]) {
    // Safari ne sait pas écrire le WebP et rend un PNG : on passe alors au JPEG.
    let b = await encoder(toile, 'image/webp', qualite);
    if (b?.type !== 'image/webp') b = await encoder(toile, 'image/jpeg', qualite);
    if (b && b.size <= POIDS[largeur]) return b;
  }
  throw new Error('trop lourde');
}

async function lire(fichier, faire) {
  let image;
  try {
    image = await ouvrir(fichier);
    return await faire(image);
  } catch {
    throw new Error('Ce téléphone ne peut pas lire cette photo. Essayez avec une autre.');
  } finally { image?.close?.(); }
}

export const reduire = (fichier) => lire(fichier, async (i) => ({ p480: await version(i, 480), p960: await version(i, 960) }));
export const reduireLogo = (fichier) => lire(fichier, (i) => version(i, 240, { rapport: 1, cadrer: Math.min }));
