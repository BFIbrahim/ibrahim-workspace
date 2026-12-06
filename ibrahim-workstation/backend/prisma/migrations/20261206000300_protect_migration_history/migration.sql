-- Prisma creates this metadata table outside the generated domain schema.
-- Restrict Data API access while retaining normal migration-owner access.
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE "_prisma_migrations" FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
