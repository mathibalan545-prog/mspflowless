import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../../db/index.ts';
import { slaPolicies } from '../../../db/schema.ts';
import type { SlaState, TicketPriority, TicketStatus } from '../../../shared/enums.ts';
import type { AuthContext } from '../../lib/permissions.ts';
import { recordAuditEvent, type DbTx } from '../audit/audit.service.ts';

export const DEFAULT_SLA_TARGETS: Record<
  TicketPriority,
  { responseMinutes: number; resolutionMinutes: number; atRiskPercent: number }
> = {
  CRITICAL: { responseMinutes: 30, resolutionMinutes: 240, atRiskPercent: 80 },
  HIGH: { responseMinutes: 60, resolutionMinutes: 480, atRiskPercent: 80 },
  MEDIUM: { responseMinutes: 240, resolutionMinutes: 1440, atRiskPercent: 80 },
  LOW: { responseMinutes: 480, resolutionMinutes: 2880, atRiskPercent: 80 },
};

export async function getSlaTargetForPriority(
  tx: DbTx | typeof db,
  tenantId: string,
  priority: TicketPriority,
) {
  const [policy] = await tx
    .select()
    .from(slaPolicies)
    .where(and(eq(slaPolicies.tenantId, tenantId), eq(slaPolicies.priority, priority)))
    .limit(1);

  if (policy) {
    return {
      responseMinutes: policy.responseMinutes,
      resolutionMinutes: policy.resolutionMinutes,
      atRiskPercent: policy.atRiskPercent,
    };
  }
  return DEFAULT_SLA_TARGETS[priority];
}

export function computeSlaDeadlines(
  createdAt: Date,
  target: { responseMinutes: number; resolutionMinutes: number },
) {
  const responseDueAt = new Date(createdAt.getTime() + target.responseMinutes * 60_000);
  const resolutionDueAt = new Date(createdAt.getTime() + target.resolutionMinutes * 60_000);
  return { responseDueAt, resolutionDueAt };
}

export function computeTicketSlaState(
  ticket: {
    status: TicketStatus;
    createdAt: Date;
    responseDueAt: Date | null;
    resolutionDueAt: Date | null;
    firstRespondedAt: Date | null;
    resolvedAt: Date | null;
    closedAt: Date | null;
    slaAtRiskPercent: number;
  },
  now: Date = new Date(),
): {
  slaState: SlaState;
  responseState: SlaState;
  resolutionState: SlaState;
  responseRemainingMinutes: number | null;
  resolutionRemainingMinutes: number | null;
} {
  const isCompleted = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
  const completedAt = ticket.resolvedAt ?? ticket.closedAt ?? now;

  let responseState: SlaState = 'ON_TRACK';
  let responseRemainingMinutes: number | null = null;
  if (ticket.responseDueAt) {
    if (ticket.firstRespondedAt) {
      responseState = ticket.firstRespondedAt <= ticket.responseDueAt ? 'MET' : 'BREACHED';
      responseRemainingMinutes = Math.round(
        (ticket.responseDueAt.getTime() - ticket.firstRespondedAt.getTime()) / 60_000,
      );
    } else if (isCompleted) {
      responseState = completedAt <= ticket.responseDueAt ? 'MET' : 'BREACHED';
      responseRemainingMinutes = Math.round(
        (ticket.responseDueAt.getTime() - completedAt.getTime()) / 60_000,
      );
    } else {
      const totalMs = ticket.responseDueAt.getTime() - ticket.createdAt.getTime();
      const elapsedMs = now.getTime() - ticket.createdAt.getTime();
      responseRemainingMinutes = Math.round(
        (ticket.responseDueAt.getTime() - now.getTime()) / 60_000,
      );
      if (now > ticket.responseDueAt) {
        responseState = 'OVERDUE';
      } else if (totalMs > 0 && (elapsedMs / totalMs) * 100 >= ticket.slaAtRiskPercent) {
        responseState = 'AT_RISK';
      }
    }
  }

  let resolutionState: SlaState = 'ON_TRACK';
  let resolutionRemainingMinutes: number | null = null;
  if (ticket.resolutionDueAt) {
    if (isCompleted) {
      resolutionState = completedAt <= ticket.resolutionDueAt ? 'MET' : 'BREACHED';
      resolutionRemainingMinutes = Math.round(
        (ticket.resolutionDueAt.getTime() - completedAt.getTime()) / 60_000,
      );
    } else {
      const totalMs = ticket.resolutionDueAt.getTime() - ticket.createdAt.getTime();
      const elapsedMs = now.getTime() - ticket.createdAt.getTime();
      resolutionRemainingMinutes = Math.round(
        (ticket.resolutionDueAt.getTime() - now.getTime()) / 60_000,
      );
      if (now > ticket.resolutionDueAt) {
        resolutionState = 'OVERDUE';
      } else if (totalMs > 0 && (elapsedMs / totalMs) * 100 >= ticket.slaAtRiskPercent) {
        resolutionState = 'AT_RISK';
      }
    }
  }

  let slaState: SlaState = resolutionState;
  if (!isCompleted) {
    if (resolutionState === 'OVERDUE' || responseState === 'OVERDUE') {
      slaState = 'OVERDUE';
    } else if (resolutionState === 'AT_RISK' || responseState === 'AT_RISK') {
      slaState = 'AT_RISK';
    } else {
      slaState = 'ON_TRACK';
    }
  }

  return {
    slaState,
    responseState,
    resolutionState,
    responseRemainingMinutes,
    resolutionRemainingMinutes,
  };
}

export async function listSlaPolicies(auth: AuthContext) {
  const rows = await db
    .select()
    .from(slaPolicies)
    .where(eq(slaPolicies.tenantId, auth.tenantId))
    .orderBy(asc(slaPolicies.priority));

  const byPriority = new Map(rows.map((r) => [r.priority, r]));
  const priorities: TicketPriority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

  return priorities.map((p) => {
    const existing = byPriority.get(p);
    const def = DEFAULT_SLA_TARGETS[p];
    return {
      id: existing?.id ?? null,
      priority: p,
      responseMinutes: existing?.responseMinutes ?? def.responseMinutes,
      resolutionMinutes: existing?.resolutionMinutes ?? def.resolutionMinutes,
      atRiskPercent: existing?.atRiskPercent ?? def.atRiskPercent,
      updatedAt: existing?.updatedAt.toISOString() ?? null,
    };
  });
}

export async function updateSlaPolicies(
  auth: AuthContext,
  policies: Array<{
    priority: TicketPriority;
    responseMinutes: number;
    resolutionMinutes: number;
    atRiskPercent: number;
  }>,
) {
  await db.transaction(async (tx) => {
    for (const item of policies) {
      await tx
        .insert(slaPolicies)
        .values({
          tenantId: auth.tenantId,
          priority: item.priority,
          responseMinutes: item.responseMinutes,
          resolutionMinutes: item.resolutionMinutes,
          atRiskPercent: item.atRiskPercent,
        })
        .onConflictDoUpdate({
          target: [slaPolicies.tenantId, slaPolicies.priority],
          set: {
            responseMinutes: item.responseMinutes,
            resolutionMinutes: item.resolutionMinutes,
            atRiskPercent: item.atRiskPercent,
            updatedAt: new Date(),
          },
        });
    }

    await recordAuditEvent(tx, {
      tenantId: auth.tenantId,
      actorId: auth.userId,
      action: 'SLA_POLICIES_UPDATED',
      entityType: 'SLA_POLICY',
      entityId: auth.tenantId,
      metadata: { priorities: policies.map((p) => p.priority) },
    });
  });

  return listSlaPolicies(auth);
}
