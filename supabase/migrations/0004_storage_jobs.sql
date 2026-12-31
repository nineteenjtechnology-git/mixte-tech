-- Mixte-Tech : stockage des documents (dépôt privé) et tâches planifiées.

-- Dépôt privé : aucun lien public, types limités (PDF, JPEG, PNG), taille maximale à fixer
-- (5 Mo ici ; à aligner avec "maxUploadMb" dans site/config.js).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Un administrateur ne lit un fichier que muni d'un ticket de 5 minutes créé par open_document()
-- (qui écrit dans le journal d'audit) : l'accès n'échappe donc jamais à la trace.
create function app.has_document_grant(p_name text) returns boolean language sql stable
security definer set search_path = public, app as $$
  select app.has_role('registration_manager', 'admin', 'super_admin')
     and exists (select 1 from public.document_access_grants g
                 where g.storage_path = p_name and g.admin_id = auth.uid() and g.expires_at > now()) $$;

-- Dépôt : dans son propre dossier, et seulement pour une équipe sélectionnée.
create policy documents_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text
              and app.is_selected(auth.uid()));
create policy documents_read_own on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy documents_read_granted on storage.objects for select to authenticated
  using (bucket_id = 'documents' and app.has_document_grant(name));
-- Remplacement possible tant que le document n'est pas validé.
create policy documents_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text
         and not exists (select 1 from public.documents d where d.storage_path = name and d.status = 'validated'));
-- Suppression des documents échus par l'administration (voir due_documents / confirm_document_purge).
create policy documents_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and app.has_role('admin', 'super_admin'));

-- Soumission automatique à l'expiration : toutes les minutes (pg_cron, à activer dans le tableau
-- de bord Supabase si l'extension n'est pas disponible). La soumission de secours rattrape de toute
-- façon avant le calcul des notes et à la publication.
do $$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron indisponible : activez-le dans Database > Extensions puis rejouez ce bloc.';
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mixte-auto-submit', '* * * * *', 'select app.auto_submit_expired()');
  end if;
end $$;
