// D1 et KV en mémoire, juste ce que le serveur utilise.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function fauxD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const prepare = (sql, valeurs = []) => ({
    bind: (...v) => prepare(sql, v),
    first: async () => sqlite.prepare(sql).get(...valeurs) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...valeurs) }),
    run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...valeurs).changes) } }),
  });
  return { sqlite, prepare: (sql) => prepare(sql), batch: async (l) => { for (const r of l) await r.run(); } };
}

export function fauxKV() {
  const m = new Map();
  return {
    m,
    put: async (cle, value, { metadata }) => { m.set(cle, { value, metadata }); },
    getWithMetadata: async (cle) => m.get(cle) ?? { value: null, metadata: null },
    delete: async (cle) => { m.delete(cle); },
  };
}
