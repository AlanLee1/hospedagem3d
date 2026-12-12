-- S5 · painel do gestor (C4): rascunho do catálogo, histórico de publicações, modelos 3D enviados e
-- configuração do motor de reservas, todos com Row Level Security por tenant (ADR-0003).
-- Idempotente: pode rodar de novo sem erro nem efeito (CREATE ... IF NOT EXISTS, políticas conferidas, GRANT repetível).

CREATE TABLE IF NOT EXISTS resort_drafts (
  tenant_id uuid NOT NULL,
  resort_id uuid PRIMARY KEY,
  catalog json NOT NULL,
  -- Incrementa a cada gravação: a publicação recusa um rascunho que mudou depois da validação.
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS scene_publications (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id uuid NOT NULL,
  resort_id uuid NOT NULL,
  etag text NOT NULL,
  published_at timestamptz NOT NULL,
  -- `sub` do provedor de identidade (id opaco); nunca e-mail.
  published_by text NOT NULL,
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS scene_publications_resort_idx ON scene_publications (resort_id, id DESC);

CREATE TABLE IF NOT EXISTS model_assets (
  tenant_id uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  id uuid PRIMARY KEY,
  file_name text NOT NULL,
  bytes bigint NOT NULL CHECK (bytes > 0),
  format text NOT NULL CHECK (format IN ('glTF-binary', 'glTF')),
  object_key text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('pending', 'ready', 'rejected')),
  node_names json NOT NULL DEFAULT '[]',
  compression json NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS booking_engine_configs (
  tenant_id uuid NOT NULL,
  resort_id uuid PRIMARY KEY,
  provider text NOT NULL CHECK (provider IN ('fake', 'omnibees')),
  settings json NOT NULL DEFAULT '{}',
  -- AES-256-GCM (SECRETS_ENCRYPTION_KEY); a API nunca devolve este campo.
  credentials_sealed text,
  updated_at timestamptz NOT NULL,
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['resort_drafts', 'scene_publications', 'model_assets', 'booking_engine_configs']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = current_schema() AND tablename = t AND policyname = 'tenant_isolation') THEN
      EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())', t);
    END IF;
  END LOOP;
END $$;

-- Privilégios mínimos do papel da aplicação para o painel. Nunca UPDATE em rooms/categories/…:
-- a publicação substitui o catálogo (DELETE + INSERT na mesma transação).
GRANT SELECT, INSERT, UPDATE, DELETE ON resort_drafts TO resort3d_app;
GRANT SELECT, INSERT ON scene_publications TO resort3d_app;
GRANT SELECT, INSERT, UPDATE ON model_assets, booking_engine_configs TO resort3d_app;
GRANT INSERT, DELETE ON buildings, floors, pois, categories, rooms TO resort3d_app;
GRANT INSERT, UPDATE ON exact_room_policies TO resort3d_app;
GRANT UPDATE (name, location, timezone, default_language, languages, scene) ON resorts TO resort3d_app;
GRANT UPDATE (theme) ON tenants TO resort3d_app;
