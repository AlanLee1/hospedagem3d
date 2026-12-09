-- Catalog, tenancy and analytics with Row Level Security by tenant (ADR-0003).
-- The API runs every query as resort3d_app (SET LOCAL ROLE), which never bypasses RLS,
-- even when the login user in DATABASE_URL is a superuser (local compose).
DO $$ BEGIN
  CREATE ROLE resort3d_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL;
END $$;
GRANT resort3d_app TO CURRENT_USER;

CREATE TABLE tenants (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  status text NOT NULL CHECK (status IN ('active', 'suspended')),
  hosts text[] NOT NULL,
  theme json NOT NULL
);

-- json (not jsonb) keeps key order, so manifests and their ETags match the published examples.
CREATE TABLE resorts (
  id uuid PRIMARY KEY,
  tenant_id uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  location json NOT NULL,
  timezone text NOT NULL,
  default_language text NOT NULL,
  languages text[] NOT NULL,
  currency text NOT NULL,
  scene json NOT NULL,
  UNIQUE (tenant_id, id)
);

CREATE TABLE buildings (
  tenant_id uuid NOT NULL,
  resort_id uuid NOT NULL,
  id text NOT NULL,
  position integer NOT NULL,
  label text NOT NULL,
  node_name text,
  PRIMARY KEY (resort_id, id),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE floors (
  tenant_id uuid NOT NULL,
  resort_id uuid NOT NULL,
  building_id text NOT NULL,
  id text NOT NULL,
  position integer NOT NULL,
  level integer NOT NULL CHECK (level >= 0),
  plan2d_url text NOT NULL,
  PRIMARY KEY (resort_id, id),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (resort_id, building_id) REFERENCES buildings (resort_id, id) ON DELETE CASCADE
);

CREATE TABLE pois (
  tenant_id uuid NOT NULL,
  resort_id uuid NOT NULL,
  id text NOT NULL,
  position integer NOT NULL,
  type text NOT NULL,
  label json NOT NULL,
  node_name text NOT NULL,
  viewpoint json NOT NULL,
  PRIMARY KEY (resort_id, id),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE categories (
  tenant_id uuid NOT NULL,
  resort_id uuid NOT NULL,
  id uuid PRIMARY KEY,
  position integer NOT NULL,
  code text NOT NULL,
  name json NOT NULL,
  description json NOT NULL,
  area_m2 double precision NOT NULL,
  view text NOT NULL,
  max_adults integer NOT NULL,
  max_children integer NOT NULL,
  max_guests integer NOT NULL,
  board_types text[] NOT NULL,
  accessible boolean NOT NULL,
  UNIQUE (resort_id, id),
  UNIQUE (resort_id, code),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE rooms (
  tenant_id uuid NOT NULL,
  resort_id uuid NOT NULL,
  id uuid PRIMARY KEY,
  position integer NOT NULL,
  number text NOT NULL,
  category_id uuid NOT NULL,
  floor_id text NOT NULL,
  view text NOT NULL,
  accessible boolean NOT NULL,
  pet_friendly boolean NOT NULL,
  node_name text,
  plan2d_shape_id text,
  walking_minutes json NOT NULL,
  UNIQUE (resort_id, number),
  UNIQUE (resort_id, node_name),
  UNIQUE (resort_id, plan2d_shape_id),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE,
  FOREIGN KEY (resort_id, category_id) REFERENCES categories (resort_id, id),
  FOREIGN KEY (resort_id, floor_id) REFERENCES floors (resort_id, id)
);

CREATE TABLE exact_room_policies (
  tenant_id uuid NOT NULL,
  resort_id uuid PRIMARY KEY,
  active boolean NOT NULL,
  fee_amount integer CHECK (fee_amount >= 0),
  fee_currency text,
  CHECK (NOT active OR (fee_amount IS NOT NULL AND fee_currency IS NOT NULL)),
  FOREIGN KEY (tenant_id, resort_id) REFERENCES resorts (tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE analytics_events (
  tenant_id uuid NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  name text NOT NULL,
  occurred_at timestamptz NOT NULL,
  session_id uuid NOT NULL,
  properties json NOT NULL,
  PRIMARY KEY (tenant_id, event_id)
);

-- Without app.tenant_id the predicate is NULL, so no row is visible or writable.
CREATE FUNCTION current_tenant_id() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

-- tenants is not FORCEd: the owner must read it inside the SECURITY DEFINER resolvers below.
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tenants USING (id = current_tenant_id()) WITH CHECK (id = current_tenant_id());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['resorts', 'buildings', 'floors', 'pois', 'categories', 'rooms', 'exact_room_policies', 'analytics_events']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())', t);
  END LOOP;
END $$;

GRANT SELECT ON tenants, resorts, buildings, floors, pois, categories, rooms, exact_room_policies, schema_migrations TO resort3d_app;
GRANT SELECT, INSERT ON analytics_events TO resort3d_app;

-- The only cross-tenant reads: finding out which tenant a public slug or host belongs to.
CREATE FUNCTION resolve_tenant_by_slug(p_slug text) RETURNS SETOF tenants
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT * FROM tenants WHERE slug = p_slug $$;
CREATE FUNCTION resolve_tenant_by_host(p_host text) RETURNS SETOF tenants
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public
  AS $$ SELECT * FROM tenants WHERE p_host = ANY (hosts) $$;
REVOKE ALL ON FUNCTION resolve_tenant_by_slug(text), resolve_tenant_by_host(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION resolve_tenant_by_slug(text), resolve_tenant_by_host(text) TO resort3d_app;
