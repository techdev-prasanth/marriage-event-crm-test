import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server.ts';
import { initDatabase } from '../server/db.ts';
import { createApiRouter } from '../server/routes.ts';
import express from 'express';

async function runTests() {
  const memDb = initDatabase(':memory:');
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter(() => memDb));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  let passed = 0;
  async function req(
    method: string,
    path: string,
    options: { body?: unknown; token?: string } = {}
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.token) {
      headers.Authorization = `Bearer ${options.token}`;
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, data: json };
  }

  async function test(name: string, fn: () => Promise<void>) {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  }

  let orgAManagerToken = '';
  let orgAEmployeeToken = '';
  let orgAEmployeeId = 0;
  let orgBManagerToken = '';
  let leadId = 0;

  try {
    await test('Unauthorized requests are rejected', async () => {
      const res = await req('GET', '/leads/');
      assert.equal(res.status, 401);
    });

    await test('Signup creates organization and assigns first user as manager', async () => {
      const res = await req('POST', '/auth/signup/', {
        body: {
          business_name: 'Oakwood Events',
          full_name: 'Maya Patel',
          email: 'maya@oakwood.example',
          password: 'Password123!',
          confirm_password: 'Password123!',
        },
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.user.role, 'manager');
      assert.equal(res.data.user.organization_name, 'Oakwood Events');
      assert.ok(res.data.access);
      assert.ok(res.data.refresh);
      orgAManagerToken = res.data.access;
    });

    await test('Login works and rejects wrong passwords', async () => {
      const bad = await req('POST', '/auth/token/', {
        body: { email: 'maya@oakwood.example', password: 'WrongPassword!' },
      });
      assert.equal(bad.status, 401);

      const good = await req('POST', '/auth/token/', {
        body: { email: 'maya@oakwood.example', password: 'Password123!' },
      });
      assert.equal(good.status, 200);
      assert.ok(good.data.access);
    });

    await test('Password reset validates input safely without leaking emails', async () => {
      const invalid = await req('POST', '/auth/password-reset/', {
        body: { email: 'not-an-email' },
      });
      assert.equal(invalid.status, 400);

      const valid = await req('POST', '/auth/password-reset/', {
        body: { email: 'unknown@example.com' },
      });
      assert.equal(valid.status, 200);

      const badConfirm = await req('POST', '/auth/password-reset/confirm/', {
        body: { token: 'bad-token', new_password: 'NewPassword123!', confirm_password: 'NewPassword123!' },
      });
      assert.equal(badConfirm.status, 400);
    });

    await test('Manager can create employee; employee cannot access team management', async () => {
      const createEmp = await req('POST', '/team/', {
        token: orgAManagerToken,
        body: {
          full_name: 'Sam Rivera',
          email: 'sam@oakwood.example',
          password: 'Password123!',
          role: 'employee',
        },
      });
      assert.equal(createEmp.status, 201);
      assert.equal(createEmp.data.role, 'employee');
      orgAEmployeeId = createEmp.data.id;

      const empLogin = await req('POST', '/auth/token/', {
        body: { email: 'sam@oakwood.example', password: 'Password123!' },
      });
      orgAEmployeeToken = empLogin.data.access;

      const denied = await req('GET', '/team/', { token: orgAEmployeeToken });
      assert.equal(denied.status, 403);
    });

    await test('Automatic lead scoring ignores forged frontend score and approval fields', async () => {
      const res = await req('POST', '/leads/', {
        token: orgAEmployeeToken,
        body: {
          customer_name: 'Elena Brooks',
          email: 'elena@client.example',
          phone_number: '+1 555 234 5678',
          event_type: 'wedding',
          requirements: 'Full indoor reception decor, floral arch, live acoustic trio, and catering for 180 guests.',
          event_date: '2027-06-15',
          location: 'Austin',
          full_address: '402 Congress Ave, Austin, TX',
          expected_budget: 45000,
          quoted_amount: 38000,
          lead_source: 'instagram',
          customer_responsiveness: 'responsive',
          buying_intent: 'high',
          sales_status: 'qualified',
          // Forged fields that backend must ignore:
          lead_score: 1,
          approval_status: 'approved',
        },
      });
      assert.equal(res.status, 201);
      assert.equal(res.data.lead_score, 100);
      assert.equal(res.data.priority_label, 'high');
      assert.equal(res.data.approval_status, 'draft');
      leadId = res.data.id;
    });

    await test('Employee cannot approve or reject leads even when calling API directly', async () => {
      const submit = await req('POST', `/leads/${leadId}/submit/`, { token: orgAEmployeeToken });
      assert.equal(submit.status, 200);
      assert.equal(submit.data.approval_status, 'pending_approval');

      const empApprove = await req('POST', `/leads/${leadId}/approve/`, { token: orgAEmployeeToken });
      assert.equal(empApprove.status, 403);

      const empReject = await req('POST', `/leads/${leadId}/reject/`, {
        token: orgAEmployeeToken,
        body: { reason: 'Unauthorized attempt' },
      });
      assert.equal(empReject.status, 403);
    });

    await test('Changes-requested workflow, resubmission, and manager rejection reason validation', async () => {
      const missingComment = await req('POST', `/leads/${leadId}/request-changes/`, {
        token: orgAManagerToken,
        body: { comment: '   ' },
      });
      assert.equal(missingComment.status, 400);

      const requested = await req('POST', `/leads/${leadId}/request-changes/`, {
        token: orgAManagerToken,
        body: { comment: 'Add AV lighting estimate to requirements.' },
      });
      assert.equal(requested.status, 200);
      assert.equal(requested.data.approval_status, 'changes_requested');

      const updated = await req('PATCH', `/leads/${leadId}/`, {
        token: orgAEmployeeToken,
        body: {
          quoted_amount: 40000,
          requirements: 'Full indoor reception decor, floral arch, live acoustic trio, AV lighting, and catering for 180 guests.',
          approval_status: 'approved', // Must be ignored
        },
      });
      assert.equal(updated.status, 200);
      assert.equal(updated.data.approval_status, 'changes_requested');

      const resub = await req('POST', `/leads/${leadId}/submit/`, { token: orgAEmployeeToken });
      assert.equal(resub.status, 200);
      assert.equal(resub.data.approval_status, 'pending_approval');

      const missingReason = await req('POST', `/leads/${leadId}/reject/`, {
        token: orgAManagerToken,
        body: { reason: '' },
      });
      assert.equal(missingReason.status, 400);

      const approved = await req('POST', `/leads/${leadId}/approve/`, {
        token: orgAManagerToken,
        body: { comment: 'Approved for proposal dispatch.' },
      });
      assert.equal(approved.status, 200);
      assert.equal(approved.data.approval_status, 'approved');
      assert.ok(approved.data.approved_by_name);
      assert.ok(approved.data.approval_date);

      // Cannot re-reject an already approved lead
      const reReject = await req('POST', `/leads/${leadId}/reject/`, {
        token: orgAManagerToken,
        body: { reason: 'Too late' },
      });
      assert.equal(reReject.status, 400);
    });

    await test('Cross-organization isolation blocks access to another business leads', async () => {
      const orgB = await req('POST', '/auth/signup/', {
        body: {
          business_name: 'Cedar Gala Group',
          full_name: 'Noah Kim',
          email: 'noah@cedargala.example',
          password: 'Password123!',
          confirm_password: 'Password123!',
        },
      });
      orgBManagerToken = orgB.data.access;

      const listB = await req('GET', '/leads/', { token: orgBManagerToken });
      assert.equal(listB.status, 200);
      assert.equal(listB.data.count, 0);

      const readCross = await req('GET', `/leads/${leadId}/`, { token: orgBManagerToken });
      assert.equal(readCross.status, 404);

      const histCross = await req('GET', `/leads/${leadId}/history/`, { token: orgBManagerToken });
      assert.equal(histCross.status, 404);
    });

    await test('Audit history records full lifecycle and survives lead deletion', async () => {
      const hist = await req('GET', `/leads/${leadId}/history/`, { token: orgAManagerToken });
      assert.equal(hist.status, 200);
      const actions = hist.data.map((row: any) => row.action);
      assert.deepEqual(actions, [
        'lead_created',
        'lead_submitted',
        'changes_requested',
        'lead_updated',
        'lead_resubmitted',
        'lead_approved',
      ]);

      const empDelete = await req('DELETE', `/leads/${leadId}/`, { token: orgAEmployeeToken });
      assert.equal(empDelete.status, 403);

      const mgrDelete = await req('DELETE', `/leads/${leadId}/`, { token: orgAManagerToken });
      assert.equal(mgrDelete.status, 200);

      const orgAudit = await req('GET', '/audit-logs/', { token: orgAManagerToken });
      assert.equal(orgAudit.status, 200);
      assert.equal(orgAudit.data[0].action, 'lead_deleted');
      assert.equal(orgAudit.data[0].lead_code_snapshot, 'LD-0001');
    });

    await test('Dashboard aggregates live data accurately', async () => {
      const createLow = await req('POST', '/leads/', {
        token: orgAManagerToken,
        body: {
          customer_name: 'Quick Walk-in',
          phone_number: '555-888-9999',
          event_type: 'birthday',
          requirements: 'Small dinner',
          expected_budget: 2000,
          quoted_amount: 5000,
          lead_source: 'walk_in',
          customer_responsiveness: 'unresponsive',
          buying_intent: 'low',
          assigned_to_id: orgAEmployeeId,
        },
      });
      assert.equal(createLow.status, 201);
      assert.equal(createLow.data.lead_score, 0);
      assert.equal(createLow.data.priority_label, 'low');

      const dash = await req('GET', '/dashboard/', { token: orgAManagerToken });
      assert.equal(dash.status, 200);
      assert.equal(dash.data.summary.total_leads, 1);
      assert.equal(dash.data.summary.total_quoted_amount, 5000);
      assert.equal(dash.data.summary.priority_breakdown.low, 1);
    });

    // Ensure createApp export is valid (type check sanity)
    assert.equal(typeof createApp, 'function');
    console.log(`\nALL ${passed} API TESTS PASSED.`);
  } finally {
    server.close();
    memDb.close();
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
