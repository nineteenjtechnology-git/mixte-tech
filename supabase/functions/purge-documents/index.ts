// Suppression automatique des justificatifs échus (Plan de sécurité, section 7) : fichiers du dépôt privé, fiches, puis trace dans le journal.
// Déploiement : supabase functions deploy purge-documents --no-verify-jwt
// Secrets : supabase secrets set CRON_SECRET=<longue valeur aléatoire>   (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par la plateforme)
// Planification : voir docs/DEPLOIEMENT.md (pg_cron + pg_net), ou bouton « Supprimer les documents échus » dans l'administration.
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const today = new Date().toISOString().slice(0, 10);
  const { data: due, error } = await sb.from('documents').select('id, storage_path').lte('delete_after', today);
  if (error) return new Response(error.message, { status: 500 });
  if (!due?.length) return Response.json({ purged: 0 });
  const rm = await sb.storage.from('documents').remove(due.map((d) => d.storage_path));
  if (rm.error) return new Response(rm.error.message, { status: 500 });
  const del = await sb.from('documents').delete().in('id', due.map((d) => d.id));
  if (del.error) return new Response(del.error.message, { status: 500 });
  await sb.from('audit_log').insert({ actor_label: 'Tâche planifiée', actor_role: 'system', action: 'document.purge', entity: 'documents', meta: { count: due.length } });
  return Response.json({ purged: due.length });
});
