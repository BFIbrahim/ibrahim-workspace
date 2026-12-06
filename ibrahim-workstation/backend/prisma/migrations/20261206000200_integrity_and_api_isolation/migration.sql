-- These database rules supplement Prisma and future Zod request validation.
-- Prisma schema alone cannot represent these CHECK/partial-index rules.

ALTER TABLE "User" ADD CONSTRAINT "User_email_normalized_check"
  CHECK ("email" = lower(btrim("email")) AND length("email") > 3);

ALTER TABLE "Project"
  ADD CONSTRAINT "Project_progress_check" CHECK ("progress" BETWEEN 0 AND 100),
  ADD CONSTRAINT "Project_dates_check" CHECK ("deadline" IS NULL OR "startDate" IS NULL OR "deadline" >= "startDate");

ALTER TABLE "ProjectUpdate"
  ADD CONSTRAINT "ProjectUpdate_previousProgress_check" CHECK ("previousProgress" IS NULL OR "previousProgress" BETWEEN 0 AND 100),
  ADD CONSTRAINT "ProjectUpdate_newProgress_check" CHECK ("newProgress" IS NULL OR "newProgress" BETWEEN 0 AND 100),
  ADD CONSTRAINT "ProjectUpdate_status_transition_check" CHECK (
    "kind" <> 'STATUS_CHANGED' OR
    ("previousStatus" IS NOT NULL AND "newStatus" IS NOT NULL AND "previousStatus" <> "newStatus")
  );

ALTER TABLE "DailyEvaluation" ADD CONSTRAINT "DailyEvaluation_rating_check"
  CHECK ("rating" IS NULL OR "rating" BETWEEN 1 AND 5);

ALTER TABLE "DailyWorkLog"
  ADD CONSTRAINT "DailyWorkLog_end_time_check" CHECK ("endedAt" IS NULL OR "endedAt" >= "startedAt"),
  ADD CONSTRAINT "DailyWorkLog_status_check" CHECK (("status" = 'ENDED') = ("endedAt" IS NOT NULL));

ALTER TABLE "DailyTask"
  ADD CONSTRAINT "DailyTask_completion_check" CHECK (("status" = 'COMPLETED') = ("completedAt" IS NOT NULL)),
  ADD CONSTRAINT "DailyTask_completion_time_check" CHECK ("completedAt" IS NULL OR "completedAt" >= "createdAt");

ALTER TABLE "DailyTaskCarryForward" ADD CONSTRAINT "DailyTaskCarryForward_different_logs_check"
  CHECK ("fromLogId" <> "toLogId");

ALTER TABLE "ClientCommunication"
  ADD CONSTRAINT "ClientCommunication_resolution_check" CHECK (("status" = 'RESOLVED') = ("resolvedAt" IS NOT NULL)),
  ADD CONSTRAINT "ClientCommunication_resolution_time_check" CHECK ("resolvedAt" IS NULL OR "resolvedAt" >= "occurredAt");

ALTER TABLE "DiscordUpdate"
  ADD CONSTRAINT "DiscordUpdate_sent_state_check" CHECK (("status" = 'SENT') = ("sentAt" IS NOT NULL)),
  ADD CONSTRAINT "DiscordUpdate_sent_time_check" CHECK ("sentAt" IS NULL OR "sentAt" >= "createdAt"),
  ADD CONSTRAINT "DiscordUpdate_uncertain_check" CHECK (NOT "uncertainDelivery" OR "status" <> 'SENT');

ALTER TABLE "DiscordDeliveryAttempt"
  ADD CONSTRAINT "DiscordDeliveryAttempt_number_check" CHECK ("attemptNumber" > 0),
  ADD CONSTRAINT "DiscordDeliveryAttempt_http_check" CHECK ("httpStatus" IS NULL OR "httpStatus" BETWEEN 100 AND 599),
  ADD CONSTRAINT "DiscordDeliveryAttempt_finish_state_check" CHECK (("status" = 'PENDING') = ("finishedAt" IS NULL)),
  ADD CONSTRAINT "DiscordDeliveryAttempt_finish_time_check" CHECK ("finishedAt" IS NULL OR "finishedAt" >= "startedAt"),
  ADD CONSTRAINT "DiscordDeliveryAttempt_sent_http_check" CHECK ("status" <> 'SENT' OR ("httpStatus" IS NOT NULL AND "httpStatus" BETWEEN 200 AND 299)),
  ADD CONSTRAINT "DiscordDeliveryAttempt_uncertain_check" CHECK (NOT "uncertainDelivery" OR "status" <> 'SENT');

-- Retries must atomically claim an attempt before contacting Discord.
CREATE UNIQUE INDEX "DiscordDeliveryAttempt_one_pending_per_update_key"
  ON "DiscordDeliveryAttempt" ("discordUpdateId") WHERE "status" = 'PENDING';

-- The app uses NestJS authorization and direct Prisma connections, not the
-- Supabase Data API. Enable RLS without browser-facing policies and revoke
-- API-role table privileges. The backend must use its own trusted DB role.
DO $$
DECLARE
  table_name text;
  api_role text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'User', 'Developer', 'Project', 'ProjectAssignment',
    'ProjectAssignmentEvent', 'ProjectUpdate', 'DailyEvaluation',
    'DailyWorkLog', 'DailyWorkProject', 'DailyTask', 'DailyTaskCarryForward',
    'ClientCommunication', 'DiscordUpdate', 'DiscordDeliveryAttempt'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      -- These Supabase API roles do not exist on a plain local PostgreSQL DB.
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL ON TABLE %I FROM %I', table_name, api_role);
      END IF;
    END LOOP;
  END LOOP;
END $$;
