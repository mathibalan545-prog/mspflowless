import { describe, expect, it } from 'vitest';
import {
  createContractSchema,
  createTicketSchema,
  createTimeEntrySchema,
  createUserSchema,
  updateSlaPoliciesSchema,
} from '../../src/shared/schemas.ts';
import { hashPassword, verifyPassword } from '../../src/server/lib/password.ts';
import {
  canRoleExecuteTransition,
  canTechnicianLogTime,
  isAllowedTicketTransition,
  type AuthContext,
} from '../../src/server/lib/permissions.ts';
import { computeSlaDeadlines, computeTicketSlaState } from '../../src/server/modules/sla/sla.service.ts';
import { getMonthBounds } from '../../src/server/modules/contracts/contracts.service.ts';
import { escapeCsvCell, toCsv } from '../../src/server/modules/reports/reports.service.ts';

function makeAuth(overrides: Partial<AuthContext>): AuthContext {
  return {
    userId: '11111111-1111-4111-8111-111111111111',
    tenantId: '22222222-2222-4222-8222-222222222222',
    role: 'MSP_OWNER',
    clientId: null,
    userName: 'Test User',
    userEmail: 'test@example.com',
    tenantName: 'Test MSP',
    tenantSlug: 'test-msp',
    tenantTicketPrefix: 'TM',
    tenantTimezone: 'UTC',
    csrfToken: 'csrf',
    authMethod: 'session',
    ...overrides,
  };
}

describe('MSPFlow Domain & Security Unit Tests', () => {
  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await hashPassword('StrongPass!2026');
    expect(hash).not.toBe('StrongPass!2026');
    expect(await verifyPassword('StrongPass!2026', hash)).toBe(true);
    expect(await verifyPassword('WrongPass!2026', hash)).toBe(false);
  });

  it('restricts technician time logging to currently assigned tickets', () => {
    const technicianId = 'tech-1';
    const otherTechnicianId = 'tech-2';

    expect(canTechnicianLogTime('TECHNICIAN', technicianId, technicianId)).toBe(true);
    expect(canTechnicianLogTime('TECHNICIAN', technicianId, otherTechnicianId)).toBe(false);
    expect(canTechnicianLogTime('TECHNICIAN', technicianId, null)).toBe(false);
    expect(canTechnicianLogTime('MSP_OWNER', 'owner-1', otherTechnicianId)).toBe(true);
    expect(canTechnicianLogTime('MANAGER', 'manager-1', null)).toBe(true);
  });

  it('enforces ticket status transitions and Owner/Manager-only reopen rules', () => {
    expect(isAllowedTicketTransition('NEW', 'OPEN')).toBe(true);
    expect(isAllowedTicketTransition('NEW', 'RESOLVED')).toBe(false);
    expect(isAllowedTicketTransition('CLOSED', 'RESOLVED')).toBe(false);
    expect(isAllowedTicketTransition('CLOSED', 'OPEN')).toBe(true);

    const tech = makeAuth({ role: 'TECHNICIAN', userId: 'tech-1' });
    const owner = makeAuth({ role: 'MSP_OWNER' });
    const manager = makeAuth({ role: 'MANAGER' });
    const client = makeAuth({ role: 'CLIENT_ADMIN', clientId: 'client-1' });

    // Technician cannot reopen RESOLVED or CLOSED
    expect(canRoleExecuteTransition(tech, 'tech-1', 'RESOLVED', 'OPEN').allowed).toBe(false);
    expect(canRoleExecuteTransition(tech, 'tech-1', 'CLOSED', 'OPEN').allowed).toBe(false);

    // Technician cannot modify unassigned or someone else's ticket
    expect(canRoleExecuteTransition(tech, 'tech-2', 'OPEN', 'IN_PROGRESS').allowed).toBe(false);
    expect(canRoleExecuteTransition(tech, 'tech-1', 'OPEN', 'IN_PROGRESS').allowed).toBe(true);

    // Owner and Manager can reopen
    expect(canRoleExecuteTransition(owner, 'tech-1', 'RESOLVED', 'OPEN').allowed).toBe(true);
    expect(canRoleExecuteTransition(manager, 'tech-1', 'CLOSED', 'OPEN').allowed).toBe(true);

    // Client portal users cannot transition status
    expect(canRoleExecuteTransition(client, 'tech-1', 'OPEN', 'RESOLVED').allowed).toBe(false);
  });

  it('computes elapsed-clock SLA states accurately (ON_TRACK, AT_RISK, OVERDUE, MET, BREACHED)', () => {
    const createdAt = new Date('2026-05-01T10:00:00.000Z');
    const { responseDueAt, resolutionDueAt } = computeSlaDeadlines(createdAt, {
      responseMinutes: 60,
      resolutionMinutes: 100,
    });

    // At 30 mins: ON_TRACK
    const onTrack = computeTicketSlaState(
      {
        status: 'OPEN',
        createdAt,
        responseDueAt,
        resolutionDueAt,
        firstRespondedAt: new Date('2026-05-01T10:15:00.000Z'),
        resolvedAt: null,
        closedAt: null,
        slaAtRiskPercent: 80,
      },
      new Date('2026-05-01T10:30:00.000Z'),
    );
    expect(onTrack.responseState).toBe('MET');
    expect(onTrack.slaState).toBe('ON_TRACK');

    // At 85 mins (85% >= 80%): AT_RISK
    const atRisk = computeTicketSlaState(
      {
        status: 'IN_PROGRESS',
        createdAt,
        responseDueAt,
        resolutionDueAt,
        firstRespondedAt: new Date('2026-05-01T10:15:00.000Z'),
        resolvedAt: null,
        closedAt: null,
        slaAtRiskPercent: 80,
      },
      new Date('2026-05-01T11:25:00.000Z'),
    );
    expect(atRisk.slaState).toBe('AT_RISK');

    // At 120 mins: OVERDUE
    const overdue = computeTicketSlaState(
      {
        status: 'IN_PROGRESS',
        createdAt,
        responseDueAt,
        resolutionDueAt,
        firstRespondedAt: new Date('2026-05-01T10:15:00.000Z'),
        resolvedAt: null,
        closedAt: null,
        slaAtRiskPercent: 80,
      },
      new Date('2026-05-01T12:00:00.000Z'),
    );
    expect(overdue.slaState).toBe('OVERDUE');

    // Resolved before due -> MET; after due -> BREACHED
    const met = computeTicketSlaState({
      status: 'RESOLVED',
      createdAt,
      responseDueAt,
      resolutionDueAt,
      firstRespondedAt: new Date('2026-05-01T10:15:00.000Z'),
      resolvedAt: new Date('2026-05-01T11:10:00.000Z'),
      closedAt: null,
      slaAtRiskPercent: 80,
    });
    expect(met.slaState).toBe('MET');

    const breached = computeTicketSlaState({
      status: 'RESOLVED',
      createdAt,
      responseDueAt,
      resolutionDueAt,
      firstRespondedAt: new Date('2026-05-01T10:15:00.000Z'),
      resolvedAt: new Date('2026-05-01T12:10:00.000Z'),
      closedAt: null,
      slaAtRiskPercent: 80,
    });
    expect(breached.slaState).toBe('BREACHED');
  });

  it('computes calendar-month contract billing bounds including leap years', () => {
    expect(getMonthBounds('2024-02')).toEqual({
      period: '2024-02',
      periodStart: '2024-02-01',
      periodEnd: '2024-02-29',
    });
    expect(getMonthBounds('2026-04')).toEqual({
      period: '2026-04',
      periodStart: '2026-04-01',
      periodEnd: '2026-04-30',
    });
  });

  it('neutralizes CSV formula injection payloads', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('+SUM(A1)')).toBe("'+SUM(A1)");
    expect(escapeCsvCell('-10')).toBe("'-10");
    expect(escapeCsvCell('@evil')).toBe("'@evil");
    const csv = toCsv(['Subject', 'Client'], [['=HYPERLINK("http://evil")', 'Acme, Inc.']]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`"Acme, Inc."`);
  });

  it('validates Zod schemas for time entry bounds, role clientId scope, and SLA policies', () => {
    expect(
      createTimeEntrySchema.safeParse({
        workDate: '2026-05-01',
        durationMinutes: 1440,
        description: 'Full day migration',
      }).success,
    ).toBe(true);

    expect(
      createTimeEntrySchema.safeParse({
        workDate: '2026-05-01',
        durationMinutes: 1441,
        description: 'Over limit',
      }).success,
    ).toBe(false);

    expect(
      createTimeEntrySchema.safeParse({
        workDate: '2026-05-01',
        durationMinutes: 0,
        description: 'Zero minutes',
      }).success,
    ).toBe(false);

    // Client role must have clientId; staff role must not
    expect(
      createUserSchema.safeParse({
        name: 'Client User',
        email: 'c@example.com',
        password: 'LongPassword123',
        role: 'CLIENT_ADMIN',
      }).success,
    ).toBe(false);

    expect(
      createUserSchema.safeParse({
        name: 'Staff User',
        email: 's@example.com',
        password: 'LongPassword123',
        role: 'TECHNICIAN',
        clientId: '11111111-1111-4111-8111-111111111111',
      }).success,
    ).toBe(false);

    // Ticket cannot specify both requesterUserId and requesterContactId
    expect(
      createTicketSchema.safeParse({
        subject: 'Printer down',
        description: 'Cannot print',
        requesterUserId: '11111111-1111-4111-8111-111111111111',
        requesterContactId: '22222222-2222-4222-8222-222222222222',
      }).success,
    ).toBe(false);

    // SLA resolutionMinutes must be >= responseMinutes
    expect(
      updateSlaPoliciesSchema.safeParse({
        policies: [
          {
            priority: 'HIGH',
            responseMinutes: 120,
            resolutionMinutes: 60,
            atRiskPercent: 80,
          },
        ],
      }).success,
    ).toBe(false);

    // Contract endDate cannot precede startDate
    expect(
      createContractSchema.safeParse({
        clientId: '11111111-1111-4111-8111-111111111111',
        name: 'Test Retainer',
        includedMinutes: 600,
        startDate: '2026-06-01',
        endDate: '2026-05-01',
      }).success,
    ).toBe(false);
  });
});
