import { Injectable, NotFoundException } from '@nestjs/common';
import { DistributionStatus, Worker } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import {
  ArchiveWorkerDto,
  CreateDistributionDto,
  CreateEvaluationDto,
  CreatePartnerDto,
  CreateWorkerDto,
  UpdatePartnerDto,
  UpdateRoundDto,
  UpdateWorkerDto,
} from './labor.dto';

type WorkerWithEvals = Worker & { evaluations: { stars: number; note: string }[] };
const decorateWorker = (w: WorkerWithEvals) => {
  const latest = w.evaluations[w.evaluations.length - 1];
  return {
    ...w,
    monthlyWage: round2(num(w.weeklyWage) * 4),
    currentRating: latest?.stars ?? 0,
    latestNote: latest?.note ?? '',
  };
};

@Injectable()
export class LaborService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [workers, partners, distributions, round, suggested] = await Promise.all([
      this.listWorkers(),
      this.listPartners(),
      this.listDistributions(),
      this.getRound(),
      this.suggestedDistributable(),
    ]);
    return { workers, partners, distributions, round, suggested };
  }

  /**
   * Suggested distributable amount, same formula as the frontend:
   * collected from clients - paid expenses - already distributed (confirmed),
   * never below zero. Profit split is on cash actually collected.
   */
  async suggestedDistributable() {
    const [orders, raw, other, distributed] = await Promise.all([
      this.prisma.order.aggregate({ where: { deletedAt: null }, _sum: { paid: true } }),
      this.prisma.rawMaterialExpense.aggregate({ _sum: { total: true } }),
      this.prisma.otherExpense.aggregate({ _sum: { amount: true } }),
      this.prisma.profitDistribution.aggregate({
        where: { status: DistributionStatus.confirmed },
        _sum: { amount: true },
      }),
    ]);
    const collected = round2(num(orders._sum.paid));
    const paidExpenses = round2(num(raw._sum.total) + num(other._sum.amount));
    const alreadyDistributed = round2(num(distributed._sum.amount));
    return {
      collected,
      paidExpenses,
      alreadyDistributed,
      suggested: round2(Math.max(0, collected - paidExpenses - alreadyDistributed)),
    };
  }

  // ---- workers ----
  async listWorkers() {
    const workers = await this.prisma.worker.findMany({
      include: { evaluations: { orderBy: { date: 'asc' } } },
      orderBy: [{ archived: 'asc' }, { createdAt: 'asc' }],
    });
    return workers.map(decorateWorker);
  }

  async createWorker(dto: CreateWorkerDto) {
    const worker = await this.prisma.worker.create({
      data: {
        name: dto.name.trim(),
        job: dto.job.trim(),
        startDate: dateOnly(dto.startDate),
        weeklyWage: dto.weeklyWage,
      },
      include: { evaluations: true },
    });
    return decorateWorker(worker);
  }

  async updateWorker(id: string, dto: UpdateWorkerDto) {
    await this.mustWorker(id);
    const worker = await this.prisma.worker.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        job: dto.job?.trim(),
        startDate: dto.startDate ? dateOnly(dto.startDate) : undefined,
        weeklyWage: dto.weeklyWage,
      },
      include: { evaluations: { orderBy: { date: 'asc' } } },
    });
    return decorateWorker(worker);
  }

  async deleteWorker(id: string) {
    await this.mustWorker(id);
    await this.prisma.worker.delete({ where: { id } });
    return { deleted: true, id };
  }

  async evaluate(id: string, dto: CreateEvaluationDto) {
    await this.mustWorker(id);
    const evaluation = await this.prisma.evaluation.create({
      data: {
        workerId: id,
        date: dateOnly(dto.date ?? todayISO()),
        stars: dto.stars,
        note: dto.note ?? '',
      },
    });
    const worker = await this.prisma.worker.findUniqueOrThrow({
      where: { id },
      include: { evaluations: { orderBy: { date: 'asc' } } },
    });
    return { evaluation, worker: decorateWorker(worker) };
  }

  async archiveWorker(id: string, dto: ArchiveWorkerDto) {
    await this.mustWorker(id);
    const worker = await this.prisma.worker.update({
      where: { id },
      data: {
        archived: true,
        leaveDate: dateOnly(dto.leaveDate ?? todayISO()),
        leaveReason: dto.leaveReason ?? '',
      },
      include: { evaluations: { orderBy: { date: 'asc' } } },
    });
    return decorateWorker(worker);
  }

  async restoreWorker(id: string) {
    await this.mustWorker(id);
    const worker = await this.prisma.worker.update({
      where: { id },
      data: { archived: false, leaveDate: null, leaveReason: null },
      include: { evaluations: { orderBy: { date: 'asc' } } },
    });
    return decorateWorker(worker);
  }

  private async mustWorker(id: string) {
    const worker = await this.prisma.worker.findUnique({ where: { id } });
    if (!worker) throw new NotFoundException('العامل مش موجود');
    return worker;
  }

  // ---- partners ----
  async listPartners() {
    const partners = await this.prisma.partner.findMany({ orderBy: { createdAt: 'asc' } });
    return { partners, ...this.percentWarning(partners.map((p) => num(p.percent))) };
  }

  async createPartner(dto: CreatePartnerDto) {
    const partner = await this.prisma.partner.create({
      data: { name: dto.name.trim(), percent: dto.percent },
    });
    const all = await this.prisma.partner.findMany();
    return { partner, ...this.percentWarning(all.map((p) => num(p.percent))) };
  }

  async updatePartner(id: string, dto: UpdatePartnerDto) {
    const existing = await this.prisma.partner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('الشريك مش موجود');
    const partner = await this.prisma.partner.update({
      where: { id },
      data: { name: dto.name?.trim(), percent: dto.percent },
    });
    const all = await this.prisma.partner.findMany();
    return { partner, ...this.percentWarning(all.map((p) => num(p.percent))) };
  }

  async deletePartner(id: string) {
    const existing = await this.prisma.partner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('الشريك مش موجود');
    await this.prisma.partner.delete({ where: { id } });
    const all = await this.prisma.partner.findMany();
    return { deleted: true, id, ...this.percentWarning(all.map((p) => num(p.percent))) };
  }

  private percentWarning(percents: number[]) {
    const totalPercent = round2(percents.reduce((s, p) => s + p, 0));
    return {
      totalPercent,
      percentWarning:
        totalPercent !== 100
          ? `مجموع نسب الشركاء ${totalPercent}% والمفروض يبقى 100%`
          : null,
    };
  }

  // ---- distributions ----
  listDistributions() {
    return this.prisma.profitDistribution.findMany({ orderBy: { date: 'desc' } });
  }

  async createDistribution(dto: CreateDistributionDto) {
    const partner = await this.prisma.partner.findUnique({ where: { id: dto.partnerId } });
    if (!partner) throw new NotFoundException('الشريك مش موجود');
    const amount =
      dto.amount !== undefined
        ? round2(dto.amount)
        : round2((dto.totalAmount * num(partner.percent)) / 100);
    return this.prisma.profitDistribution.create({
      data: {
        date: dateOnly(dto.date ?? todayISO()),
        period: dto.period,
        totalAmount: dto.totalAmount,
        partnerId: partner.id,
        partnerName: partner.name,
        amount,
        status: DistributionStatus.pending,
      },
    });
  }

  async confirmDistribution(id: string, confirmedBy: string) {
    const dist = await this.prisma.profitDistribution.findUnique({ where: { id } });
    if (!dist) throw new NotFoundException('التوزيعة مش موجودة');
    const updated = await this.prisma.profitDistribution.update({
      where: { id },
      data: {
        status: DistributionStatus.confirmed,
        confirmedBy,
        confirmedAt: new Date(),
        date: dateOnly(todayISO()),
      },
    });
    // Reflect the payout in the current round, like the frontend does.
    if (dist.partnerId) {
      const round = await this.getRound();
      if (!round.paidPartnerIds.includes(dist.partnerId)) {
        await this.prisma.distributionRound.update({
          where: { id: 'current' },
          data: { paidPartnerIds: [...round.paidPartnerIds, dist.partnerId] },
        });
      }
    }
    return updated;
  }

  async deleteDistribution(id: string) {
    const dist = await this.prisma.profitDistribution.findUnique({ where: { id } });
    if (!dist) throw new NotFoundException('التوزيعة مش موجودة');
    await this.prisma.profitDistribution.delete({ where: { id } });
    return { deleted: true, id };
  }

  // ---- current round ----
  async getRound() {
    return this.prisma.distributionRound.upsert({
      where: { id: 'current' },
      create: { id: 'current' },
      update: {},
    });
  }

  async updateRound(dto: UpdateRoundDto) {
    await this.getRound();
    return this.prisma.distributionRound.update({
      where: { id: 'current' },
      data: {
        period: dto.period,
        amount: dto.amount === undefined ? undefined : dto.amount,
        paidPartnerIds: dto.paidPartnerIds,
      },
    });
  }
}
