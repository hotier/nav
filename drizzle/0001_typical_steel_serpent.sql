CREATE TABLE "AuditLog" (
	"id" text PRIMARY KEY NOT NULL,
	"operatorId" text,
	"operatorName" text,
	"action" text NOT NULL,
	"entityType" text NOT NULL,
	"entityId" text,
	"entityLabel" text,
	"details" text,
	"ip" text,
	"userAgent" text,
	"createdAt" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "AuditLog_operatorId_idx" ON "AuditLog" USING btree ("operatorId");--> statement-breakpoint
CREATE INDEX "AuditLog_entityType_idx" ON "AuditLog" USING btree ("entityType");--> statement-breakpoint
CREATE INDEX "AuditLog_action_idx" ON "AuditLog" USING btree ("action");