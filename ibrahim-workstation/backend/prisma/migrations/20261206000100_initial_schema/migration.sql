-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MANAGER', 'MEMBER');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('NO_ACTION_REQUIRED', 'AWAITING_CLIENT', 'ACTION_REQUIRED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ProjectUpdateKind" AS ENUM ('CREATED', 'DETAILS_CHANGED', 'STATUS_CHANGED', 'PROGRESS_CHANGED', 'NOTE', 'ARCHIVED', 'RESTORED');

-- CreateEnum
CREATE TYPE "AssignmentEventKind" AS ENUM ('ASSIGNED', 'UNASSIGNED');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "WorkLogStatus" AS ENUM ('OPEN', 'ENDED');

-- CreateEnum
CREATE TYPE "CommunicationDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "CommunicationStatus" AS ENUM ('NO_ACTION_REQUIRED', 'AWAITING_CLIENT', 'FOLLOW_UP_REQUIRED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "DiscordUpdateKind" AS ENUM ('START_OF_DAY', 'END_OF_DAY');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'MEMBER',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Developer" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "createdById" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(254),
    "contactInformation" TEXT,
    "internalNotes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Developer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "clientName" VARCHAR(200) NOT NULL,
    "websiteUrl" VARCHAR(2048),
    "description" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "startDate" DATE,
    "deadline" DATE,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "lastUpdateAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextAction" TEXT,
    "clientStatus" "ClientStatus" NOT NULL DEFAULT 'NO_ACTION_REQUIRED',
    "internalNotes" TEXT,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectAssignment" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "developerId" UUID NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ProjectAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectAssignmentEvent" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "kind" "AssignmentEventKind" NOT NULL,
    "occurredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectAssignmentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectUpdate" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "kind" "ProjectUpdateKind" NOT NULL,
    "note" TEXT,
    "previousStatus" "ProjectStatus",
    "newStatus" "ProjectStatus",
    "previousProgress" INTEGER,
    "newProgress" INTEGER,
    "changes" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyEvaluation" (
    "id" UUID NOT NULL,
    "developerId" UUID NOT NULL,
    "projectId" UUID,
    "evaluatorId" UUID NOT NULL,
    "evaluationDate" DATE NOT NULL,
    "goodPoints" TEXT,
    "improvementAreas" TEXT,
    "workQuality" TEXT,
    "communicationQuality" TEXT,
    "taskCompletion" TEXT,
    "overallObservation" TEXT NOT NULL,
    "rating" INTEGER,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DailyEvaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyWorkLog" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "workDate" DATE NOT NULL,
    "timeZone" VARCHAR(100) NOT NULL DEFAULT 'Asia/Dhaka',
    "status" "WorkLogStatus" NOT NULL DEFAULT 'OPEN',
    "workPlan" TEXT,
    "pendingClientMessages" TEXT,
    "followUpTasks" TEXT,
    "importantNotes" TEXT,
    "problemsFaced" TEXT,
    "clientCommunicationSummary" TEXT,
    "developerUpdates" TEXT,
    "tomorrowPlan" TEXT,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMPTZ(3),
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DailyWorkLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyWorkProject" (
    "dailyWorkLogId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyWorkProject_pkey" PRIMARY KEY ("dailyWorkLogId","projectId")
);

-- CreateTable
CREATE TABLE "DailyTask" (
    "id" UUID NOT NULL,
    "dailyWorkLogId" UUID NOT NULL,
    "projectId" UUID,
    "developerId" UUID,
    "title" VARCHAR(250) NOT NULL,
    "description" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "priority" "Priority" NOT NULL DEFAULT 'MEDIUM',
    "progressNotes" TEXT,
    "blockedReason" TEXT,
    "dueDate" DATE,
    "completedAt" TIMESTAMPTZ(3),
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DailyTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyTaskCarryForward" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "fromLogId" UUID NOT NULL,
    "toLogId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyTaskCarryForward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientCommunication" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "dailyWorkLogId" UUID,
    "recordedById" UUID NOT NULL,
    "direction" "CommunicationDirection" NOT NULL,
    "channel" VARCHAR(100) NOT NULL,
    "summary" TEXT NOT NULL,
    "status" "CommunicationStatus" NOT NULL DEFAULT 'NO_ACTION_REQUIRED',
    "occurredAt" TIMESTAMPTZ(3) NOT NULL,
    "followUpDate" DATE,
    "resolvedAt" TIMESTAMPTZ(3),
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ClientCommunication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscordUpdate" (
    "id" UUID NOT NULL,
    "dailyWorkLogId" UUID NOT NULL,
    "requestedById" UUID NOT NULL,
    "kind" "DiscordUpdateKind" NOT NULL,
    "content" TEXT NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "sentAt" TIMESTAMPTZ(3),
    "lastAttemptAt" TIMESTAMPTZ(3),
    "errorCode" VARCHAR(100),
    "errorMessage" TEXT,
    "uncertainDelivery" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DiscordUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscordDeliveryAttempt" (
    "id" UUID NOT NULL,
    "discordUpdateId" UUID NOT NULL,
    "requestedById" UUID NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "content" TEXT NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMPTZ(3),
    "httpStatus" INTEGER,
    "discordMessageId" VARCHAR(30),
    "errorCode" VARCHAR(100),
    "errorMessage" TEXT,
    "uncertainDelivery" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DiscordDeliveryAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_isActive_role_idx" ON "User"("isActive", "role");

-- CreateIndex
CREATE UNIQUE INDEX "Developer_userId_key" ON "Developer"("userId");

-- CreateIndex
CREATE INDEX "Developer_isActive_archivedAt_idx" ON "Developer"("isActive", "archivedAt");

-- CreateIndex
CREATE INDEX "Developer_createdById_idx" ON "Developer"("createdById");

-- CreateIndex
CREATE INDEX "Developer_name_idx" ON "Developer"("name");

-- CreateIndex
CREATE INDEX "Project_archivedAt_status_idx" ON "Project"("archivedAt", "status");

-- CreateIndex
CREATE INDEX "Project_priority_deadline_idx" ON "Project"("priority", "deadline");

-- CreateIndex
CREATE INDEX "Project_clientStatus_idx" ON "Project"("clientStatus");

-- CreateIndex
CREATE INDEX "Project_createdById_idx" ON "Project"("createdById");

-- CreateIndex
CREATE INDEX "Project_name_idx" ON "Project"("name");

-- CreateIndex
CREATE INDEX "ProjectAssignment_developerId_isActive_idx" ON "ProjectAssignment"("developerId", "isActive");

-- CreateIndex
CREATE INDEX "ProjectAssignment_projectId_isActive_idx" ON "ProjectAssignment"("projectId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectAssignment_projectId_developerId_key" ON "ProjectAssignment"("projectId", "developerId");

-- CreateIndex
CREATE INDEX "ProjectAssignmentEvent_assignmentId_occurredAt_idx" ON "ProjectAssignmentEvent"("assignmentId", "occurredAt");

-- CreateIndex
CREATE INDEX "ProjectAssignmentEvent_actorId_idx" ON "ProjectAssignmentEvent"("actorId");

-- CreateIndex
CREATE INDEX "ProjectUpdate_projectId_createdAt_idx" ON "ProjectUpdate"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "ProjectUpdate_actorId_idx" ON "ProjectUpdate"("actorId");

-- CreateIndex
CREATE INDEX "ProjectUpdate_kind_createdAt_idx" ON "ProjectUpdate"("kind", "createdAt");

-- CreateIndex
CREATE INDEX "DailyEvaluation_developerId_evaluationDate_idx" ON "DailyEvaluation"("developerId", "evaluationDate");

-- CreateIndex
CREATE INDEX "DailyEvaluation_projectId_evaluationDate_idx" ON "DailyEvaluation"("projectId", "evaluationDate");

-- CreateIndex
CREATE INDEX "DailyEvaluation_evaluatorId_evaluationDate_idx" ON "DailyEvaluation"("evaluatorId", "evaluationDate");

-- CreateIndex
CREATE INDEX "DailyWorkLog_userId_status_idx" ON "DailyWorkLog"("userId", "status");

-- CreateIndex
CREATE INDEX "DailyWorkLog_workDate_idx" ON "DailyWorkLog"("workDate");

-- CreateIndex
CREATE UNIQUE INDEX "DailyWorkLog_userId_workDate_key" ON "DailyWorkLog"("userId", "workDate");

-- CreateIndex
CREATE INDEX "DailyWorkProject_projectId_idx" ON "DailyWorkProject"("projectId");

-- CreateIndex
CREATE INDEX "DailyTask_dailyWorkLogId_status_idx" ON "DailyTask"("dailyWorkLogId", "status");

-- CreateIndex
CREATE INDEX "DailyTask_projectId_status_idx" ON "DailyTask"("projectId", "status");

-- CreateIndex
CREATE INDEX "DailyTask_developerId_status_idx" ON "DailyTask"("developerId", "status");

-- CreateIndex
CREATE INDEX "DailyTask_status_dueDate_idx" ON "DailyTask"("status", "dueDate");

-- CreateIndex
CREATE INDEX "DailyTaskCarryForward_fromLogId_idx" ON "DailyTaskCarryForward"("fromLogId");

-- CreateIndex
CREATE INDEX "DailyTaskCarryForward_toLogId_idx" ON "DailyTaskCarryForward"("toLogId");

-- CreateIndex
CREATE UNIQUE INDEX "DailyTaskCarryForward_taskId_toLogId_key" ON "DailyTaskCarryForward"("taskId", "toLogId");

-- CreateIndex
CREATE INDEX "ClientCommunication_projectId_occurredAt_idx" ON "ClientCommunication"("projectId", "occurredAt");

-- CreateIndex
CREATE INDEX "ClientCommunication_status_followUpDate_idx" ON "ClientCommunication"("status", "followUpDate");

-- CreateIndex
CREATE INDEX "ClientCommunication_dailyWorkLogId_idx" ON "ClientCommunication"("dailyWorkLogId");

-- CreateIndex
CREATE INDEX "ClientCommunication_recordedById_idx" ON "ClientCommunication"("recordedById");

-- CreateIndex
CREATE INDEX "DiscordUpdate_requestedById_idx" ON "DiscordUpdate"("requestedById");

-- CreateIndex
CREATE INDEX "DiscordUpdate_status_createdAt_idx" ON "DiscordUpdate"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DiscordUpdate_dailyWorkLogId_kind_key" ON "DiscordUpdate"("dailyWorkLogId", "kind");

-- CreateIndex
CREATE INDEX "DiscordDeliveryAttempt_requestedById_idx" ON "DiscordDeliveryAttempt"("requestedById");

-- CreateIndex
CREATE INDEX "DiscordDeliveryAttempt_status_startedAt_idx" ON "DiscordDeliveryAttempt"("status", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "DiscordDeliveryAttempt_discordUpdateId_attemptNumber_key" ON "DiscordDeliveryAttempt"("discordUpdateId", "attemptNumber");

-- AddForeignKey
ALTER TABLE "Developer" ADD CONSTRAINT "Developer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Developer" ADD CONSTRAINT "Developer_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAssignment" ADD CONSTRAINT "ProjectAssignment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAssignment" ADD CONSTRAINT "ProjectAssignment_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAssignmentEvent" ADD CONSTRAINT "ProjectAssignmentEvent_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ProjectAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectAssignmentEvent" ADD CONSTRAINT "ProjectAssignmentEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectUpdate" ADD CONSTRAINT "ProjectUpdate_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectUpdate" ADD CONSTRAINT "ProjectUpdate_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyEvaluation" ADD CONSTRAINT "DailyEvaluation_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyEvaluation" ADD CONSTRAINT "DailyEvaluation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyEvaluation" ADD CONSTRAINT "DailyEvaluation_evaluatorId_fkey" FOREIGN KEY ("evaluatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWorkLog" ADD CONSTRAINT "DailyWorkLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWorkProject" ADD CONSTRAINT "DailyWorkProject_dailyWorkLogId_fkey" FOREIGN KEY ("dailyWorkLogId") REFERENCES "DailyWorkLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyWorkProject" ADD CONSTRAINT "DailyWorkProject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyTask" ADD CONSTRAINT "DailyTask_dailyWorkLogId_fkey" FOREIGN KEY ("dailyWorkLogId") REFERENCES "DailyWorkLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyTask" ADD CONSTRAINT "DailyTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyTask" ADD CONSTRAINT "DailyTask_developerId_fkey" FOREIGN KEY ("developerId") REFERENCES "Developer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyTaskCarryForward" ADD CONSTRAINT "DailyTaskCarryForward_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "DailyTask"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyTaskCarryForward" ADD CONSTRAINT "DailyTaskCarryForward_fromLogId_fkey" FOREIGN KEY ("fromLogId") REFERENCES "DailyWorkLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyTaskCarryForward" ADD CONSTRAINT "DailyTaskCarryForward_toLogId_fkey" FOREIGN KEY ("toLogId") REFERENCES "DailyWorkLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientCommunication" ADD CONSTRAINT "ClientCommunication_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientCommunication" ADD CONSTRAINT "ClientCommunication_dailyWorkLogId_fkey" FOREIGN KEY ("dailyWorkLogId") REFERENCES "DailyWorkLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientCommunication" ADD CONSTRAINT "ClientCommunication_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscordUpdate" ADD CONSTRAINT "DiscordUpdate_dailyWorkLogId_fkey" FOREIGN KEY ("dailyWorkLogId") REFERENCES "DailyWorkLog"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscordUpdate" ADD CONSTRAINT "DiscordUpdate_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscordDeliveryAttempt" ADD CONSTRAINT "DiscordDeliveryAttempt_discordUpdateId_fkey" FOREIGN KEY ("discordUpdateId") REFERENCES "DiscordUpdate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DiscordDeliveryAttempt" ADD CONSTRAINT "DiscordDeliveryAttempt_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
