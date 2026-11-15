-- Keep the credential encryption key in Supabase Vault (not in a table).
-- Moves an existing fallback key into Vault unchanged, so stored passwords stay readable.
do $$
declare k text;
begin
  if exists (select 1 from pg_proc where proname = 'create_secret' and pronamespace::regnamespace::text = 'vault') then
    if not exists (select 1 from vault.secrets where name = 'spetion_credential_key') then
      select value into k from private.app_secrets where name = 'credential_key';
      perform vault.create_secret(coalesce(k, encode(extensions.gen_random_bytes(32), 'hex')), 'spetion_credential_key',
                                  'Encrypts passwords issued by the school');
    end if;
    delete from private.app_secrets where name = 'credential_key';
  end if;
end $$;
