#!/usr/bin/env node
/**
 * API smoke tests against a RUNNING server (npm run start:dev or npm start).
 *   npm run test:api            (API_URL env overrides http://localhost:3000/api)
 * Creates its own records and deletes them again where possible.
 * A confirmed distribution + laser sessions on its own test order are cleaned
 * up too; re-run `npm run db:seed` afterwards for a pristine demo dataset.
 */
const BASE = process.env.API_URL || 'http://localhost:3000/api';
let pass = 0;
let fail = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) {
    pass++;
    console.log(`  PASS ${name}`);
  } else {
    fail++;
    failures.push(name);
    console.log(`  FAIL ${name} ${extra}`);
  }
}

async function req(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  return { status: res.status, data };
}

const today = new Date().toISOString().slice(0, 10);

async function main() {
  console.log(`Smoke tests against ${BASE}\n`);

  // ---------- auth ----------
  console.log('auth');
  const health = await req('GET', '/health');
  check('health ok', health.status === 200 && health.data.status === 'ok');

  const partner = await req('POST', '/auth/login', { body: { username: 'ahmed', password: '1234' } });
  check('partner login', partner.status === 200 && !!partner.data.accessToken && partner.data.user.role === 'partner');
  const tech = await req('POST', '/auth/login', { body: { username: 'technician', password: '1234' } });
  check('technician login', tech.status === 200 && tech.data.user.role === 'technician' && tech.data.user.name === 'أحمد جابر الصاوي');
  const acct = await req('POST', '/auth/login', { body: { username: 'accountant', password: '1234' } });
  check('accountant login', acct.status === 200 && acct.data.user.role === 'accountant');
  const wrong = await req('POST', '/auth/login', { body: { username: 'ahmed', password: 'nope' } });
  check('wrong password -> 401 + error shape', wrong.status === 401 && wrong.data.statusCode === 401 && !!wrong.data.message && !!wrong.data.error);
  const noAuth = await req('GET', '/orders');
  check('no token -> 401', noAuth.status === 401);

  const P = partner.data.accessToken;
  const T = tech.data.accessToken;
  const A = acct.data.accessToken;

  const me = await req('GET', '/auth/me', { token: P });
  check('GET /auth/me', me.status === 200 && me.data.username === 'ahmed');

  // ---------- role matrix: technician forbidden ----------
  console.log('technician forbidden (financial)');
  for (const path of ['/expenses', '/customers', '/orders', '/suppliers', '/reports/summary', '/scrap/sales', '/labor', '/users']) {
    const r = await req('GET', path, { token: T });
    check(`technician GET ${path} -> 403`, r.status === 403, `got ${r.status}`);
  }
  console.log('technician allowed');
  for (const path of ['/inventory', '/laser/today', '/scrap/remnants', '/scrap/log', '/maintenance', '/dashboard/summary']) {
    const r = await req('GET', path, { token: T });
    check(`technician GET ${path} -> 200`, r.status === 200, `got ${r.status}`);
  }
  const techDash = await req('GET', '/dashboard/summary', { token: T });
  check('technician dashboard has no money', techDash.data.month === undefined && techDash.data.distribution === undefined);
  const techScrap = await req('GET', '/scrap', { token: T });
  check('technician scrap overview hides sales', techScrap.data.sales === null && techScrap.data.totals === undefined);
  check('technician remnants have no estimatedValue', techScrap.data.remnants.every((r) => r.estimatedValue === undefined));

  // ---------- role matrix: accountant forbidden ----------
  console.log('accountant forbidden');
  const acctLaser = await req('POST', '/laser/sessions/start', { token: A, body: { machineId: 'machine-1', orderId: 'ord-2' } });
  check('accountant laser start -> 403', acctLaser.status === 403, `got ${acctLaser.status}`);
  const acctMaint = await req('GET', '/maintenance', { token: A });
  check('accountant maintenance -> 403', acctMaint.status === 403);
  const acctUsers = await req('GET', '/users', { token: A });
  check('accountant users -> 403', acctUsers.status === 403);
  const acctLaserToday = await req('GET', '/laser/today', { token: A });
  check('accountant laser today -> 403', acctLaserToday.status === 403);
  console.log('accountant allowed');
  for (const path of ['/expenses', '/orders', '/customers', '/labor', '/suppliers', '/reports/summary', '/scrap/sales']) {
    const r = await req('GET', path, { token: A });
    check(`accountant GET ${path} -> 200`, r.status === 200, `got ${r.status}`);
  }

  // ---------- seed data sanity ----------
  console.log('seed data');
  const orders = await req('GET', '/orders', { token: P });
  const ord1 = orders.data.find((o) => o.id === 'ord-1');
  check('seed ord-1 discount 24000->20000', !!ord1 && ord1.computedTotal === 24000 && ord1.finalTotal === 20000 && ord1.discountAmount === 4000 && ord1.discountPercent === 16.7);
  const expenses = await req('GET', '/expenses', { token: P });
  check('seed expenses totals', expenses.data.totals.rawTotal === 164500 && expenses.data.totals.otherTotal === 26450);
  const labor = await req('GET', '/labor', { token: P });
  check('seed partners total 100 no warning', labor.data.partners.totalPercent === 100 && labor.data.partners.percentWarning === null);
  check('seed workers monthly wage x4', labor.data.workers.find((w) => w.id === 'worker-1')?.monthlyWage === 14000);

  // ---------- order discount math + payments ----------
  console.log('orders');
  const created = await req('POST', '/orders', {
    token: P,
    body: {
      clientName: 'عميل اختبار', details: 'اختبار خصم', orderDate: today, source: 'factory',
      materialCost: 16000, operationCost: 8000, finalTotal: 20000, paid: 5000,
    },
  });
  check('order computed/discount/final 24000/4000/16.7/20000',
    created.status === 201 && created.data.computedTotal === 24000 && created.data.discountAmount === 4000 &&
    created.data.discountPercent === 16.7 && created.data.finalTotal === 20000 && created.data.remaining === 15000,
    JSON.stringify(created.data));
  const testOrderId = created.data.id;

  const byPercent = await req('POST', '/orders', {
    token: P,
    body: { clientName: 'عميل اختبار', orderDate: today, source: 'client', material: 'صاج مجلفن', thickness: 1, minutePrice: 20, minutes: 100, discountPercent: 10 },
  });
  check('order discountPercent derives final', byPercent.data.computedTotal === 2000 && byPercent.data.finalTotal === 1800 && byPercent.data.discountAmount === 200);
  await req('DELETE', `/orders/${byPercent.data.id}`, { token: P });

  const overpay = await req('POST', `/orders/${testOrderId}/payments`, { token: P, body: { amount: 15001 } });
  check('payment overpay -> 400', overpay.status === 400, `got ${overpay.status}`);
  const pay = await req('POST', `/orders/${testOrderId}/payments`, { token: P, body: { amount: 5000 } });
  check('payment ok, paid=10000 remaining=10000', pay.status === 201 && pay.data.order.paid === 10000 && pay.data.order.remaining === 10000);
  const badOrder = await req('POST', '/orders', { token: P, body: { clientName: 'x' } });
  check('validation error shape', badOrder.status === 400 && badOrder.data.statusCode === 400 && Array.isArray(badOrder.data.message));

  // ---------- expenses CRUD ----------
  console.log('expenses CRUD');
  const cat = await req('POST', '/expenses/categories', { token: P, body: { name: 'تصنيف اختبار' } });
  check('category create', cat.status === 201);
  const raw = await req('POST', '/expenses/raw', {
    token: P, body: { material: 'صاج مجلفن', thickness: 1, weightKg: 100, pricePerKg: 40, date: today },
  });
  check('raw expense total computed 4000', raw.status === 201 && raw.data.total === 4000 && raw.data.sheets === 2);
  const other = await req('POST', '/expenses/other', {
    token: A, body: { name: 'مصروف اختبار', category: 'تصنيف اختبار', amount: 123, date: today },
  });
  check('other expense create (accountant)', other.status === 201);
  await req('DELETE', `/expenses/raw/${raw.data.id}`, { token: P });
  await req('DELETE', `/expenses/other/${other.data.id}`, { token: P });
  const catDel = await req('DELETE', `/expenses/categories/${cat.data.id}`, { token: P });
  check('expenses cleanup deletes', catDel.status === 200 && catDel.data.deleted === true);

  // ---------- labor CRUD + distribution ----------
  console.log('labor');
  const worker = await req('POST', '/labor/workers', {
    token: P, body: { name: 'عامل اختبار', job: 'مساعد', startDate: today, weeklyWage: 1000 },
  });
  check('worker create monthly=4000', worker.status === 201 && worker.data.monthlyWage === 4000);
  const ev = await req('POST', `/labor/workers/${worker.data.id}/evaluations`, { token: P, body: { stars: 5, note: 'ممتاز' } });
  check('worker evaluate', ev.status === 201 && ev.data.worker.currentRating === 5);
  const arch = await req('POST', `/labor/workers/${worker.data.id}/archive`, { token: P, body: { leaveReason: 'اختبار' } });
  check('worker archive', arch.data.archived === true && !!arch.data.leaveDate);
  const rest = await req('POST', `/labor/workers/${worker.data.id}/restore`, { token: P, body: {} });
  check('worker restore', rest.data.archived === false);
  await req('DELETE', `/labor/workers/${worker.data.id}`, { token: P });

  const partnerNew = await req('POST', '/labor/partners', { token: P, body: { name: 'شريك اختبار', percent: 10 } });
  check('partner create warns total != 100', partnerNew.status === 201 && partnerNew.data.totalPercent === 110 && !!partnerNew.data.percentWarning);
  await req('DELETE', `/labor/partners/${partnerNew.data.partner.id}`, { token: P });

  const dist = await req('POST', '/labor/distributions', {
    token: P, body: { partnerId: 'partner-1', period: 'weekly', totalAmount: 10000 },
  });
  check('distribution create pending amount=4000 (40%)', dist.status === 201 && dist.data.amount === 4000 && dist.data.status === 'pending');
  const acctConfirm = await req('POST', `/labor/distributions/${dist.data.id}/confirm`, { token: A, body: {} });
  check('accountant payout confirm -> 403', acctConfirm.status === 403, `got ${acctConfirm.status}`);
  const confirmed = await req('POST', `/labor/distributions/${dist.data.id}/confirm`, { token: P, body: {} });
  check('partner payout confirm', confirmed.status === 201 && confirmed.data.status === 'confirmed' && confirmed.data.confirmedBy === 'م. أحمد');
  await req('DELETE', `/labor/distributions/${dist.data.id}`, { token: P });
  await req('PUT', '/labor/round', { token: P, body: { period: 'weekly', amount: null, paidPartnerIds: [] } });

  // ---------- inventory merge + withdrawals ----------
  console.log('inventory');
  const invBefore = await req('GET', '/inventory/materials', { token: T });
  const stk2 = invBefore.data.find((m) => m.id === 'stk-2');
  const merged = await req('POST', '/inventory/materials', {
    token: T, body: { material: 'صاج مجلفن', thickness: 2, sheets: 1, weightKg: 80, minSheets: 10 },
  });
  check('material merge-on-add', merged.status === 201 && merged.data.merged === true && merged.data.item.sheets === stk2.sheets + 1);
  await req('PATCH', '/inventory/materials/stk-2', { token: P, body: { sheets: stk2.sheets, weightKg: stk2.weightKg } });

  const overWithdraw = await req('POST', '/inventory/withdrawals', { token: T, body: { itemId: 'stk-2', qty: 9999 } });
  check('withdrawal over stock -> 400', overWithdraw.status === 400);
  const wd = await req('POST', '/inventory/withdrawals', { token: T, body: { itemId: 'stk-2', qty: 1.5, orderLabel: 'اختبار' } });
  check('withdrawal decrements stock', wd.status === 201 && wd.data.item.sheets === stk2.sheets - 1.5 && wd.data.withdrawal.by === 'أحمد جابر الصاوي');
  const wdDel = await req('DELETE', `/inventory/withdrawals/${wd.data.withdrawal.id}`, { token: T });
  check('withdrawal delete restores stock', wdDel.status === 200 && wdDel.data.item.sheets === stk2.sheets);
  await req('PATCH', '/inventory/materials/stk-2', { token: P, body: { sheets: stk2.sheets, weightKg: stk2.weightKg } });

  const spare = await req('POST', '/inventory/spare-parts', { token: P, body: { name: 'قطعة اختبار', qty: 2, unit: 'قطعة', minQty: 1 } });
  check('spare part create', spare.status === 201);
  await req('DELETE', `/inventory/spare-parts/${spare.data.id}`, { token: P });

  // ---------- laser flow ----------
  console.log('laser');
  const machine = await req('POST', '/laser/machines', { token: T, body: { name: 'ماكينة اختبار' } });
  check('machine create', machine.status === 201);
  const laserOrder = await req('POST', '/orders', {
    token: P,
    body: {
      clientName: 'عميل ليزر اختبار', details: 'قص', orderDate: today, source: 'client',
      material: 'ستانلس ستيل 304', thickness: 1.5, minutePrice: 20, minutes: 180, finalTotal: 3000, paid: 1000,
    },
  });
  check('laser order agreement computed 3600 final 3000', laserOrder.data.computedTotal === 3600 && laserOrder.data.finalTotal === 3000);
  const manual = await req('POST', '/laser/sessions/manual', {
    token: T, body: { machineId: machine.data.id, orderId: laserOrder.data.id, minutes: 100 },
  });
  check('manual session 100min', manual.status === 201 && manual.data.minutes === 100 && manual.data.source === 'manual');
  const started = await req('POST', '/laser/sessions/start', { token: T, body: { machineId: machine.data.id, orderId: laserOrder.data.id } });
  check('laser start', started.status === 201 && started.data.machine.current.status === 'running');
  const paused = await req('POST', '/laser/sessions/pause', { token: T, body: { machineId: machine.data.id, reason: 'تغيير لوح الصاج' } });
  check('laser pause records session+pause', paused.status === 201 && paused.data.machine.current.status === 'paused' && paused.data.pause.endedAt === null);
  const resumed = await req('POST', '/laser/sessions/resume', { token: T, body: { machineId: machine.data.id } });
  check('laser resume', resumed.status === 201 && resumed.data.machine.current.status === 'running');
  const finished = await req('POST', '/laser/sessions/finish-day', { token: T, body: { machineId: machine.data.id } });
  check('finish-day: minutes synced to 100', finished.status === 201 && finished.data.order.minutes === 100, JSON.stringify(finished.data.order));
  check('finish-day: computed updated 2000, final preserved 3000',
    finished.data.order.computedTotal === 2000 && finished.data.order.finalTotal === 3000 && finished.data.order.discountAmount === -1000);
  check('finish-day: machine idle', finished.data.machine.current === null);
  const laserToday = await req('GET', '/laser/today', { token: T });
  check('laser today shape', Array.isArray(laserToday.data.machines) && Array.isArray(laserToday.data.sessions) && laserToday.data.orders.every((o) => o.finalTotal === undefined));
  await req('DELETE', `/laser/machines/${machine.data.id}`, { token: P });
  await req('DELETE', `/orders/${laserOrder.data.id}`, { token: P });

  // ---------- scrap ----------
  console.log('scrap');
  const rem = await req('POST', '/scrap/remnants', {
    token: T, body: { material: 'صاج مجلفن', thickness: 2, lengthCm: 50, widthCm: 60, weightKg: 4, shelf: 'رف اختبار', source: 'اختبار' },
  });
  check('remnant create (technician)', rem.status === 201 && rem.data.status === 'available');
  const reserved = await req('POST', `/scrap/remnants/${rem.data.id}/reserve`, { token: T, body: { reservedFor: 'طلبية اختبار' } });
  check('remnant reserve', reserved.data.status === 'reserved' && reserved.data.reservedFor === 'طلبية اختبار');
  const unreserved = await req('POST', `/scrap/remnants/${rem.data.id}/unreserve`, { token: T, body: {} });
  check('remnant unreserve', unreserved.data.status === 'available');
  const used = await req('POST', `/scrap/remnants/${rem.data.id}/use`, { token: T, body: {} });
  check('remnant use', used.data.used === true && used.data.remnant.status === 'used');
  await req('DELETE', `/scrap/remnants/${rem.data.id}`, { token: P });

  const slog = await req('POST', '/scrap/log', { token: T, body: { type: 'خردة اختبار', reason: 'اختبار', weightKg: 1, date: today, source: 'اختبار' } });
  check('scrap log create', slog.status === 201);
  await req('DELETE', `/scrap/log/${slog.data.id}`, { token: P });
  const sale = await req('POST', '/scrap/sales', { token: A, body: { type: 'خردة اختبار', weightKg: 10, trader: 'تاجر اختبار', amount: 500, date: today } });
  check('scrap sale create (accountant)', sale.status === 201);
  await req('DELETE', `/scrap/sales/${sale.data.id}`, { token: P });

  // ---------- suppliers ----------
  console.log('suppliers');
  const inv = await req('POST', '/suppliers/invoices', {
    token: A, body: { supplierName: 'مورد اختبار', invoiceDate: today, material: 'خامة اختبار', total: 10000, paid: 4000 },
  });
  check('supplier invoice remaining 6000', inv.status === 201 && inv.data.remaining === 6000 && inv.data.status === 'pending');
  const supOver = await req('POST', `/suppliers/invoices/${inv.data.id}/payments`, { token: A, body: { amount: 6001 } });
  check('supplier payment overpay -> 400', supOver.status === 400);
  const supPay = await req('POST', `/suppliers/invoices/${inv.data.id}/payments`, { token: A, body: { amount: 6000 } });
  check('supplier payment settles invoice', supPay.status === 201 && supPay.data.invoice.remaining === 0 && supPay.data.invoice.status === 'paid');
  await req('DELETE', `/suppliers/invoices/${inv.data.id}`, { token: P });

  // ---------- maintenance ----------
  console.log('maintenance');
  const part = await req('POST', '/maintenance/parts', {
    token: T, body: { name: 'قطعة صيانة اختبار', installDate: today, lifeHours: 100, consumedHours: 90, technician: 'أحمد جابر الصاوي' },
  });
  check('maintenance part create', part.status === 201);
  const replaced = await req('POST', `/maintenance/parts/${part.data.id}/replace`, { token: T, body: {} });
  check('maintenance part replace resets counter + logs', replaced.data.part.consumedHours === 0 && replaced.data.logEntry.description.includes('استبدال'));
  await req('DELETE', `/maintenance/parts/${part.data.id}`, { token: P });
  const sched = await req('POST', '/maintenance/schedule', {
    token: T, body: { name: 'بند اختبار', frequency: 'يومي', progressPercent: 50, intervalHours: 20 },
  });
  check('schedule create hoursRemaining computed', sched.status === 201 && sched.data.hoursRemaining === 10);
  const done = await req('POST', `/maintenance/schedule/${sched.data.id}/done`, { token: T, body: {} });
  check('schedule done resets', done.data.item.progressPercent === 0 && done.data.item.hoursRemaining === 20);
  await req('DELETE', `/maintenance/schedule/${sched.data.id}`, { token: P });
  const mlog = await req('POST', '/maintenance/log', { token: T, body: { description: 'سجل اختبار' } });
  check('maintenance log create', mlog.status === 201);
  await req('DELETE', `/maintenance/log/${mlog.data.id}`, { token: P });

  // ---------- users ----------
  console.log('users');
  const newUser = await req('POST', '/users', { token: P, body: { username: 'smoke-user', name: 'مستخدم اختبار', role: 'technician', password: '1234' } });
  check('user create (partner)', newUser.status === 201 && newUser.data.passwordHash === undefined);
  const delSelf = await req('DELETE', '/users/u-partner', { token: P });
  check('cannot delete self -> 400', delSelf.status === 400);
  await req('DELETE', `/users/${newUser.data.id}`, { token: P });

  // ---------- reports + dashboard ----------
  console.log('reports');
  const report = await req('GET', '/reports/summary?period=all', { token: P });
  const s = report.data.summary;
  check('reports summary shape', report.status === 200 &&
    ['collected', 'expensesPaid', 'scrapRevenue', 'netApprox', 'clientRemaining', 'supplierRemaining', 'laserMinutes', 'monthlyWages'].every((k) => typeof s[k] === 'number'));
  check('reports net = collected + scrap - expenses', Math.abs(s.netApprox - (s.collected + s.scrapRevenue - s.expensesPaid)) < 0.01);
  check('reports series 6 months', Array.isArray(report.data.series) && report.data.series.length === 6);
  check('reports distributable partners split', report.data.distributable.partners.length === 3);
  const dash = await req('GET', '/dashboard/summary', { token: P });
  check('dashboard partner shape', dash.status === 200 && !!dash.data.month && !!dash.data.distribution && Array.isArray(dash.data.shortages) && !!dash.data.monthLabel);
  const badPeriod = await req('GET', '/reports/summary?period=year', { token: P });
  check('bad period -> 400', badPeriod.status === 400);

  // cleanup test order
  await req('DELETE', `/orders/${testOrderId}`, { token: P });

  console.log(`\n${pass} PASS, ${fail} FAIL`);
  if (failures.length) console.log('Failures:', failures.join(' | '));
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error('Smoke test crashed:', e.message);
  console.error('Is the server running? npm run start:dev (and DB: npm run db:start, seed: npm run db:seed)');
  process.exit(1);
});
