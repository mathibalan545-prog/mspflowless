import 'dotenv/config';
import { count } from 'drizzle-orm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { db } from './index.ts';
import {
  assets,
  auditLogs,
  clientContacts,
  clients,
  notifications,
  serviceContracts,
  slaPolicies,
  tenants,
  ticketComments,
  ticketHistory,
  tickets,
  timeEntries,
  users,
} from './schema.ts';
import { hashPassword } from '../server/lib/password.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureDemoSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedDemoData().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export async function seedDemoData(): Promise<void> {
  const [existing] = await db.select({ total: count() }).from(tenants);
  if ((existing?.total ?? 0) > 0) {
    return;
  }

  const demoPasswordHash = await hashPassword('MspFlowDemo!2026');
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonthStart = `${todayStr.slice(0, 7)}-01`;
  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);
  const minsFrom = (base: Date, m: number) => new Date(base.getTime() + m * 60_000);

  await db.transaction(async (tx) => {
    // 1. Tenants
    const [techCare] = await tx
      .insert(tenants)
      .values({
        name: 'TechCare Solutions',
        slug: 'techcare-solutions',
        ticketPrefix: 'TC',
        ticketSequence: 6,
        timezone: 'UTC',
        status: 'ACTIVE',
      })
      .returning();

    const [cloudFix] = await tx
      .insert(tenants)
      .values({
        name: 'CloudFix IT Services',
        slug: 'cloudfix-it',
        ticketPrefix: 'CF',
        ticketSequence: 1,
        timezone: 'UTC',
        status: 'ACTIVE',
      })
      .returning();

    const tId = techCare!.id;
    const cfId = cloudFix!.id;

    // 2. SLA Policies for TechCare Solutions
    await tx.insert(slaPolicies).values([
      { tenantId: tId, priority: 'CRITICAL', responseMinutes: 30, resolutionMinutes: 240, atRiskPercent: 80 },
      { tenantId: tId, priority: 'HIGH', responseMinutes: 60, resolutionMinutes: 480, atRiskPercent: 80 },
      { tenantId: tId, priority: 'MEDIUM', responseMinutes: 240, resolutionMinutes: 1440, atRiskPercent: 80 },
      { tenantId: tId, priority: 'LOW', responseMinutes: 480, resolutionMinutes: 2880, atRiskPercent: 80 },
      { tenantId: cfId, priority: 'CRITICAL', responseMinutes: 30, resolutionMinutes: 240, atRiskPercent: 80 },
      { tenantId: cfId, priority: 'HIGH', responseMinutes: 60, resolutionMinutes: 480, atRiskPercent: 80 },
      { tenantId: cfId, priority: 'MEDIUM', responseMinutes: 240, resolutionMinutes: 1440, atRiskPercent: 80 },
      { tenantId: cfId, priority: 'LOW', responseMinutes: 480, resolutionMinutes: 2880, atRiskPercent: 80 },
    ]);

    // 3. Clients
    const [abcClient, northwindClient, harborClient] = await tx
      .insert(clients)
      .values([
        {
          tenantId: tId,
          name: 'ABC Technologies',
          contactEmail: 'it-ops@abctech.example',
          contactPhone: '+1-555-0140',
          address: '420 Market Street, Suite 800, San Francisco, CA',
          internalNote: 'Primary managed workstation and Microsoft 365 support client.',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          name: 'Northwind Logistics',
          contactEmail: 'support@northwind.example',
          contactPhone: '+1-555-0192',
          address: '880 Harbor Blvd, Oakland, CA',
          internalNote: 'Heavy warehouse scanner & VPN support volume; watch monthly hours.',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          name: 'Harbor Dental Group',
          contactEmail: 'frontdesk@harbordental.example',
          contactPhone: '+1-555-0165',
          address: '125 Marina Way, Sausalito, CA',
          internalNote: 'On-demand break/fix client without active retainer.',
          status: 'ACTIVE',
        },
      ])
      .returning();

    const [cloudFixClient] = await tx
      .insert(clients)
      .values({
        tenantId: cfId,
        name: 'Summit Manufacturing',
        contactEmail: 'it@summitmfg.example',
        contactPhone: '+1-555-0118',
        address: '900 Industrial Pkwy, Austin, TX',
        internalNote: 'Isolated second-tenant client for security testing.',
        status: 'ACTIVE',
      })
      .returning();

    // 4. Users (Staff + Client Portal)
    const [owner, manager, techAlex, techPriya, abcAdmin, abcRequester, nwAdmin] = await tx
      .insert(users)
      .values([
        {
          tenantId: tId,
          name: 'Jordan Vance',
          email: 'owner@techcare.example',
          passwordHash: demoPasswordHash,
          role: 'MSP_OWNER',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          name: 'Elena Rostova',
          email: 'manager@techcare.example',
          passwordHash: demoPasswordHash,
          role: 'MANAGER',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          name: 'Alex Chen',
          email: 'alex.tech@techcare.example',
          passwordHash: demoPasswordHash,
          role: 'TECHNICIAN',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          name: 'Priya Nair',
          email: 'priya.tech@techcare.example',
          passwordHash: demoPasswordHash,
          role: 'TECHNICIAN',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          clientId: abcClient!.id,
          name: 'Morgan Ellis',
          email: 'morgan.admin@abctech.example',
          passwordHash: demoPasswordHash,
          role: 'CLIENT_ADMIN',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          clientId: abcClient!.id,
          name: 'Sam Patel',
          email: 'sam.user@abctech.example',
          passwordHash: demoPasswordHash,
          role: 'CLIENT_REQUESTER',
          status: 'ACTIVE',
        },
        {
          tenantId: tId,
          clientId: northwindClient!.id,
          name: 'Dana Kim',
          email: 'dana.admin@northwind.example',
          passwordHash: demoPasswordHash,
          role: 'CLIENT_ADMIN',
          status: 'ACTIVE',
        },
      ])
      .returning();

    const [cfOwner] = await tx
      .insert(users)
      .values({
        tenantId: cfId,
        name: 'Devon Brooks',
        email: 'owner@cloudfix.example',
        passwordHash: demoPasswordHash,
        role: 'MSP_OWNER',
        status: 'ACTIVE',
      })
      .returning();

    // 5. Client Contacts
    const [abcContact, nwContact] = await tx
      .insert(clientContacts)
      .values([
        {
          tenantId: tId,
          clientId: abcClient!.id,
          name: 'Morgan Ellis',
          email: 'morgan.admin@abctech.example',
          phone: '+1-555-0141',
          jobTitle: 'IT Coordinator',
          isPrimary: true,
        },
        {
          tenantId: tId,
          clientId: northwindClient!.id,
          name: 'Dana Kim',
          email: 'dana.admin@northwind.example',
          phone: '+1-555-0193',
          jobTitle: 'Operations Lead',
          isPrimary: true,
        },
      ])
      .returning();

    // 6. Service Contracts (ABC: 20h = 1200m normal; Northwind: 10h = 600m overage demo)
    const [abcContract, nwContract] = await tx
      .insert(serviceContracts)
      .values([
        {
          tenantId: tId,
          clientId: abcClient!.id,
          name: 'Essential Managed Support (20h/mo)',
          status: 'ACTIVE',
          periodType: 'MONTHLY',
          includedMinutes: 1200,
          warningThresholdPercent: 80,
          startDate: currentMonthStart,
          notes: 'Includes workstation, M365, and office network troubleshooting.',
        },
        {
          tenantId: tId,
          clientId: northwindClient!.id,
          name: 'Warehouse Retainer (10h/mo)',
          status: 'ACTIVE',
          periodType: 'MONTHLY',
          includedMinutes: 600,
          warningThresholdPercent: 80,
          startDate: currentMonthStart,
          notes: 'Covers RF scanners, site VPN, and dispatch terminals.',
        },
      ])
      .returning();

    // 7. Assets
    await tx.insert(assets).values([
      {
        tenantId: tId,
        clientId: abcClient!.id,
        name: 'ABC-LAPTOP-042',
        assetType: 'Laptop',
        manufacturer: 'Dell',
        model: 'Latitude 7440',
        serialNumber: 'DL7440-99182',
        assignedUser: 'Sam Patel',
        status: 'ACTIVE',
        notes: 'Windows 11 Pro, BitLocker enabled.',
      },
      {
        tenantId: tId,
        clientId: abcClient!.id,
        name: 'ABC-FW-CORE01',
        assetType: 'Firewall',
        manufacturer: 'Fortinet',
        model: 'FortiGate 60F',
        serialNumber: 'FG60F-44012',
        assignedUser: 'HQ Server Closet',
        status: 'ACTIVE',
        notes: 'Primary office perimeter firewall.',
      },
      {
        tenantId: tId,
        clientId: northwindClient!.id,
        name: 'NW-SCAN-09',
        assetType: 'Handheld Scanner',
        manufacturer: 'Zebra',
        model: 'TC52x',
        serialNumber: 'ZTC52-33104',
        assignedUser: 'Dock Bay 3',
        status: 'MAINTENANCE',
        notes: 'Intermittent Wi-Fi roaming drops.',
      },
      {
        tenantId: cfId,
        clientId: cloudFixClient!.id,
        name: 'SUMMIT-SRV-01',
        assetType: 'Server',
        manufacturer: 'HPE',
        model: 'ProLiant DL360 Gen10',
        serialNumber: 'HPE-88210',
        assignedUser: 'Plant Floor',
        status: 'ACTIVE',
      },
    ]);

    // 8. Tickets across mixed priorities, statuses, and SLA states
    const t1Created = hoursAgo(2);
    const t2Created = hoursAgo(7);
    const t3Created = hoursAgo(1);
    const t4Created = hoursAgo(14);
    const t5Created = hoursAgo(30);
    const t6Created = hoursAgo(4);

    const [t1, t2, t3, t4, t5, t6] = await tx
      .insert(tickets)
      .values([
        {
          tenantId: tId,
          clientId: abcClient!.id,
          createdById: abcRequester!.id,
          requesterUserId: abcRequester!.id,
          assigneeId: null,
          contractId: abcContract!.id,
          reference: 'TC-0001',
          subject: 'Employee laptop cannot connect to company Wi-Fi',
          description:
            'After this morning update, Latitude 7440 fails 802.1X authentication on the office SSID.',
          category: 'NETWORK',
          priority: 'HIGH',
          status: 'NEW',
          slaResponseMinutes: 60,
          slaResolutionMinutes: 480,
          slaAtRiskPercent: 80,
          responseDueAt: minsFrom(t1Created, 60),
          resolutionDueAt: minsFrom(t1Created, 480),
          createdAt: t1Created,
          updatedAt: t1Created,
        },
        {
          tenantId: tId,
          clientId: northwindClient!.id,
          createdById: manager!.id,
          requesterContactId: nwContact!.id,
          assigneeId: techAlex!.id,
          contractId: nwContract!.id,
          reference: 'TC-0002',
          subject: 'Warehouse site-to-site VPN tunnel dropping every 15 minutes',
          description: 'Dock bay terminals lose ERP connectivity during tunnel renegotiation.',
          category: 'NETWORK',
          priority: 'CRITICAL',
          status: 'IN_PROGRESS',
          slaResponseMinutes: 30,
          slaResolutionMinutes: 240,
          slaAtRiskPercent: 80,
          responseDueAt: minsFrom(t2Created, 30),
          resolutionDueAt: minsFrom(t2Created, 240),
          firstRespondedAt: minsFrom(t2Created, 18),
          createdAt: t2Created,
          updatedAt: hoursAgo(1),
        },
        {
          tenantId: tId,
          clientId: abcClient!.id,
          createdById: abcAdmin!.id,
          requesterUserId: abcAdmin!.id,
          assigneeId: techPriya!.id,
          contractId: abcContract!.id,
          reference: 'TC-0003',
          subject: 'Provision Microsoft 365 license for new finance hire',
          description: 'Need Business Premium license and shared Accounting mailbox access.',
          category: 'ACCESS',
          priority: 'MEDIUM',
          status: 'PENDING_CLIENT',
          slaResponseMinutes: 240,
          slaResolutionMinutes: 1440,
          slaAtRiskPercent: 80,
          responseDueAt: minsFrom(t3Created, 240),
          resolutionDueAt: minsFrom(t3Created, 1440),
          firstRespondedAt: minsFrom(t3Created, 22),
          createdAt: t3Created,
          updatedAt: t3Created,
        },
        {
          tenantId: tId,
          clientId: northwindClient!.id,
          createdById: nwAdmin!.id,
          requesterUserId: nwAdmin!.id,
          assigneeId: techAlex!.id,
          contractId: nwContract!.id,
          reference: 'TC-0004',
          subject: 'Barcode label printer queue stalled on Dispatch PC 2',
          description: 'Cleared spooler and updated Zebra driver firmware.',
          category: 'HARDWARE',
          priority: 'HIGH',
          status: 'RESOLVED',
          resolutionSummary:
            'Reinstalled Zebra ZDesigner driver v10, cleared stuck spooler jobs, and verified 10 test labels.',
          slaResponseMinutes: 60,
          slaResolutionMinutes: 480,
          slaAtRiskPercent: 80,
          responseDueAt: minsFrom(t4Created, 60),
          resolutionDueAt: minsFrom(t4Created, 480),
          firstRespondedAt: minsFrom(t4Created, 25),
          resolvedAt: hoursAgo(9),
          createdAt: t4Created,
          updatedAt: hoursAgo(9),
        },
        {
          tenantId: tId,
          clientId: abcClient!.id,
          createdById: manager!.id,
          requesterContactId: abcContact!.id,
          assigneeId: techPriya!.id,
          contractId: abcContract!.id,
          reference: 'TC-0005',
          subject: 'Outlook desktop client prompting repeatedly for MFA',
          description: 'Token broker cache corrupted on Windows profile.',
          category: 'EMAIL',
          priority: 'MEDIUM',
          status: 'CLOSED',
          resolutionSummary: 'Reset WAM AAD BrokerPlugin cache and re-authenticated Outlook.',
          slaResponseMinutes: 240,
          slaResolutionMinutes: 1440,
          slaAtRiskPercent: 80,
          responseDueAt: minsFrom(t5Created, 240),
          resolutionDueAt: minsFrom(t5Created, 1440),
          firstRespondedAt: minsFrom(t5Created, 40),
          resolvedAt: hoursAgo(22),
          closedAt: hoursAgo(20),
          createdAt: t5Created,
          updatedAt: hoursAgo(20),
        },
        {
          tenantId: tId,
          clientId: harborClient!.id,
          createdById: owner!.id,
          requesterUserId: owner!.id,
          assigneeId: techAlex!.id,
          contractId: null,
          reference: 'TC-0006',
          subject: 'Digital X-ray workstation slow boot after power outage',
          description: 'Checking NVMe SMART health and Windows fast startup config.',
          category: 'HARDWARE',
          priority: 'HIGH',
          status: 'OPEN',
          slaResponseMinutes: 60,
          slaResolutionMinutes: 480,
          slaAtRiskPercent: 80,
          responseDueAt: minsFrom(t6Created, 60),
          resolutionDueAt: minsFrom(t6Created, 480),
          createdAt: t6Created,
          updatedAt: hoursAgo(2),
        },
      ])
      .returning();

    // CloudFix isolated ticket
    await tx.insert(tickets).values({
      tenantId: cfId,
      clientId: cloudFixClient!.id,
      createdById: cfOwner!.id,
      requesterUserId: cfOwner!.id,
      reference: 'CF-0001',
      subject: 'ERP database backup verification',
      description: 'Isolated Tenant B ticket for multi-tenant security verification.',
      category: 'SOFTWARE',
      priority: 'MEDIUM',
      status: 'OPEN',
      slaResponseMinutes: 240,
      slaResolutionMinutes: 1440,
      slaAtRiskPercent: 80,
      responseDueAt: minsFrom(now, 240),
      resolutionDueAt: minsFrom(now, 1440),
    });

    // 9. Ticket Comments (public + internal note to verify non-leakage)
    await tx.insert(ticketComments).values([
      {
        tenantId: tId,
        ticketId: t1!.id,
        authorId: techAlex!.id,
        body: 'Internal note: verify RADIUS NPS certificate renewal before calling client.',
        visibility: 'INTERNAL',
      },
      {
        tenantId: tId,
        ticketId: t2!.id,
        authorId: techAlex!.id,
        body: 'Reviewing IPSec Phase 2 lifetime settings on both FortiGate endpoints.',
        visibility: 'PUBLIC',
      },
      {
        tenantId: tId,
        ticketId: t2!.id,
        authorId: techAlex!.id,
        body: 'Internal note: client firewall firmware is 2 minor releases behind; schedule window.',
        visibility: 'INTERNAL',
      },
      {
        tenantId: tId,
        ticketId: t3!.id,
        authorId: techPriya!.id,
        body: 'Could you confirm the new hire start date and exact display name?',
        visibility: 'PUBLIC',
      },
    ]);

    // 10. Ticket History
    await tx.insert(ticketHistory).values([
      { tenantId: tId, ticketId: t1!.id, actorId: abcRequester!.id, field: 'status', oldValue: null, newValue: 'NEW' },
      { tenantId: tId, ticketId: t2!.id, actorId: manager!.id, field: 'status', oldValue: null, newValue: 'NEW' },
      { tenantId: tId, ticketId: t2!.id, actorId: manager!.id, field: 'assigneeId', oldValue: null, newValue: techAlex!.id },
      { tenantId: tId, ticketId: t2!.id, actorId: techAlex!.id, field: 'status', oldValue: 'OPEN', newValue: 'IN_PROGRESS' },
      { tenantId: tId, ticketId: t4!.id, actorId: techAlex!.id, field: 'status', oldValue: 'IN_PROGRESS', newValue: 'RESOLVED' },
    ]);

    // 11. Time Entries (ABC = 360m/1200m = 30%; Northwind = 690m/600m = 115% overage!)
    await tx.insert(timeEntries).values([
      {
        tenantId: tId,
        clientId: abcClient!.id,
        ticketId: t5!.id,
        technicianId: techPriya!.id,
        contractId: abcContract!.id,
        workDate: todayStr,
        durationMinutes: 240,
        description: 'Investigated WAM token broker failure and rebuilt user profile cache.',
        billable: true,
        contractEligible: true,
        approvalStatus: 'AUTO_APPROVED',
      },
      {
        tenantId: tId,
        clientId: abcClient!.id,
        ticketId: t3!.id,
        technicianId: techPriya!.id,
        contractId: abcContract!.id,
        workDate: todayStr,
        durationMinutes: 120,
        description: 'Prepared M365 group permissions and conditional access audit.',
        billable: true,
        contractEligible: true,
        approvalStatus: 'AUTO_APPROVED',
      },
      {
        tenantId: tId,
        clientId: northwindClient!.id,
        ticketId: t2!.id,
        technicianId: techAlex!.id,
        contractId: nwContract!.id,
        workDate: todayStr,
        durationMinutes: 420,
        description: 'Diagnosed IPSec tunnel drops, captured packet traces, and tuned DPD.',
        billable: true,
        contractEligible: true,
        approvalStatus: 'AUTO_APPROVED',
      },
      {
        tenantId: tId,
        clientId: northwindClient!.id,
        ticketId: t4!.id,
        technicianId: techAlex!.id,
        contractId: nwContract!.id,
        workDate: todayStr,
        durationMinutes: 270,
        description: 'Cleared dispatch print spooler, flashed Zebra driver, tested labels.',
        billable: true,
        contractEligible: true,
        approvalStatus: 'AUTO_APPROVED',
      },
      {
        tenantId: tId,
        clientId: harborClient!.id,
        ticketId: t6!.id,
        technicianId: techAlex!.id,
        contractId: null,
        workDate: todayStr,
        durationMinutes: 90,
        description: 'On-site hardware diagnostic (billable out-of-contract).',
        billable: true,
        contractEligible: false,
        approvalStatus: 'AUTO_APPROVED',
      },
    ]);

    // 12. Notifications & Audit Logs
    const currentMonth = todayStr.slice(0, 7);
    await tx.insert(notifications).values([
      {
        tenantId: tId,
        userId: techAlex!.id,
        type: 'TICKET_ASSIGNED',
        title: 'Ticket assigned: TC-0002',
        message: 'You were assigned to "Warehouse site-to-site VPN tunnel dropping every 15 minutes" (CRITICAL).',
        entityType: 'TICKET',
        entityId: t2!.id,
      },
      {
        tenantId: tId,
        userId: manager!.id,
        type: 'CONTRACT_THRESHOLD_REACHED',
        title: 'Contract usage threshold reached (115%)',
        message: `Northwind Logistics — Warehouse Retainer (10h/mo) reached 115% of included hours for ${currentMonth}.`,
        entityType: 'CONTRACT',
        entityId: nwContract!.id,
        dedupeKey: `contract-warn:${nwContract!.id}:${currentMonth}`,
      },
      {
        tenantId: tId,
        userId: owner!.id,
        type: 'CONTRACT_THRESHOLD_REACHED',
        title: 'Contract usage threshold reached (115%)',
        message: `Northwind Logistics — Warehouse Retainer (10h/mo) reached 115% of included hours for ${currentMonth}.`,
        entityType: 'CONTRACT',
        entityId: nwContract!.id,
        dedupeKey: `contract-warn:${nwContract!.id}:${currentMonth}`,
      },
    ]);

    await tx.insert(auditLogs).values([
      {
        tenantId: tId,
        actorId: owner!.id,
        action: 'TENANT_SEEDED',
        entityType: 'TENANT',
        entityId: tId,
        metadata: { note: 'Initial MVP demonstration dataset' },
      },
      {
        tenantId: tId,
        actorId: manager!.id,
        action: 'TICKET_ASSIGNED',
        entityType: 'TICKET',
        entityId: t2!.id,
        metadata: { assigneeId: techAlex!.id },
      },
    ]);
  });
}

// Allow direct execution: npx tsx src/db/seed.ts
const invokedScript = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (import.meta.url === invokedScript) {
  seedDemoData()
    .then(() => {
      console.log('MSPFlow demo seed completed.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
