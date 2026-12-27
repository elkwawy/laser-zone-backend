/**
 * Seed: the SAME demo data the frontend ships with
 * (frontend/src/data/*.ts + auth/AuthContext.tsx), with the same ids,
 * so the UI looks identical after integration.
 *
 * Idempotent-ish: clears the demo tables and reseeds them.
 * Users are upserted by username (password reset to the demo password).
 *
 * Demo logins (password 1234 for all):
 *   ahmed / 1234       partner     م. أحمد
 *   technician / 1234  technician  أحمد جابر الصاوي
 *   accountant / 1234  accountant  المحاسب
 */
import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const todayAt = (h: number, m: number) => {
  const dt = new Date();
  dt.setHours(h, m, 0, 0);
  return dt;
};
const today = () => {
  const dt = new Date();
  const pad = (v: number) => String(v).padStart(2, '0');
  return d(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`);
};

async function main() {
  console.log('Seeding Laser Zoom demo data...');

  // ---- users (upsert; demo password 1234) ----
  const passwordHash = await bcrypt.hash('1234', 10);
  const users: { id: string; username: string; name: string; role: Role }[] = [
    { id: 'u-partner', username: 'ahmed', name: 'م. أحمد', role: Role.partner },
    { id: 'u-tech', username: 'technician', name: 'أحمد جابر الصاوي', role: Role.technician },
    { id: 'u-accountant', username: 'accountant', name: 'المحاسب', role: Role.accountant },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { username: u.username },
      create: { ...u, passwordHash },
      update: { name: u.name, role: u.role, passwordHash },
    });
  }

  // ---- clear demo tables (FK-safe order) ----
  await prisma.laserPause.deleteMany();
  await prisma.laserSession.deleteMany();
  await prisma.finishedJob.deleteMany();
  await prisma.orderPayment.deleteMany();
  await prisma.withdrawal.deleteMany();
  await prisma.evaluation.deleteMany();
  await prisma.profitDistribution.deleteMany();
  await prisma.supplierPayment.deleteMany();
  await prisma.order.deleteMany();
  await prisma.customer.deleteMany();
  await prisma.machine.deleteMany();
  await prisma.stockItem.deleteMany();
  await prisma.sparePart.deleteMany();
  await prisma.worker.deleteMany();
  await prisma.partner.deleteMany();
  await prisma.distributionRound.deleteMany();
  await prisma.remnant.deleteMany();
  await prisma.scrapLog.deleteMany();
  await prisma.scrapSale.deleteMany();
  await prisma.supplierInvoice.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.maintenancePart.deleteMany();
  await prisma.maintenanceScheduleItem.deleteMany();
  await prisma.maintenanceLog.deleteMany();
  await prisma.maintenanceBase.deleteMany();
  await prisma.rawMaterialExpense.deleteMany();
  await prisma.otherExpense.deleteMany();
  await prisma.expenseCategory.deleteMany();

  // ---- expenses ----
  const categories = [
    'خامات المصنع (ألواح)',
    'قطع غيار وصيانة',
    'فواتير ومرافق',
    'أجور وعمالة',
    'مصروفات دورية',
  ];
  for (const name of categories) {
    await prisma.expenseCategory.create({ data: { name, isDefault: true } });
  }
  await prisma.rawMaterialExpense.createMany({
    data: [
      { id: 'raw-1', material: 'صاج مجلفن', thickness: 1, weightKg: 1000, sheets: 20, pricePerKg: 40, total: 40000, date: d('2026-12-22') },
      { id: 'raw-2', material: 'ستانلس ستيل 304', thickness: 2, weightKg: 500, sheets: 12, pricePerKg: 95, total: 47500, date: d('2026-12-24') },
      { id: 'raw-3', material: 'ألمونيوم', thickness: 1.5, weightKg: 300, sheets: 8, pricePerKg: 110, total: 33000, date: d('2026-12-25') },
      { id: 'raw-4', material: 'نحاس أحمر', thickness: 1, weightKg: 200, sheets: 5, pricePerKg: 220, total: 44000, date: d('2026-12-26') },
    ],
  });
  await prisma.otherExpense.createMany({
    data: [
      { id: 'exp-1', name: 'عدسات ليزر مقاس 2 بوصة', category: 'قطع غيار وصيانة', type: 'عادية', amount: 3200, date: d('2026-12-23') },
      { id: 'exp-2', name: 'كحول وسيراميك تنظيف', category: 'قطع غيار وصيانة', type: 'عادية', amount: 1500, date: d('2026-12-24') },
      { id: 'exp-3', name: 'فاتورة كهرباء المصنع', category: 'فواتير ومرافق', type: 'دورية شهرية', amount: 6800, date: d('2026-12-20') },
      { id: 'exp-4', name: 'فاتورة إنترنت المصنع', category: 'فواتير ومرافق', type: 'دورية شهرية', amount: 450, date: d('2026-12-20') },
      { id: 'exp-5', name: 'أجور العمال الأسبوعية', category: 'أجور وعمالة', type: 'دورية أسبوعية', amount: 14500, date: d('2026-12-24') },
    ],
  });

  // ---- orders + customers ----
  const orders = [
    {
      id: 'ord-1', clientName: 'شركة النور للمقاولات', details: 'قص صاج 2 مم - 450 قطعة',
      orderDate: d('2026-12-20'), source: 'factory' as const, materialCost: 16000, operationCost: 8000,
      computedTotal: 24000, discountAmount: 4000, discountPercent: 16.7, finalTotal: 20000,
      paid: 20000, dueDate: null,
    },
    {
      id: 'ord-2', clientName: 'الورشة الهندسية (أ. أحمد)', details: 'تشكيل ستانلس 304 - 180 دقيقة',
      orderDate: d('2026-12-22'), source: 'client' as const, material: 'ستانلس ستيل 304',
      thickness: 1.5, minutePrice: 20, minutes: 180,
      computedTotal: 3600, discountAmount: 0, discountPercent: 0, finalTotal: 3600,
      paid: 1600, dueDate: d('2026-12-27'),
    },
    {
      id: 'ord-3', clientName: 'مصنع الأمل للحديد', details: 'تقطيع ألمونيوم ونحاس 1.5 مم',
      orderDate: d('2026-12-18'), source: 'factory' as const, materialCost: 25000, operationCost: 10000,
      computedTotal: 35000, discountAmount: 0, discountPercent: 0, finalTotal: 35000,
      paid: 20000, dueDate: d('2027-01-02'),
    },
    {
      id: 'ord-4', clientName: 'م. خالد عبد الرحمن', details: 'قص ليزر صاج 1 مم - 80 دقيقة',
      orderDate: d('2026-12-25'), source: 'client' as const, material: 'صاج مجلفن',
      thickness: 1, minutePrice: 20, minutes: 80,
      computedTotal: 1600, discountAmount: 0, discountPercent: 0, finalTotal: 1600,
      paid: 0, dueDate: d('2026-12-27'),
    },
    {
      id: 'ord-5', clientName: 'أولاد حسن للديكور', details: 'أعمال نحاس وزخارف 2 مم',
      orderDate: d('2026-12-21'), source: 'factory' as const, materialCost: 13000, operationCost: 5500,
      computedTotal: 18500, discountAmount: 0, discountPercent: 0, finalTotal: 18500,
      paid: 18500, dueDate: null,
    },
  ];
  for (const o of orders) {
    const customer = await prisma.customer.upsert({
      where: { name: o.clientName },
      create: { name: o.clientName },
      update: {},
    });
    await prisma.order.create({ data: { ...o, customerId: customer.id } });
  }

  // ---- labor ----
  const workers = [
    { id: 'worker-1', name: 'أحمد جابر الصاوي', job: 'فني ماكينة ليزر أساسي', startDate: d('2024-03-01'), weeklyWage: 3500, archived: false, evaluations: [{ id: 'eval-1', date: d('2026-12-15'), stars: 4, note: 'ملتزم بالمواعيد، كفاءة عالية في تشغيل الليزر' }] },
    { id: 'worker-2', name: 'محمود السيد عبد الله', job: 'فني مساعد ومناولة خامات', startDate: d('2024-05-15'), weeklyWage: 2200, archived: false, evaluations: [{ id: 'eval-2', date: d('2026-12-15'), stars: 4, note: 'دقة في جرد وسحب الألواح من المخزون' }] },
    { id: 'worker-3', name: 'كرم فتحي السعيد', job: 'فني صيانة ميكانيكية', startDate: d('2025-01-10'), weeklyWage: 2800, archived: false, evaluations: [{ id: 'eval-3', date: d('2026-12-15'), stars: 5, note: 'استجابة سريعة لأعطال الماكينات' }] },
    { id: 'worker-4', name: 'سيد عبد الرحمن حسن', job: 'عامل تشغيل ورافعات', startDate: d('2025-08-20'), weeklyWage: 2000, archived: false, evaluations: [{ id: 'eval-4', date: d('2026-12-15'), stars: 3, note: 'يحتاج تدريب إضافي على مناولة النحاس' }] },
    { id: 'worker-5', name: 'مصطفى خالد', job: 'فني مساعد', startDate: d('2024-02-12'), weeklyWage: 1800, archived: true, leaveDate: d('2026-11-01'), leaveReason: '', evaluations: [] as { id: string; date: Date; stars: number; note: string }[] },
  ];
  for (const w of workers) {
    const { evaluations, ...data } = w;
    await prisma.worker.create({
      data: { ...data, evaluations: { create: evaluations } },
    });
  }
  await prisma.partner.createMany({
    data: [
      { id: 'partner-1', name: 'الحاج محمد عبد العزيز', percent: 40 },
      { id: 'partner-2', name: 'المهندس كريم محمود', percent: 35 },
      { id: 'partner-3', name: 'أ. عصام الدين فاروق', percent: 25 },
    ],
  });
  await prisma.distributionRound.create({
    data: { id: 'current', period: 'weekly', amount: null, paidPartnerIds: [] },
  });

  // ---- inventory ----
  await prisma.stockItem.createMany({
    data: [
      { id: 'stk-1', material: 'صاج مجلفن', thickness: 1, sheets: 4, weightKg: 160, minSheets: 15 },
      { id: 'stk-2', material: 'صاج مجلفن', thickness: 2, sheets: 24, weightKg: 1920, minSheets: 10 },
      { id: 'stk-3', material: 'ستانلس ستيل 304', thickness: 1.5, sheets: 12, weightKg: 600, minSheets: 8 },
      { id: 'stk-4', material: 'ستانلس ستيل 304', thickness: 2, sheets: 16, weightKg: 1040, minSheets: 8 },
      { id: 'stk-5', material: 'ألمونيوم 1050', thickness: 1.5, sheets: 6, weightKg: 270, minSheets: 5 },
      { id: 'stk-6', material: 'نحاس أحمر', thickness: 1, sheets: 3, weightKg: 135, minSheets: 5 },
    ],
  });
  await prisma.sparePart.createMany({
    data: [
      { id: 'spr-1', name: 'عدسات ليزر مقاس 2 بوصة', qty: 1, unit: 'قطعة', minQty: 2 },
      { id: 'spr-2', name: 'سيراميك رأس الليزر', qty: 3, unit: 'قطعة', minQty: 1 },
      { id: 'spr-3', name: 'كحول تنظيف العدسات', qty: 2, unit: 'لتر', minQty: 2 },
      { id: 'spr-4', name: 'نزولات فوهات (Nozzles)', qty: 8, unit: 'قطعة', minQty: 4 },
    ],
  });

  // ---- laser (today's demo sessions, machine idle) ----
  await prisma.machine.create({
    data: { id: 'machine-1', name: 'ماكينة الليزر الأساسية #1' },
  });
  const t = today();
  await prisma.laserSession.createMany({
    data: [
      { id: 'ses-seed-1', machineId: 'machine-1', orderId: 'ord-1', date: t, startAt: todayAt(9, 15), endAt: todayAt(10, 12), minutes: 57, source: 'live', pauseReason: 'تغيير لوح الصاج' },
      { id: 'ses-seed-2', machineId: 'machine-1', orderId: 'ord-1', date: t, startAt: todayAt(10, 20), endAt: todayAt(11, 4), minutes: 44, source: 'live', pauseReason: 'راحة / تبديل وردية' },
      { id: 'ses-seed-3', machineId: 'machine-1', orderId: 'ord-2', date: t, startAt: todayAt(11, 15), endAt: todayAt(12, 0), minutes: 45, source: 'live', pauseReason: 'انقطاع الكهرباء' },
    ],
  });
  await prisma.laserPause.createMany({
    data: [
      { id: 'pau-seed-1', machineId: 'machine-1', orderId: 'ord-1', date: t, reason: 'تغيير لوح الصاج', startedAt: todayAt(10, 12), endedAt: todayAt(10, 20) },
      { id: 'pau-seed-2', machineId: 'machine-1', orderId: 'ord-1', date: t, reason: 'راحة / تبديل وردية', startedAt: todayAt(11, 4), endedAt: todayAt(11, 15) },
      { id: 'pau-seed-3', machineId: 'machine-1', orderId: 'ord-2', date: t, reason: 'انقطاع الكهرباء', startedAt: todayAt(12, 0), endedAt: todayAt(12, 25) },
    ],
  });

  // ---- scrap ----
  await prisma.remnant.createMany({
    data: [
      { id: 'rem-1', material: 'صاج مجلفن', thickness: 2, lengthCm: 50, widthCm: 120, weightKg: 9.4, shelf: 'رف الفضلات أ-1', source: 'طلبية #1024 (النور)', status: 'available' },
      { id: 'rem-2', material: 'ستانلس ستيل 304', thickness: 1.5, lengthCm: 80, widthCm: 100, weightKg: 9.6, shelf: 'رف ب-3', source: 'طلبية #1026 (الورشة)', status: 'available' },
      { id: 'rem-3', material: 'صاج مجلفن', thickness: 1, lengthCm: 40, widthCm: 70, weightKg: 2.2, shelf: 'رف أ-2', source: 'طلبية #1022 (الأمل)', status: 'reserved', reservedFor: 'طلبية #1031' },
      { id: 'rem-4', material: 'ألمونيوم 1050', thickness: 1.5, lengthCm: 60, widthCm: 90, weightKg: 2.2, shelf: 'رف ج-1', source: 'طلبية #1019 (ديكور)', status: 'available' },
      { id: 'rem-5', material: 'نحاس أحمر', thickness: 1, lengthCm: 40, widthCm: 45, weightKg: 1.6, shelf: 'رف د-2', source: 'طلبية #1025', status: 'available' },
      { id: 'rem-6', material: 'ستانلس ستيل 304', thickness: 2, lengthCm: 35, widthCm: 110, weightKg: 6.1, shelf: 'رف ب-1', source: 'طلبية #1029', status: 'reserved', reservedFor: 'طلبية #1034' },
    ],
  });
  await prisma.scrapLog.createMany({
    data: [
      { id: 'scr-1', type: 'خردة صاج 2 مم', reason: 'خطأ في قص الرسمة', weightKg: 14, date: d('2026-12-22'), source: 'طلبية النور' },
      { id: 'scr-2', type: 'خردة ستانلس 1.5 مم', reason: 'عيب خامة (التواء)', weightKg: 8, date: d('2026-12-24'), source: 'الورشة' },
      { id: 'scr-3', type: 'بواقي نحاس تالفة', reason: 'قص زائد / تجارب ضبط', weightKg: 5, date: d('2026-12-26'), source: 'تجربة ماكينة' },
    ],
  });
  await prisma.scrapSale.createMany({
    data: [
      { id: 'sal-1', type: 'خردة حديد / صاج', weightKg: 35, trader: 'الحاج رجب', amount: 1400, date: d('2026-12-21') },
      { id: 'sal-2', type: 'خردة ستانلس', weightKg: 18, trader: 'الحاج رجب', amount: 1980, date: d('2026-12-24') },
      { id: 'sal-3', type: 'خردة نحاس', weightKg: 4, trader: 'شركة خردة النصر', amount: 820, date: d('2026-12-26') },
    ],
  });

  // ---- suppliers ----
  const invoices = [
    { id: 'sup-1', supplierName: 'شركة النيل للصلب', invoiceDate: d('2026-12-18'), material: 'صاج مجلفن (أطنان وألواح 1 مم و2 مم)', total: 120000, paid: 120000, dueDate: null },
    { id: 'sup-2', supplierName: 'الدولية للستانلس ستيل', invoiceDate: d('2026-12-22'), material: 'ألواح ستانلس 304 (2 مم)', total: 95000, paid: 65000, dueDate: d('2027-01-10') },
    { id: 'sup-3', supplierName: 'مصر للألمونيوم والنحاس', invoiceDate: d('2026-12-24'), material: 'ألواح نحاس وألمونيوم', total: 65000, paid: 47000, dueDate: d('2026-12-27') },
    { id: 'sup-4', supplierName: 'الشركة المصرية للغازات والمستهلكات', invoiceDate: d('2026-12-20'), material: 'قطع غيار وعدسات ليزر وغاز', total: 22000, paid: 13000, dueDate: d('2027-01-05') },
    { id: 'sup-5', supplierName: 'مكتب التوريدات الهندسية', invoiceDate: d('2026-12-15'), material: 'كحول وسيراميك وفوهات', total: 18000, paid: 18000, dueDate: null },
  ];
  for (const inv of invoices) {
    const supplier = await prisma.supplier.upsert({
      where: { name: inv.supplierName },
      create: { name: inv.supplierName },
      update: {},
    });
    await prisma.supplierInvoice.create({ data: { ...inv, supplierId: supplier.id } });
  }

  // ---- maintenance ----
  await prisma.maintenanceBase.create({
    data: {
      id: 'current',
      baseRunHoursThisMonth: 184,
      downtimeSeed: [
        { reason: 'انقطاع الكهرباء', hours: 6.9 },
        { reason: 'تغيير لوح الصاج', hours: 4.6 },
        { reason: 'أعطال وصيانة مفاجئة', hours: 3.0 },
        { reason: 'انتظار خامات ومناولة', hours: 2.0 },
      ],
    },
  });
  await prisma.maintenancePart.createMany({
    data: [
      { id: 'part-1', name: 'عدسة ليزر 2 بوصة (Focus Lens)', installDate: d('2026-11-05'), lifeHours: 150, consumedHours: 142, technician: 'أحمد جابر الصاوي', status: 'active' },
      { id: 'part-2', name: 'نوزل نحاس 1.5 مم (Nozzle)', installDate: d('2026-12-20'), lifeHours: 200, consumedHours: 24, technician: 'كرم فتحي السعيد', status: 'active' },
      { id: 'part-3', name: 'سيراميك رأس الليزر (Ceramic Ring)', installDate: d('2026-10-12'), lifeHours: 100, consumedHours: 82, technician: 'كرم فتحي السعيد', status: 'replaced', replacedDate: d('2026-12-20') },
      { id: 'part-4', name: 'كحول ومواد تنظيف العدسات', installDate: d('2026-12-01'), lifeHours: null, consumedHours: 0, technician: 'أحمد جابر الصاوي', status: 'active', note: 'تنظيف دوري يومي' },
    ],
  });
  await prisma.maintenanceScheduleItem.createMany({
    data: [
      { id: 'sch-1', name: 'تنظيف العدسات والمرايا', frequency: 'يومي', progressPercent: 85, intervalHours: 12, hoursRemaining: 2 },
      { id: 'sch-2', name: 'فحص الشيلر ومبرد الماكينة', frequency: 'كل 100 ساعة', progressPercent: 92, intervalHours: 100, hoursRemaining: 8 },
      { id: 'sch-3', name: 'تشحيم المجرى والمحاور X/Y', frequency: 'أسبوعي', progressPercent: 45, intervalHours: 40, hoursRemaining: 22 },
      { id: 'sch-4', name: 'تنظيف فلتر الهواء ونظام الشفط', frequency: 'شهري', progressPercent: 70, intervalHours: 160, hoursRemaining: 48 },
    ],
  });
  await prisma.maintenanceLog.createMany({
    data: [
      { id: 'log-1', description: 'استبدال سيراميك رأس الليزر وتركيب نوزل نحاس جديد', date: d('2026-12-20'), technician: 'كرم فتحي السعيد', note: 'السيراميك القديم كان وصل 82 ساعة من عمره' },
      { id: 'log-2', description: 'تنظيف العدسات والمرايا وفحص محاذاة الشعاع', date: d('2026-12-15'), technician: 'أحمد جابر الصاوي' },
      { id: 'log-3', description: 'فحص الشيلر وتغيير مياه التبريد', date: d('2026-12-08'), technician: 'أحمد جابر الصاوي', note: 'حرارة المياه كانت بتعلى مع الشغل الطويل' },
    ],
  });

  console.log('Seed done: 3 users, 5 orders, 4 raw + 5 other expenses, 5 workers, 3 partners,');
  console.log('6 stock items, 4 spare parts, 1 machine + 3 sessions, 6 remnants, 5 supplier invoices,');
  console.log('4 maintenance parts, 4 schedule items, 3 log entries.');
  console.log('Logins: ahmed/1234 (partner), technician/1234, accountant/1234');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
