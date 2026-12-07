CREATE TABLE "WorkspaceSettings" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "timeZone" VARCHAR(100) NOT NULL DEFAULT 'Asia/Dhaka',
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkspaceSettings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkspaceSettings_singleton_check" CHECK ("id" = 1)
);

INSERT INTO "WorkspaceSettings" ("id") VALUES (1);

ALTER TABLE "WorkspaceSettings" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  api_role text;
BEGIN
  REVOKE ALL ON TABLE "WorkspaceSettings" FROM PUBLIC;
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE "WorkspaceSettings" FROM %I', api_role);
    END IF;
  END LOOP;
END $$;
