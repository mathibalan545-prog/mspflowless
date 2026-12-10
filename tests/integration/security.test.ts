import { describe, expect, it } from 'vitest';

const LIVE_URL = process.env['LIVE_BASE_URL'];
const HAS_LIVE = Boolean(LIVE_URL);

class HttpSessionClient {
  private cookie = '';
  public csrfToken = '';

  constructor(private readonly baseUrl: string) {}

  async request<T = unknown>(
    method: string,
    path: string,
    body?: unknown,
    opts?: { omitCsrf?: boolean },
  ): Promise<{ status: number; data: T; text: string }> {
    const headers: Record<string, string> = {};
    if (this.cookie) headers['Cookie'] = this.cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (!opts?.omitCsrf && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) && this.csrfToken) {
      headers['X-CSRF-Token'] = this.csrfToken;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const setCookies = res.headers.getSetCookie?.() ?? [];
    for (const raw of setCookies) {
      const pair = raw.split(';')[0];
      if (pair && pair.includes('=')) {
        const name = pair.split('=')[0];
        if (name === 'mspflow.sid') {
          this.cookie = pair;
        }
      }
    }

    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }

    return { status: res.status, data: parsed as T, text };
  }

  async login(email: string, password: string, tenantSlug?: string) {
    const res = await this.request<{ data: { csrfToken: string; user: { id: string; role: string; clientId: string | null } } }>(
      'POST',
      '/api/v1/auth/login',
      { email, password, ...(tenantSlug ? { tenantSlug } : {}) },
      { omitCsrf: true },
    );
    if (res.status === 200 && res.data?.data?.csrfToken) {
      this.csrfToken = res.data.data.csrfToken;
    }
    return res;
  }
}

describe.runIf(HAS_LIVE)('MSPFlow Live API Security & Workflow Integration Tests', () => {
  const baseUrl = LIVE_URL ?? 'http://127.0.0.1:3000';
  const DEMO_PASSWORD = 'MspFlowDemo!2026';

  it('rejects unauthenticated requests and missing CSRF tokens', async () => {
    const anon = new HttpSessionClient(baseUrl);
    const unauth = await anon.request('GET', '/api/v1/tickets');
    expect(unauth.status).toBe(401);

    const owner = new HttpSessionClient(baseUrl);
    const loginRes = await owner.login('owner@techcare.example', DEMO_PASSWORD, 'techcare-solutions');
    expect(loginRes.status).toBe(200);

    const noCsrf = await owner.request(
      'POST',
      '/api/v1/tickets',
      { subject: 'Should fail', description: 'Missing CSRF' },
      { omitCsrf: true },
    );
    expect(noCsrf.status).toBe(403);
  });

  it('enforces strict multi-tenant isolation between TechCare and CloudFix', async () => {
    const techOwner = new HttpSessionClient(baseUrl);
    await techOwner.login('owner@techcare.example', DEMO_PASSWORD, 'techcare-solutions');

    const cloudOwner = new HttpSessionClient(baseUrl);
    await cloudOwner.login('owner@cloudfix.example', DEMO_PASSWORD, 'cloudfix-it');

    const techTickets = await techOwner.request<{ data: Array<{ id: string; reference: string }> }>(
      'GET',
      '/api/v1/tickets?page=1&pageSize=10',
    );
    expect(techTickets.status).toBe(200);
    expect(techTickets.data.data.length).toBeGreaterThan(0);
    const foreignTicketId = techTickets.data.data[0]!.id;

    // CloudFix owner must get 404 (not 403/200) for TechCare ticket ID
    const crossTenantTicket = await cloudOwner.request('GET', `/api/v1/tickets/${foreignTicketId}`);
    expect(crossTenantTicket.status).toBe(404);

    // CloudFix list must contain only CF-* tickets
    const cloudTickets = await cloudOwner.request<{ data: Array<{ reference: string }> }>(
      'GET',
      '/api/v1/tickets?page=1&pageSize=20',
    );
    expect(cloudTickets.status).toBe(200);
    for (const t of cloudTickets.data.data) {
      expect(t.reference.startsWith('CF-')).toBe(true);
    }
  });

  it('enforces client-admin vs client-requester scoping, internal comment redaction, and contract rules', async () => {
    const clientAdmin = new HttpSessionClient(baseUrl);
    const adminLogin = await clientAdmin.login(
      'morgan.admin@abctech.example',
      DEMO_PASSWORD,
      'techcare-solutions',
    );
    expect(adminLogin.status).toBe(200);
    const abcClientId = adminLogin.data.data.user.clientId!;

    // CLIENT_ADMIN cannot list all tenant clients or export reports
    expect((await clientAdmin.request('GET', '/api/v1/clients')).status).toBe(403);
    expect((await clientAdmin.request('GET', '/api/v1/reports/tickets?from=2026-01-01&to=2026-12-31')).status).toBe(403);

    // CLIENT_ADMIN can inspect own client safely (internalNote omitted)
    const ownClient = await clientAdmin.request<{ data: Record<string, unknown> }>(
      'GET',
      `/api/v1/clients/${abcClientId}`,
    );
    expect(ownClient.status).toBe(200);
    expect('internalNote' in ownClient.data.data).toBe(false);

    // CLIENT_ADMIN can view own assets and contracts (read-only)
    const ownAssets = await clientAdmin.request<{ data: Array<{ clientId: string; notes?: unknown }> }>(
      'GET',
      '/api/v1/assets',
    );
    expect(ownAssets.status).toBe(200);
    for (const a of ownAssets.data.data) {
      expect(a.clientId).toBe(abcClientId);
      expect('notes' in a).toBe(false);
    }

    // CLIENT_ADMIN sees PUBLIC comments only and cannot create INTERNAL notes
    const adminTickets = await clientAdmin.request<{ data: Array<{ id: string }> }>(
      'GET',
      '/api/v1/tickets',
    );
    expect(adminTickets.status).toBe(200);
    const ticketId = adminTickets.data.data[0]!.id;

    const commentsRes = await clientAdmin.request<{ data: Array<{ visibility: string }> }>(
      'GET',
      `/api/v1/tickets/${ticketId}/comments`,
    );
    expect(commentsRes.status).toBe(200);
    expect(commentsRes.data.data.every((c) => c.visibility === 'PUBLIC')).toBe(true);

    const internalAttempt = await clientAdmin.request(
      'POST',
      `/api/v1/tickets/${ticketId}/comments`,
      { body: 'Client internal test', visibility: 'INTERNAL' },
    );
    expect(internalAttempt.status).toBe(403);

    // CLIENT_REQUESTER sees only own tickets & gets 403 on assets/contracts
    const requester = new HttpSessionClient(baseUrl);
    await requester.login('sam.user@abctech.example', DEMO_PASSWORD, 'techcare-solutions');
    expect((await requester.request('GET', '/api/v1/assets')).status).toBe(403);
    expect((await requester.request('GET', '/api/v1/contracts')).status).toBe(403);
  });

  it('enforces same-tenant client boundaries, requester ticket scope, and manager limits', async () => {
    const owner = new HttpSessionClient(baseUrl);
    expect((await owner.login('owner@techcare.example', DEMO_PASSWORD, 'techcare-solutions')).status).toBe(200);

    const abcClients = await owner.request<{ data: Array<{ id: string; name: string }> }>(
      'GET',
      '/api/v1/clients?search=ABC',
    );
    const northwindClients = await owner.request<{ data: Array<{ id: string; name: string }> }>(
      'GET',
      '/api/v1/clients?search=Northwind',
    );
    const abcClientId = abcClients.data.data[0]!.id;
    const northwindClientId = northwindClients.data.data[0]!.id;

    const [abcTickets, abcAssets, abcContracts] = await Promise.all([
      owner.request<{ data: Array<{ id: string }> }>('GET', `/api/v1/tickets?clientId=${abcClientId}`),
      owner.request<{ data: Array<{ id: string; clientId: string }> }>('GET', `/api/v1/assets?clientId=${abcClientId}`),
      owner.request<{ data: Array<{ id: string; clientId: string }> }>('GET', `/api/v1/contracts?clientId=${abcClientId}`),
    ]);
    const foreignTicketId = abcTickets.data.data[0]!.id;
    const foreignAssetId = abcAssets.data.data[0]!.id;
    const foreignContractId = abcContracts.data.data[0]!.id;

    const northwindAdmin = new HttpSessionClient(baseUrl);
    const northwindLogin = await northwindAdmin.login(
      'dana.admin@northwind.example',
      DEMO_PASSWORD,
      'techcare-solutions',
    );
    expect(northwindLogin.status).toBe(200);
    expect(northwindLogin.data.data.user.clientId).toBe(northwindClientId);

    // Same MSP tenant, different client: IDs must still be hidden as 404.
    expect((await northwindAdmin.request('GET', `/api/v1/clients/${abcClientId}`)).status).toBe(404);
    expect((await northwindAdmin.request('GET', `/api/v1/tickets/${foreignTicketId}`)).status).toBe(404);
    expect((await northwindAdmin.request('GET', `/api/v1/assets/${foreignAssetId}`)).status).toBe(404);
    expect((await northwindAdmin.request('GET', `/api/v1/contracts/${foreignContractId}`)).status).toBe(404);
    expect(
      (
        await northwindAdmin.request('POST', '/api/v1/tickets', {
          clientId: abcClientId,
          subject: 'Cross-client creation must fail',
          description: 'Security test',
          category: 'OTHER',
          priority: 'LOW',
        })
      ).status,
    ).toBe(403);

    const sam = new HttpSessionClient(baseUrl);
    const samLogin = await sam.login('sam.user@abctech.example', DEMO_PASSWORD, 'techcare-solutions');
    expect(samLogin.status).toBe(200);
    const morgan = new HttpSessionClient(baseUrl);
    const morganLogin = await morgan.login('morgan.admin@abctech.example', DEMO_PASSWORD, 'techcare-solutions');
    expect(morganLogin.status).toBe(200);

    const samTicket = await owner.request<{ data: { id: string } }>('POST', '/api/v1/tickets', {
      clientId: abcClientId,
      requesterUserId: samLogin.data.data.user.id,
      subject: 'Requester scoping own ticket',
      description: 'Created for requester isolation verification',
      category: 'OTHER',
      priority: 'LOW',
    });
    const morganTicket = await owner.request<{ data: { id: string } }>('POST', '/api/v1/tickets', {
      clientId: abcClientId,
      requesterUserId: morganLogin.data.data.user.id,
      subject: 'Requester scoping other ticket',
      description: 'Created for requester isolation verification',
      category: 'OTHER',
      priority: 'LOW',
    });
    expect(samTicket.status).toBe(201);
    expect(morganTicket.status).toBe(201);

    const samTickets = await sam.request<{ data: Array<{ id: string }> }>('GET', '/api/v1/tickets');
    expect(samTickets.status).toBe(200);
    expect(samTickets.data.data.some((ticket) => ticket.id === samTicket.data.data.id)).toBe(true);
    expect(samTickets.data.data.some((ticket) => ticket.id === morganTicket.data.data.id)).toBe(false);
    expect((await sam.request('GET', `/api/v1/tickets/${morganTicket.data.data.id}`)).status).toBe(404);

    const manager = new HttpSessionClient(baseUrl);
    expect((await manager.login('manager@techcare.example', DEMO_PASSWORD, 'techcare-solutions')).status).toBe(200);
    expect((await manager.request('GET', '/api/v1/users')).status).toBe(200);
    expect((await manager.request('GET', '/api/v1/users?role=CLIENT_ADMIN')).status).toBe(403);
    expect(
      (
        await manager.request('POST', '/api/v1/users', {
          name: 'Manager Must Not Create Users',
          email: `manager.blocked.${Date.now()}@techcare.example`,
          password: 'TemporaryPassword!2026',
          role: 'TECHNICIAN',
        })
      ).status,
    ).toBe(403);
    expect((await manager.request('PUT', '/api/v1/sla-policies', { policies: [] })).status).toBe(403);
  });

  it('enforces technician vs owner/manager workflow permissions, contract active uniqueness, and session invalidation', async () => {
    const owner = new HttpSessionClient(baseUrl);
    await owner.login('owner@techcare.example', DEMO_PASSWORD, 'techcare-solutions');

    const tech = new HttpSessionClient(baseUrl);
    const techLogin = await tech.login('alex.tech@techcare.example', DEMO_PASSWORD, 'techcare-solutions');
    const techId = techLogin.data.data.user.id;

    // Fetch ABC Technologies clientId
    const clientsRes = await owner.request<{ data: Array<{ id: string; name: string }> }>(
      'GET',
      '/api/v1/clients?search=ABC',
    );
    const abcId = clientsRes.data.data[0]!.id;

    // Creating a second ACTIVE contract for ABC Technologies must return 409
    const dupContract = await owner.request('POST', '/api/v1/contracts', {
      clientId: abcId,
      name: 'Duplicate Active Contract',
      status: 'ACTIVE',
      periodType: 'MONTHLY',
      includedMinutes: 600,
      warningThresholdPercent: 80,
      startDate: '2026-05-01',
    });
    expect(dupContract.status).toBe(409);

    // Create a test ticket, assign to Alex, resolve it, verify Alex cannot reopen (403) while Owner can
    const createdTicket = await owner.request<{ data: { id: string } }>('POST', '/api/v1/tickets', {
      clientId: abcId,
      subject: 'Security integration test ticket',
      description: 'Automated workflow verification',
      category: 'NETWORK',
      priority: 'HIGH',
    });
    expect(createdTicket.status).toBe(201);
    const ticketId = createdTicket.data.data.id;

    // Tech cannot call assign endpoint
    expect(
      (await tech.request('POST', `/api/v1/tickets/${ticketId}/assign`, { assigneeId: techId })).status,
    ).toBe(403);

    // Owner assigns to Alex
    expect(
      (await owner.request('POST', `/api/v1/tickets/${ticketId}/assign`, { assigneeId: techId })).status,
    ).toBe(200);

    // Time-entry writes and ticket-specific reads are restricted to the current assignee.
    const workDate = new Date().toISOString().slice(0, 10);
    const ownerEntry = await owner.request(
      'POST',
      `/api/v1/tickets/${ticketId}/time-entries`,
      {
        workDate,
        durationMinutes: 10,
        description: 'Owner-side security test entry',
        billable: true,
        contractEligible: true,
      },
    );
    expect(ownerEntry.status).toBe(201);

    const techEntry = await tech.request(
      'POST',
      `/api/v1/tickets/${ticketId}/time-entries`,
      {
        workDate,
        durationMinutes: 15,
        description: 'Assigned technician security test entry',
        billable: true,
        contractEligible: true,
      },
    );
    expect(techEntry.status).toBe(201);

    const technicianView = await tech.request<{
      data: Array<{ technicianId: string }>;
    }>('GET', `/api/v1/tickets/${ticketId}/time-entries`);
    expect(technicianView.status).toBe(200);
    expect(technicianView.data.data.length).toBe(1);
    expect(technicianView.data.data[0]!.technicianId).toBe(techId);

    const unassignedTicket = await owner.request<{ data: { id: string } }>('POST', '/api/v1/tickets', {
      clientId: abcId,
      subject: 'Unassigned ticket must reject technician time',
      description: 'Security integration test',
      category: 'NETWORK',
      priority: 'LOW',
    });
    expect(unassignedTicket.status).toBe(201);
    expect(
      (
        await tech.request('POST', `/api/v1/tickets/${unassignedTicket.data.data.id}/time-entries`, {
          workDate,
          durationMinutes: 5,
          description: 'Must be rejected',
          billable: true,
          contractEligible: true,
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await tech.request('GET', `/api/v1/tickets/${unassignedTicket.data.data.id}/time-entries`)
      ).status,
    ).toBe(404);

    // Tech cannot resolve without resolutionSummary (422)
    expect(
      (await tech.request('POST', `/api/v1/tickets/${ticketId}/status`, { status: 'RESOLVED' })).status,
    ).toBe(422);

    // Tech resolves with summary
    expect(
      (
        await tech.request('POST', `/api/v1/tickets/${ticketId}/status`, {
          status: 'RESOLVED',
          resolutionSummary: 'Resolved via integration test',
        })
      ).status,
    ).toBe(200);

    // Tech cannot reopen RESOLVED ticket (403)
    expect(
      (await tech.request('POST', `/api/v1/tickets/${ticketId}/status`, { status: 'OPEN' })).status,
    ).toBe(403);

    // Owner can reopen RESOLVED ticket (200)
    expect(
      (await owner.request('POST', `/api/v1/tickets/${ticketId}/status`, { status: 'OPEN' })).status,
    ).toBe(200);

    // Session invalidation on user deactivation
    const tempEmail = `temp.sec.${Date.now()}@techcare.example`;
    const newUserRes = await owner.request<{ data: { id: string } }>('POST', '/api/v1/users', {
      name: 'Temp Security User',
      email: tempEmail,
      password: 'TempPassword!2026',
      role: 'TECHNICIAN',
    });
    expect(newUserRes.status).toBe(201);
    const tempUserId = newUserRes.data.data.id;

    const tempClient = new HttpSessionClient(baseUrl);
    expect((await tempClient.login(tempEmail, 'TempPassword!2026', 'techcare-solutions')).status).toBe(200);
    expect((await tempClient.request('GET', '/api/v1/auth/me')).status).toBe(200);

    // Deactivate temp user -> immediate 401 on subsequent /auth/me
    expect((await owner.request('PATCH', `/api/v1/users/${tempUserId}`, { status: 'INACTIVE' })).status).toBe(200);
    expect((await tempClient.request('GET', '/api/v1/auth/me')).status).toBe(401);
  });
});
