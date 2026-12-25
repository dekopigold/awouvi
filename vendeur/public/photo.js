// Réduit une photo sur le téléphone avant l'envoi : quelques centaines de Ko au lieu de plusieurs Mo.
// Le site montre les photos en 4:5, elles sont donc recadrées au centre dans ce format.
const POIDS = { 480: 250000, 960: 900000 };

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

async function version(image, largeur) {
  const l = image.naturalWidth || image.width;
  const h = image.naturalHeight || image.height;
  const hauteur = largeur * 1.25;
  const echelle = Math.max(largeur / l, hauteur / h);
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

export async function reduire(fichier) {
  let image;
  try {
    image = await ouvrir(fichier);
    return { p480: await version(image, 480), p960: await version(image, 960) };
  } catch {
    throw new Error('Ce téléphone ne peut pas lire cette photo. Essayez avec une autre.');
  } finally { image?.close?.(); }
}
