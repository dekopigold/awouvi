-- Base D1 « awouvi-vendeurs ». Peut être relancé sans rien effacer.
CREATE TABLE IF NOT EXISTS boutiques (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  quartier TEXT NOT NULL DEFAULT '',
  texte TEXT NOT NULL DEFAULT '',
  logo TEXT NOT NULL DEFAULT '',         -- identifiant dans photos, vide sans logo
  code_empreinte TEXT NOT NULL UNIQUE,   -- le code lui-même n'est jamais gardé
  active INTEGER NOT NULL DEFAULT 1,
  creee INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  jeton_empreinte TEXT PRIMARY KEY,
  boutique TEXT REFERENCES boutiques(id) ON DELETE CASCADE,  -- NULL : gestion Awouvi
  code_empreinte TEXT NOT NULL,          -- changer le code ferme les sessions
  expire INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  boutique TEXT NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
  nom TEXT NOT NULL,
  univers TEXT NOT NULL,
  texte TEXT NOT NULL,
  etat TEXT NOT NULL,
  prix INTEGER NOT NULL,
  tailles TEXT NOT NULL,                 -- liste JSON
  stock INTEGER NOT NULL,
  photos TEXT NOT NULL,                  -- liste JSON d'identifiants
  statut TEXT NOT NULL,                  -- attente, en-ligne ou a-corriger
  motif TEXT NOT NULL DEFAULT '',
  cree INTEGER NOT NULL,
  modifie INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS articles_boutique ON articles (boutique);
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  boutique TEXT NOT NULL REFERENCES boutiques(id) ON DELETE CASCADE,
  creee INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS photos_boutique ON photos (boutique);
CREATE TABLE IF NOT EXISTS reglages (cle TEXT PRIMARY KEY, valeur INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS essais (ip TEXT PRIMARY KEY, nombre INTEGER NOT NULL, depuis INTEGER NOT NULL);
-- Journal lu par le classeur Excel d'Awouvi. Rien sur le client : ni nom, ni numéro, ni quartier.
-- Visites, articles vus et ajouts au panier : une ligne par jour, dont le nombre augmente.
CREATE TABLE IF NOT EXISTS journal (
  id TEXT PRIMARY KEY,
  quand INTEGER NOT NULL,
  auteur TEXT NOT NULL,                  -- Client, Vendeur ou Awouvi
  activite TEXT NOT NULL,
  boutique TEXT NOT NULL DEFAULT '',     -- noms gardés tels qu'ils étaient ce jour-là
  article TEXT NOT NULL DEFAULT '',
  taille TEXT NOT NULL DEFAULT '',
  nombre INTEGER NOT NULL DEFAULT 1,
  montant INTEGER,                       -- F CFA, pour les commandes
  commande TEXT NOT NULL DEFAULT '',     -- K7P2M-1, K7P2M-2 : les lignes d'une même commande
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS journal_quand ON journal (quand);
CREATE TABLE IF NOT EXISTS acces (nom TEXT PRIMARY KEY, empreinte TEXT NOT NULL, cree INTEGER NOT NULL);
