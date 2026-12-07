ALTER TABLE "Project"
  ADD COLUMN "excludeFromDeveloperFeedback" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "DailyEvaluationRevision" (
  "id" UUID NOT NULL,
  "evaluationId" UUID NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "changedById" UUID NOT NULL,
  "snapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DailyEvaluationRevision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DailyEvaluationRevision_number_check" CHECK ("revisionNumber" > 0),
  CONSTRAINT "DailyEvaluationRevision_evaluationId_fkey"
    FOREIGN KEY ("evaluationId") REFERENCES "DailyEvaluation"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "DailyEvaluationRevision_changedById_fkey"
    FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "DailyEvaluationRevision_evaluationId_revisionNumber_key"
  ON "DailyEvaluationRevision"("evaluationId", "revisionNumber");
CREATE INDEX "DailyEvaluationRevision_changedById_createdAt_idx"
  ON "DailyEvaluationRevision"("changedById", "createdAt");

ALTER TABLE "DailyEvaluationRevision" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      REVOKE ALL ON TABLE "DailyEvaluationRevision" FROM PUBLIC;
      EXECUTE format('REVOKE ALL ON TABLE "DailyEvaluationRevision" FROM %I', api_role);
    END IF;
  END LOOP;
  REVOKE ALL ON TABLE "DailyEvaluationRevision" FROM PUBLIC;
END $$;
