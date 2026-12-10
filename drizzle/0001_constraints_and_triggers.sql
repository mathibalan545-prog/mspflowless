-- MSPFlow Custom PostgreSQL Constraints, Functional/Partial Indexes, and Append-Only Triggers
-- Migration 0001: Applied after 0000_wonderful_tempest.sql (Drizzle schema DDL).
-- This migration is intentionally journaled for fresh databases. Do not run it against
-- an existing unbaselined database; use scripts/migrate.ts which refuses that case.

--> statement-breakpoint

-- 1. Case-insensitive uniqueness per tenant
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_tenant_email_lower
  ON users (tenant_id, LOWER(email));

CREATE UNIQUE INDEX IF NOT EXISTS uq_clients_tenant_name_lower
  ON clients (tenant_id, LOWER(name));

--> statement-breakpoint

-- 2. At most one ACTIVE service contract per client
CREATE UNIQUE INDEX IF NOT EXISTS uq_service_contracts_one_active_per_client
  ON service_contracts (tenant_id, client_id)
  WHERE status = 'ACTIVE'::contract_status;

--> statement-breakpoint

-- 3. Role/Client scope CHECK constraint on users
ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role_client_scope;
ALTER TABLE users ADD CONSTRAINT chk_users_role_client_scope CHECK (
  (role IN ('CLIENT_ADMIN', 'CLIENT_REQUESTER') AND client_id IS NOT NULL)
  OR (role IN ('MSP_OWNER', 'MANAGER', 'TECHNICIAN') AND client_id IS NULL)
);

--> statement-breakpoint

-- 4. Exactly one requester reference per ticket (authenticated user OR client contact)
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS chk_tickets_exactly_one_requester;
ALTER TABLE tickets ADD CONSTRAINT chk_tickets_exactly_one_requester CHECK (
  ((requester_user_id IS NOT NULL)::int + (requester_contact_id IS NOT NULL)::int) = 1
);

--> statement-breakpoint

-- 5. Time entry duration bounds (1..1440 minutes per MVP rule)
ALTER TABLE time_entries DROP CONSTRAINT IF EXISTS chk_time_entries_duration_bounds;
ALTER TABLE time_entries ADD CONSTRAINT chk_time_entries_duration_bounds CHECK (
  duration_minutes >= 1 AND duration_minutes <= 1440
);

--> statement-breakpoint

-- 6. Service contract bounds
ALTER TABLE service_contracts DROP CONSTRAINT IF EXISTS chk_contracts_bounds;
ALTER TABLE service_contracts ADD CONSTRAINT chk_contracts_bounds CHECK (
  included_minutes > 0
  AND warning_threshold_percent >= 1 AND warning_threshold_percent <= 100
  AND (end_date IS NULL OR end_date >= start_date)
);

--> statement-breakpoint

-- 7. SLA policy bounds
ALTER TABLE sla_policies DROP CONSTRAINT IF EXISTS chk_sla_policies_bounds;
ALTER TABLE sla_policies ADD CONSTRAINT chk_sla_policies_bounds CHECK (
  response_minutes > 0
  AND resolution_minutes >= response_minutes
  AND at_risk_percent >= 1 AND at_risk_percent <= 99
);

--> statement-breakpoint

-- 8. Append-only enforcement on audit_logs and ticket_history
CREATE OR REPLACE FUNCTION prevent_immutable_record_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% table is append-only; UPDATE and DELETE are forbidden', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_record_mutation();

--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_ticket_history_immutable ON ticket_history;
CREATE TRIGGER trg_ticket_history_immutable
  BEFORE UPDATE OR DELETE ON ticket_history
  FOR EACH ROW EXECUTE FUNCTION prevent_immutable_record_mutation();
