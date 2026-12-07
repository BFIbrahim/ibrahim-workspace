import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

test("initial migrations enforce integrity, history references, and API isolation", async (t) => {
  const db = new PGlite();
  try {
    // Test the Supabase-specific privilege branch as well as plain PostgreSQL.
    await db.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
    // Prisma CLI creates its metadata table before executing migration files.
    await db.exec('CREATE TABLE "_prisma_migrations" (id text PRIMARY KEY);');
    for (const migration of ["20261206000100_initial_schema", "20261206000200_integrity_and_api_isolation", "20261206000300_protect_migration_history", "20261206000400_auth_sessions_and_limits", "20261206000500_performance_feedback_history", "20261207000100_workspace_settings"]) {
      await db.exec(await readFile(new URL(`../prisma/migrations/${migration}/migration.sql`, import.meta.url), "utf8"));
    }
    const userId = randomUUID(), developerId = randomUUID(), projectId = randomUUID();
    const logId = randomUUID(), nextLogId = randomUUID(), taskId = randomUUID(), updateId = randomUUID();
    await db.query('INSERT INTO "User" (id,name,email,"passwordHash","updatedAt") VALUES ($1,\'Test account\',\'test@example.invalid\',\'test-only-hash\',now())', [userId]);
    await db.query('INSERT INTO "Developer" (id,name,"createdById","updatedAt") VALUES ($1,\'Test developer\',$2,now())', [developerId,userId]);
    await db.query('INSERT INTO "Project" (id,name,"clientName","createdById","updatedAt") VALUES ($1,\'Test project\',\'Test client\',$2,now())', [projectId,userId]);
    const projectOptOut = await db.query('SELECT "excludeFromDeveloperFeedback" FROM "Project" WHERE id=$1', [projectId]);
    assert.equal(projectOptOut.rows[0].excludeFromDeveloperFeedback, false);
    await db.query('INSERT INTO "DailyWorkLog" (id,"userId","workDate","updatedAt") VALUES ($1,$2,\'2026-12-06\',now()),($3,$2,\'2026-12-07\',now())', [logId,userId,nextLogId]);
    await db.query('INSERT INTO "DailyTask" (id,"dailyWorkLogId",title,"updatedAt") VALUES ($1,$2,\'Test task\',now())', [taskId,logId]);
    await db.query('INSERT INTO "DiscordUpdate" (id,"dailyWorkLogId","requestedById",kind,content,"updatedAt") VALUES ($1,$2,$3,\'START_OF_DAY\',\'Test preview snapshot\',now())', [updateId,logId,userId]);
    const workspaceSettings = await db.query('SELECT id,"timeZone" FROM "WorkspaceSettings"');
    assert.deepEqual(workspaceSettings.rows, [{ id: 1, timeZone: "Asia/Dhaka" }]);

    async function rejectsWithCode(sql, parameters, code) {
      const acceptedCodes = Array.isArray(code) ? code : [code];
      await assert.rejects(db.query(sql, parameters), error => acceptedCodes.includes(error.code));
    }

    await t.test("progress, rating, dates and completion states reject invalid records", async () => {
      await rejectsWithCode('UPDATE "Project" SET progress=101 WHERE id=$1',[projectId],"23514");
      await rejectsWithCode('UPDATE "Project" SET "startDate"=\'2026-12-07\',deadline=\'2026-12-06\' WHERE id=$1',[projectId],"23514");
      await rejectsWithCode('INSERT INTO "DailyEvaluation" (id,"developerId","evaluatorId","evaluationDate","overallObservation",rating,"updatedAt") VALUES ($1,$2,$3,\'2026-12-06\',\'Written observation\',6,now())',[randomUUID(),developerId,userId],"23514");
      const evaluationId = randomUUID();
      await db.query('INSERT INTO "DailyEvaluation" (id,"developerId","evaluatorId","evaluationDate","overallObservation","updatedAt") VALUES ($1,$2,$3,\'2026-12-06\',\'Written observation\',now())',[evaluationId,developerId,userId]);
      const snapshot = JSON.stringify({ overallObservation: "Previous written observation" });
      await db.query('INSERT INTO "DailyEvaluationRevision" (id,"evaluationId","revisionNumber","changedById",snapshot) VALUES ($1,$2,1,$3,$4::jsonb)',[randomUUID(),evaluationId,userId,snapshot]);
      await rejectsWithCode('INSERT INTO "DailyEvaluationRevision" (id,"evaluationId","revisionNumber","changedById",snapshot) VALUES ($1,$2,1,$3,$4::jsonb)',[randomUUID(),evaluationId,userId,snapshot],"23505");
      await rejectsWithCode('INSERT INTO "DailyEvaluationRevision" (id,"evaluationId","revisionNumber","changedById",snapshot) VALUES ($1,$2,0,$3,$4::jsonb)',[randomUUID(),evaluationId,userId,snapshot],"23514");
      await rejectsWithCode('UPDATE "DailyTask" SET status=\'COMPLETED\' WHERE id=$1',[taskId],"23514");
      await rejectsWithCode('UPDATE "DailyWorkLog" SET status=\'ENDED\' WHERE id=$1',[logId],"23514");
      await rejectsWithCode('UPDATE "DiscordUpdate" SET status=\'SENT\' WHERE id=$1',[updateId],"23514");
    });

    await t.test("assignment/workday/carry-forward uniqueness and history references hold", async () => {
      await rejectsWithCode('INSERT INTO "WorkspaceSettings" (id) VALUES (2)', [], "23514");
      await db.query('INSERT INTO "ProjectAssignment" (id,"projectId","developerId","updatedAt") VALUES ($1,$2,$3,now())',[randomUUID(),projectId,developerId]);
      await rejectsWithCode('INSERT INTO "ProjectAssignment" (id,"projectId","developerId","updatedAt") VALUES ($1,$2,$3,now())',[randomUUID(),projectId,developerId],"23505");
      await rejectsWithCode('INSERT INTO "DailyWorkLog" (id,"userId","workDate","updatedAt") VALUES ($1,$2,\'2026-12-06\',now())',[randomUUID(),userId],"23505");
      await rejectsWithCode('INSERT INTO "DailyTaskCarryForward" (id,"taskId","fromLogId","toLogId") VALUES ($1,$2,$3,$3)',[randomUUID(),taskId,logId],"23514");
      await db.query('INSERT INTO "DailyTaskCarryForward" (id,"taskId","fromLogId","toLogId") VALUES ($1,$2,$3,$4)',[randomUUID(),taskId,logId,nextLogId]);
      await rejectsWithCode('INSERT INTO "DailyTaskCarryForward" (id,"taskId","fromLogId","toLogId") VALUES ($1,$2,$3,$4)',[randomUUID(),taskId,logId,nextLogId],"23505");
      // PostgreSQL releases distinguish RESTRICT from other FK violations.
      await rejectsWithCode('DELETE FROM "DailyWorkLog" WHERE id=$1',[logId],["23503","23001"]);
      await rejectsWithCode('DELETE FROM "Project" WHERE id=$1',[projectId],["23503","23001"]);
      await db.query('UPDATE "DailyWorkLog" SET status=\'ENDED\',"endedAt"=now() WHERE id=$1',[logId]);
      const original = await db.query('SELECT "dailyWorkLogId",status FROM "DailyTask" WHERE id=$1',[taskId]);
      assert.equal(original.rows[0].dailyWorkLogId,logId);
      assert.equal(original.rows[0].status,"NOT_STARTED");
    });

    await t.test("Discord claims prevent simultaneous pending attempts and allow a later retry", async () => {
      const attemptId = randomUUID();
      await db.query('INSERT INTO "DiscordDeliveryAttempt" (id,"discordUpdateId","requestedById","attemptNumber",content) VALUES ($1,$2,$3,1,\'Test snapshot\')',[attemptId,updateId,userId]);
      await rejectsWithCode('INSERT INTO "DiscordDeliveryAttempt" (id,"discordUpdateId","requestedById","attemptNumber",content) VALUES ($1,$2,$3,2,\'Test retry\')',[randomUUID(),updateId,userId],"23505");
      await db.query('UPDATE "DiscordDeliveryAttempt" SET status=\'FAILED\',"finishedAt"=now() WHERE id=$1',[attemptId]);
      await db.query('INSERT INTO "DiscordDeliveryAttempt" (id,"discordUpdateId","requestedById","attemptNumber",content) VALUES ($1,$2,$3,2,\'Test retry\')',[randomUUID(),updateId,userId]);
    });

    await t.test("all domain tables enable RLS and browser roles cannot read password hashes", async () => {
      const tables = await db.query("SELECT relname,relrowsecurity FROM pg_class JOIN pg_namespace n ON n.oid=relnamespace WHERE n.nspname='public' AND relkind='r'");
      assert.equal(tables.rows.length,19);
      assert.ok(tables.rows.every(row=>row.relrowsecurity));
      for (const role of ["anon","authenticated"]) {
        const access = await db.query("SELECT has_table_privilege($1, '\"User\"', 'SELECT') AS allowed",[role]);
        assert.equal(access.rows[0].allowed,false);
        const historyAccess = await db.query("SELECT has_table_privilege($1, '\"_prisma_migrations\"', 'SELECT') AS allowed",[role]);
        assert.equal(historyAccess.rows[0].allowed,false);
      }
    });
  } finally {
    await db.close();
  }
});
