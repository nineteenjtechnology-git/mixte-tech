// Deux implémentations de la même interface : Supabase (production) et démonstration (données locales).
export async function createApi(cfg) {
  if (cfg.mode === 'supabase') return (await import('./supabase.js')).createApi(cfg);
  return (await import('./demo.js')).createApi(cfg);
}
