import { Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import { LaborService } from '../labor/labor.service';
import { stockLabel } from '../inventory/inventory.service';

export type ReportPeriod = 'week' | 'month' | 'all';

const monthNames = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

/** week = last 7 days incl. today, month = current month, all = everything. */
export function periodRange(period: ReportPeriod, today = todayISO()) {
  const [y, m, d] = today.split('-').map(Number);
  const isoOf = (dt: Date) => {
    const pad = (v: number) => String(v).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  };
  if (period === 'week') return { from: isoOf(new Date(y, m - 1, d - 6)), to: today, label: 'آخر 7 أيام' };
  if (period === 'month') return { from: isoOf(new Date(y, m - 1, 1)), to: today, label: 'الشهر الحالي' };
  return { from: null as string | null, to: today, label: 'كل البيانات المسجلة' };
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly labor: LaborService,
  ) {}

  private dateWhere(range: { from: string | null; to: string }) {
    return {
      ...(range.from ? { gte: dateOnly(range.from) } : {}),
      lte: dateOnly(range.to),
    };
  }

  /** Same summary shape/formulas as frontend reports.ts summarize(). */
  async summary(period: ReportPeriod) {
    const range = periodRange(period);
    const where = this.dateWhere(range);
    const [ordersInPeriod, rawInPeriod, otherInPeriod, salesInPeriod, sessionsInPeriod,
      allOrders, allInvoices, activeWorkers] = await Promise.all([
      this.prisma.order.findMany({ where: { deletedAt: null, orderDate: where } }),
      this.prisma.rawMaterialExpense.aggregate({ where: { date: where }, _sum: { total: true } }),
      this.prisma.otherExpense.aggregate({ where: { date: where }, _sum: { amount: true } }),
      this.prisma.scrapSale.aggregate({ where: { date: where }, _sum: { amount: true } }),
      this.prisma.laserSession.findMany({ where: { date: where } }),
      this.prisma.order.findMany({ where: { deletedAt: null } }),
      this.prisma.supplierInvoice.findMany(),
      this.prisma.worker.findMany({ where: { archived: false } }),
    ]);
    const collected = round2(ordersInPeriod.reduce((s, o) => s + num(o.paid), 0));
    const expensesPaid = round2(num(rawInPeriod._sum.total) + num(otherInPeriod._sum.amount));
    const scrapRevenue = round2(num(salesInPeriod._sum.amount));
    return {
      period,
      rangeLabel: range.label,
      from: range.from,
      to: range.to,
      collected,
      expensesPaid,
      scrapRevenue,
      netApprox: round2(collected + scrapRevenue - expensesPaid),
      clientRemaining: round2(
        allOrders.reduce((s, o) => s + Math.max(0, num(o.finalTotal) - num(o.paid)), 0),
      ),
      supplierRemaining: round2(
        allInvoices.reduce((s, i) => s + Math.max(0, num(i.total) - num(i.paid)), 0),
      ),
      laserMinutes: round2(sessionsInPeriod.reduce((s, x) => s + num(x.minutes), 0)),
      laserSessions: sessionsInPeriod.length,
      monthlyWages: round2(activeWorkers.reduce((s, w) => s + num(w.weeklyWage) * 4, 0)),
      activeWorkers: activeWorkers.length,
    };
  }

  /** Last 6 months of real totals (no demo fill — empty months are zeros). */
  async monthlySeries(count = 6) {
    const now = new Date();
    // Months run in parallel: sequential months meant 24 serialized DB
    // round trips on the dashboard (very slow serverless + remote DB).
    const backs = Array.from({ length: count }, (_, i) => count - 1 - i);
    return Promise.all(backs.map(async (back) => {
      const d = new Date(now.getFullYear(), now.getMonth() - back, 1);
      const year = d.getFullYear();
      const monthIndex = d.getMonth();
      const from = dateOnly(`${year}-${String(monthIndex + 1).padStart(2, '0')}-01`);
      const to = new Date(Date.UTC(year, monthIndex + 1, 1));
      const range = { gte: from, lt: to };
      const [orders, raw, other, sales] = await Promise.all([
        this.prisma.order.findMany({ where: { deletedAt: null, orderDate: range } }),
        this.prisma.rawMaterialExpense.aggregate({ where: { date: range }, _sum: { total: true } }),
        this.prisma.otherExpense.aggregate({ where: { date: range }, _sum: { amount: true } }),
        this.prisma.scrapSale.aggregate({ where: { date: range }, _sum: { amount: true } }),
      ]);
      const collected = round2(orders.reduce((s, o) => s + num(o.paid), 0));
      const materials = round2(num(raw._sum.total));
      const expenses = round2(materials + num(other._sum.amount));
      const scrapRevenue = round2(num(sales._sum.amount));
      return {
        month: monthNames[monthIndex],
        year,
        monthIndex,
        isCurrent: back === 0,
        demo: false,
        hasRecords: orders.length > 0 || materials > 0 || expenses > materials || scrapRevenue > 0,
        collected,
        materials,
        expenses,
        scrapRevenue,
        profit: round2(collected + scrapRevenue - expenses),
      };
    }));
  }

  async distributable() {
    const [suggested, partners] = await Promise.all([
      this.labor.suggestedDistributable(),
      this.prisma.partner.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);
    return {
      collectedAll: suggested.collected,
      expensesAll: suggested.paidExpenses,
      alreadyDistributed: suggested.alreadyDistributed,
      suggested: suggested.suggested,
      partners: partners.map((p) => ({
        id: p.id,
        name: p.name,
        percent: num(p.percent),
        amount: round2((suggested.suggested * num(p.percent)) / 100),
      })),
    };
  }

  async shortages() {
    const [materials, spareParts] = await Promise.all([
      this.prisma.stockItem.findMany(),
      this.prisma.sparePart.findMany(),
    ]);
    const items: {
      item: string;
      remaining: string;
      level: 'critical' | 'low';
      percent: number;
      ratio: number;
    }[] = [];
    const push = (item: string, remaining: string, qty: number, min: number) => {
      if (qty > min * 1.5) return;
      items.push({
        item,
        remaining,
        level: qty < min ? 'critical' : 'low',
        percent: min > 0 ? Math.min(100, Math.max(0, (qty / (min * 1.5)) * 100)) : 0,
        ratio: min > 0 ? qty / min : 0,
      });
    };
    for (const m of materials) {
      push(
        stockLabel(m.material, num(m.thickness)),
        `متبقي ${num(m.sheets)} لوح (الحد الأدنى ${num(m.minSheets)})`,
        num(m.sheets),
        num(m.minSheets),
      );
    }
    for (const part of spareParts) {
      push(part.name, `متبقي ${num(part.qty)} ${part.unit} (الحد الأدنى ${num(part.minQty)})`, num(part.qty), num(part.minQty));
    }
    return items
      .sort((a, b) => (a.level === b.level ? a.ratio - b.ratio : a.level === 'critical' ? -1 : 1))
      .map(({ ratio: _ratio, ...item }) => item);
  }

  async report(period: ReportPeriod) {
    const [summary, series, distributable, shortages] = await Promise.all([
      this.summary(period),
      this.monthlySeries(),
      this.distributable(),
      this.shortages(),
    ]);
    return { summary, series, distributable, shortages };
  }

  /**
   * Dashboard numbers, role-filtered:
   * - technician: laser today + shortages only, no money at all
   * - accountant: money + shortages, no laser control data beyond minutes stat
   * - partner: everything
   */
  async dashboard(role: Role) {
    const today = todayISO();
    const [shortages, todaySessions, machines] = await Promise.all([
      this.shortages(),
      this.prisma.laserSession.findMany({ where: { date: dateOnly(today) } }),
      this.prisma.machine.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);
    const laser = {
      laserTodayMinutes: round2(todaySessions.reduce((s, x) => s + num(x.minutes), 0)),
      laserTodaySessions: todaySessions.length,
      machines: machines.map((m) => ({
        id: m.id,
        name: m.name,
        status: m.currentStatus,
        currentOrderId: m.currentOrderId,
      })),
    };
    if (role === Role.technician) {
      return { role, date: today, ...laser, shortages };
    }

    const range = periodRange('month', today);
    const where = this.dateWhere(range);
    const [month, series, distributable, rawThisMonth, otherThisMonth, dueTodayOrders] =
      await Promise.all([
        this.summary('month'),
        this.monthlySeries(),
        this.distributable(),
        this.prisma.rawMaterialExpense.aggregate({ where: { date: where }, _sum: { total: true } }),
        this.prisma.otherExpense.findMany({ where: { date: where } }),
        this.prisma.order.findMany({
          where: { deletedAt: null, dueDate: dateOnly(today) },
          orderBy: { orderDate: 'desc' },
        }),
      ]);

    const materials = round2(num(rawThisMonth._sum.total));
    const wages = round2(
      otherThisMonth.filter((e) => e.category === 'أجور وعمالة').reduce((s, e) => s + num(e.amount), 0),
    );
    const billsAndMaintenance = round2(
      otherThisMonth.filter((e) => e.category !== 'أجور وعمالة').reduce((s, e) => s + num(e.amount), 0),
    );
    const total = materials + wages + billsAndMaintenance;
    const pct = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);
    const expensePercents = {
      materials: pct(materials),
      wages: pct(wages),
      billsAndMaintenance: pct(billsAndMaintenance),
    };
    if (total > 0) {
      const diff = 100 - (expensePercents.materials + expensePercents.wages + expensePercents.billsAndMaintenance);
      const biggest = (Object.keys(expensePercents) as (keyof typeof expensePercents)[]).reduce(
        (best, key) => (expensePercents[key] > expensePercents[best] ? key : best),
        'materials' as keyof typeof expensePercents,
      );
      expensePercents[biggest] += diff;
    }

    const prev = series[series.length - 2];
    const netChangePercent =
      prev && prev.hasRecords && prev.profit !== 0
        ? Math.round(((month.netApprox - prev.profit) / Math.abs(prev.profit)) * 100)
        : null;

    const now = new Date();
    return {
      role,
      date: today,
      month,
      netChangePercent,
      expenseBreakdown: { materials, wages, billsAndMaintenance },
      expensePercents,
      dueTodayOrders: dueTodayOrders
        .filter((o) => num(o.finalTotal) - num(o.paid) > 0)
        .map((o) => ({ ...o, remaining: round2(num(o.finalTotal) - num(o.paid)) })),
      ...(role === Role.partner ? laser : { laserTodayMinutes: laser.laserTodayMinutes, laserTodaySessions: laser.laserTodaySessions }),
      distribution: distributable,
      shortages,
      series,
      monthLabel: `${monthNames[now.getMonth()]} ${now.getFullYear()}`,
    };
  }
}
