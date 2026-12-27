// Met la clé d'accès dans le modèle Excel, sans bibliothèque.
// Le modèle est un zip sans compression ; sa requête Power Query est un second zip, écrit en
// base64 (UTF-16) dans customXml/item1.xml. La clé remplace un texte de même longueur :
// aucune taille ne bouge, seules les sommes de contrôle sont refaites.
export const CLE_VIDE = 'CLE-CLE-CLE-CLE-CLE-CLE-CLE-CLE-'; // 32 signes, comme la clé
const REQUETE = 'customXml/item1.xml';
const SECTION = 'Formulas/Section1.m';

const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c >>> 0;
});
const somme = (o) => {
  let c = ~0;
  for (const x of o) c = (c >>> 8) ^ TABLE[(c ^ x) & 255];
  return ~c >>> 0;
};

// Change sur place le contenu d'un fichier du zip.
function changerFichier(zip, nom, changer) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let fin = zip.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n > 0; n--) {
    const longueurNom = v.getUint16(p + 28, true);
    if (new TextDecoder().decode(zip.subarray(p + 46, p + 46 + longueurNom)) === nom) {
      const local = v.getUint32(p + 42, true);
      const debut = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const contenu = zip.subarray(debut, debut + v.getUint32(p + 24, true));
      changer(contenu);
      const s = somme(contenu);
      v.setUint32(p + 16, s, true);
      v.setUint32(local + 14, s, true);
      return;
    }
    p += 46 + longueurNom + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  throw new Error('Le modèle du classeur est abîmé.');
}

export function avecCle(modele, cle) {
  if (cle.length !== CLE_VIDE.length) throw new Error('Clé inattendue.');
  const xlsx = modele.slice();
  changerFichier(xlsx, REQUETE, (xml) => {
    const t = new TextDecoder('utf-16le', { ignoreBOM: true }).decode(xml);
    const debut = t.indexOf('>', t.indexOf('<DataMashup')) + 1;
    const base64 = t.slice(debut, t.indexOf('<', debut));
    const requete = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const taille = new DataView(requete.buffer).getUint32(4, true);
    changerFichier(requete.subarray(8, 8 + taille), SECTION, (m) => {
      const i = new TextDecoder('latin1').decode(m).indexOf(CLE_VIDE);
      if (i < 0) throw new Error('Le modèle du classeur est abîmé.');
      m.set(new TextEncoder().encode(cle), i);
    });
    let brut = '';
    for (const o of requete) brut += String.fromCharCode(o);
    const neuf = btoa(brut);
    for (let i = 0; i < neuf.length; i++) xml[(debut + i) * 2] = neuf.charCodeAt(i);
  });
  return xlsx;
}
