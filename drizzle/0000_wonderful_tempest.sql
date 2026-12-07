CREATE TYPE "public"."asset_status" AS ENUM('ACTIVE', 'MAINTENANCE', 'RETIRED');--> statement-breakpoint
CREATE TYPE "public"."client_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."comment_visibility" AS ENUM('PUBLIC', 'INTERNAL');--> statement-breakpoint
CREATE TYPE "public"."contract_period_type" AS ENUM('MONTHLY');--> statement-breakpoint
CREATE TYPE "public"."contract_status" AS ENUM('DRAFT', 'ACTIVE', 'EXPIRED', 'INACTIVE');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('TICKET_ASSIGNED', 'TICKET_STATUS_CHANGED', 'CONTRACT_THRESHOLD_REACHED', 'SLA_AT_RISK', 'SLA_BREACHED');--> statement-breakpoint
CREATE TYPE "public"."tenant_status" AS ENUM('ACTIVE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."ticket_category" AS ENUM('HARDWARE', 'SOFTWARE', 'NETWORK', 'EMAIL', 'ACCESS', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."ticket_priority" AS ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('NEW', 'OPEN', 'IN_PROGRESS', 'PENDING_CLIENT', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."time_entry_approval_status" AS ENUM('AUTO_APPROVED');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN', 'CLIENT_REQUESTER');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'INACTIVE');--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"asset_type" varchar(80) NOT NULL,
	"manufacturer" varchar(100),
	"model" varchar(100),
	"serial_number" varchar(120),
	"assigned_user" varchar(120),
	"status" "asset_status" DEFAULT 'ACTIVE' NOT NULL,
	"notes" text,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_assets_id_tenant_client" UNIQUE("id","tenant_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"actor_id" uuid,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(50) NOT NULL,
	"entity_id" uuid NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "client_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(255),
	"phone" varchar(40),
	"job_title" varchar(100),
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_client_contacts_id_tenant" UNIQUE("id","tenant_id"),
	CONSTRAINT "uq_client_contacts_id_tenant_client" UNIQUE("id","tenant_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"contact_email" varchar(255),
	"contact_phone" varchar(40),
	"address" text,
	"internal_note" text,
	"status" "client_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_clients_id_tenant" UNIQUE("id","tenant_id")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" varchar(160) NOT NULL,
	"message" text NOT NULL,
	"entity_type" varchar(50),
	"entity_id" uuid,
	"dedupe_key" varchar(120),
	"read_at" timestamp (6) with time zone,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "service_contracts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"name" varchar(150) NOT NULL,
	"status" "contract_status" DEFAULT 'ACTIVE' NOT NULL,
	"period_type" "contract_period_type" DEFAULT 'MONTHLY' NOT NULL,
	"included_minutes" integer NOT NULL,
	"warning_threshold_percent" integer DEFAULT 80 NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"notes" text,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_service_contracts_id_tenant" UNIQUE("id","tenant_id"),
	CONSTRAINT "uq_service_contracts_id_tenant_client" UNIQUE("id","tenant_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"sid" varchar(128) PRIMARY KEY NOT NULL,
	"sess" jsonb NOT NULL,
	"expire" timestamp (6) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sla_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"priority" "ticket_priority" NOT NULL,
	"response_minutes" integer NOT NULL,
	"resolution_minutes" integer NOT NULL,
	"at_risk_percent" integer DEFAULT 80 NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(150) NOT NULL,
	"slug" varchar(80) NOT NULL,
	"ticket_prefix" varchar(10) DEFAULT 'TKT' NOT NULL,
	"ticket_sequence" integer DEFAULT 0 NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"status" "tenant_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenants_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "ticket_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"visibility" "comment_visibility" DEFAULT 'PUBLIC' NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ticket_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"field" varchar(64) NOT NULL,
	"old_value" text,
	"new_value" text,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"created_by_id" uuid NOT NULL,
	"requester_user_id" uuid,
	"requester_contact_id" uuid,
	"assignee_id" uuid,
	"contract_id" uuid,
	"reference" varchar(32) NOT NULL,
	"subject" varchar(200) NOT NULL,
	"description" text NOT NULL,
	"category" "ticket_category" DEFAULT 'OTHER' NOT NULL,
	"priority" "ticket_priority" DEFAULT 'MEDIUM' NOT NULL,
	"status" "ticket_status" DEFAULT 'NEW' NOT NULL,
	"resolution_summary" text,
	"sla_response_minutes" integer,
	"sla_resolution_minutes" integer,
	"sla_at_risk_percent" integer DEFAULT 80 NOT NULL,
	"response_due_at" timestamp (6) with time zone,
	"resolution_due_at" timestamp (6) with time zone,
	"first_responded_at" timestamp (6) with time zone,
	"resolved_at" timestamp (6) with time zone,
	"closed_at" timestamp (6) with time zone,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uq_tickets_id_tenant" UNIQUE("id","tenant_id"),
	CONSTRAINT "uq_tickets_id_tenant_client" UNIQUE("id","tenant_id","client_id")
);
--> statement-breakpoint
CREATE TABLE "time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid NOT NULL,
	"ticket_id" uuid NOT NULL,
	"technician_id" uuid NOT NULL,
	"contract_id" uuid,
	"work_date" date NOT NULL,
	"duration_minutes" integer NOT NULL,
	"description" text NOT NULL,
	"billable" boolean DEFAULT true NOT NULL,
	"contract_eligible" boolean DEFAULT true NOT NULL,
	"approval_status" time_entry_approval_status DEFAULT 'AUTO_APPROVED' NOT NULL,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"client_id" uuid,
	"firebase_uid" varchar(128),
	"name" varchar(120) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"role" "user_role" NOT NULL,
	"status" "user_status" DEFAULT 'ACTIVE' NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"last_login_at" timestamp (6) with time zone,
	"created_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (6) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_firebase_uid_unique" UNIQUE("firebase_uid"),
	CONSTRAINT "uq_users_id_tenant" UNIQUE("id","tenant_id")
);
--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "fk_assets_client_tenant" FOREIGN KEY ("client_id","tenant_id") REFERENCES "public"."clients"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "fk_audit_logs_actor_tenant" FOREIGN KEY ("actor_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_contacts" ADD CONSTRAINT "client_contacts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_contacts" ADD CONSTRAINT "fk_client_contacts_client_tenant" FOREIGN KEY ("client_id","tenant_id") REFERENCES "public"."clients"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "fk_notifications_user_tenant" FOREIGN KEY ("user_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_contracts" ADD CONSTRAINT "service_contracts_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "service_contracts" ADD CONSTRAINT "fk_service_contracts_client_tenant" FOREIGN KEY ("client_id","tenant_id") REFERENCES "public"."clients"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sla_policies" ADD CONSTRAINT "sla_policies_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_comments" ADD CONSTRAINT "ticket_comments_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_comments" ADD CONSTRAINT "fk_ticket_comments_ticket_tenant" FOREIGN KEY ("ticket_id","tenant_id") REFERENCES "public"."tickets"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_comments" ADD CONSTRAINT "fk_ticket_comments_author_tenant" FOREIGN KEY ("author_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_history" ADD CONSTRAINT "ticket_history_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_history" ADD CONSTRAINT "fk_ticket_history_ticket_tenant" FOREIGN KEY ("ticket_id","tenant_id") REFERENCES "public"."tickets"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ticket_history" ADD CONSTRAINT "fk_ticket_history_actor_tenant" FOREIGN KEY ("actor_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "fk_tickets_client_tenant" FOREIGN KEY ("client_id","tenant_id") REFERENCES "public"."clients"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "fk_tickets_created_by_tenant" FOREIGN KEY ("created_by_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "fk_tickets_requester_user_tenant" FOREIGN KEY ("requester_user_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "fk_tickets_requester_contact_tenant_client" FOREIGN KEY ("requester_contact_id","tenant_id","client_id") REFERENCES "public"."client_contacts"("id","tenant_id","client_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "fk_tickets_assignee_tenant" FOREIGN KEY ("assignee_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tickets" ADD CONSTRAINT "fk_tickets_contract_tenant_client" FOREIGN KEY ("contract_id","tenant_id","client_id") REFERENCES "public"."service_contracts"("id","tenant_id","client_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "fk_time_entries_client_tenant" FOREIGN KEY ("client_id","tenant_id") REFERENCES "public"."clients"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "fk_time_entries_ticket_tenant_client" FOREIGN KEY ("ticket_id","tenant_id","client_id") REFERENCES "public"."tickets"("id","tenant_id","client_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "fk_time_entries_tech_tenant" FOREIGN KEY ("technician_id","tenant_id") REFERENCES "public"."users"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "fk_time_entries_contract_tenant_client" FOREIGN KEY ("contract_id","tenant_id","client_id") REFERENCES "public"."service_contracts"("id","tenant_id","client_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "fk_users_client_tenant" FOREIGN KEY ("client_id","tenant_id") REFERENCES "public"."clients"("id","tenant_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_assets_tenant_client_status" ON "assets" USING btree ("tenant_id","client_id","status");--> statement-breakpoint
CREATE INDEX "idx_assets_tenant_serial" ON "assets" USING btree ("tenant_id","serial_number");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_tenant_entity_created" ON "audit_logs" USING btree ("tenant_id","entity_type","entity_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_tenant_actor_created" ON "audit_logs" USING btree ("tenant_id","actor_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_tenant_created" ON "audit_logs" USING btree ("tenant_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_client_contacts_tenant_client_active" ON "client_contacts" USING btree ("tenant_id","client_id","is_active");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_clients_tenant_name" ON "clients" USING btree ("tenant_id","name");--> statement-breakpoint
CREATE INDEX "idx_clients_tenant_status" ON "clients" USING btree ("tenant_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_notifications_tenant_user_dedupe" ON "notifications" USING btree ("tenant_id","user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "idx_notifications_tenant_user_read_created" ON "notifications" USING btree ("tenant_id","user_id","read_at","created_at");--> statement-breakpoint
CREATE INDEX "idx_service_contracts_tenant_client_status" ON "service_contracts" USING btree ("tenant_id","client_id","status");--> statement-breakpoint
CREATE INDEX "idx_service_contracts_tenant_dates" ON "service_contracts" USING btree ("tenant_id","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_sessions_expire" ON "sessions" USING btree ("expire");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_sla_policies_tenant_priority" ON "sla_policies" USING btree ("tenant_id","priority");--> statement-breakpoint
CREATE INDEX "idx_ticket_comments_tenant_ticket_vis_created" ON "ticket_comments" USING btree ("tenant_id","ticket_id","visibility","created_at");--> statement-breakpoint
CREATE INDEX "idx_ticket_history_tenant_ticket_created" ON "ticket_history" USING btree ("tenant_id","ticket_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_tickets_tenant_reference" ON "tickets" USING btree ("tenant_id","reference");--> statement-breakpoint
CREATE INDEX "idx_tickets_tenant_status_created" ON "tickets" USING btree ("tenant_id","status","created_at");--> statement-breakpoint
CREATE INDEX "idx_tickets_tenant_priority_status" ON "tickets" USING btree ("tenant_id","priority","status");--> statement-breakpoint
CREATE INDEX "idx_tickets_tenant_client_created" ON "tickets" USING btree ("tenant_id","client_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_tickets_tenant_assignee_status" ON "tickets" USING btree ("tenant_id","assignee_id","status");--> statement-breakpoint
CREATE INDEX "idx_tickets_tenant_requester_user" ON "tickets" USING btree ("tenant_id","requester_user_id");--> statement-breakpoint
CREATE INDEX "idx_tickets_tenant_res_due" ON "tickets" USING btree ("tenant_id","resolution_due_at");--> statement-breakpoint
CREATE INDEX "idx_time_entries_tenant_client_date" ON "time_entries" USING btree ("tenant_id","client_id","work_date");--> statement-breakpoint
CREATE INDEX "idx_time_entries_tenant_ticket_date" ON "time_entries" USING btree ("tenant_id","ticket_id","work_date");--> statement-breakpoint
CREATE INDEX "idx_time_entries_tenant_tech_date" ON "time_entries" USING btree ("tenant_id","technician_id","work_date");--> statement-breakpoint
CREATE INDEX "idx_time_entries_tenant_contract_date_elig" ON "time_entries" USING btree ("tenant_id","contract_id","work_date","contract_eligible");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_users_tenant_email" ON "users" USING btree ("tenant_id","email");--> statement-breakpoint
CREATE INDEX "idx_users_tenant_role_status" ON "users" USING btree ("tenant_id","role","status");--> statement-breakpoint
CREATE INDEX "idx_users_tenant_client" ON "users" USING btree ("tenant_id","client_id");