import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JobStatus, LaserPause, LaserSession, Machine, SessionSource } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import { discountOf } from '../orders/order-pricing';
import {
  CreateMachineDto,
  ManualSessionDto,
  UpdateMachineDto,
  UpdateSessionDto,
} from './laser.dto';

/** Frontend SessionRecord shape: startAt/endAt as epoch ms. */
const mapSession = (s: LaserSession) => ({
  id: s.id,
  machineId: s.machineId,
  orderId: s.orderId,
  date: s.date,
  startAt: s.startAt.getTime(),
  endAt: s.endAt.getTime(),
  minutes: num(s.minutes),
  source: s.source,
  pauseReason: s.pauseReason ?? undefined,
  pauseNote: s.pauseNote ?? undefined,
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
});

const mapPause = (p: LaserPause) => ({
  id: p.id,
  machineId: p.machineId,
  orderId: p.orderId,
  date: p.date,
  reason: p.reason,
  note: p.note ?? undefined,
  startedAt: p.startedAt.getTime(),
  endedAt: p.endedAt ? p.endedAt.getTime() : null,
  createdAt: p.createdAt,
  updatedAt: p.updatedAt,
});

const mapMachine = (m: Machine) => ({
  id: m.id,
  name: m.name,
  current: m.currentOrderId
    ? {
        orderId: m.currentOrderId,
        status: m.currentStatus,
        startedAt: m.currentStartedAt ? m.currentStartedAt.getTime() : null,
        pauseReason: m.pauseReason ?? undefined,
        pauseNote: m.pauseNote ?? undefined,
        pauseStartedAt: m.pauseStartedAt ? m.pauseStartedAt.getTime() : null,
      }
    : null,
  createdAt: m.createdAt,
  updatedAt: m.updatedAt,
});

@Injectable()
export class LaserService {
  constructor(private readonly prisma: PrismaService) {}

  /** Everything the laser page needs for today, incl. a money-free order picker. */
  async today(date = todayISO()) {
    const [machines, sessions, pauses, finished, orders] = await Promise.all([
      this.prisma.machine.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.laserSession.findMany({
        where: { date: dateOnly(date) },
        orderBy: { startAt: 'asc' },
      }),
      this.prisma.laserPause.findMany({
        where: { date: dateOnly(date) },
        orderBy: { startedAt: 'asc' },
      }),
      this.prisma.finishedJob.findMany({
        where: { date: dateOnly(date) },
        orderBy: { finishedAt: 'asc' },
      }),
      // Minimal fields only: the technician picks a job without seeing prices.
      this.prisma.order.findMany({
        where: { deletedAt: null },
        select: { id: true, clientName: true, details: true, source: true, orderDate: true },
        orderBy: { orderDate: 'desc' },
      }),
    ]);
    return {
      date,
      machines: machines.map(mapMachine),
      sessions: sessions.map(mapSession),
      pauses: pauses.map(mapPause),
      finished: finished.map((f) => ({
        id: f.id,
        orderId: f.orderId,
        machineId: f.machineId,
        date: f.date,
        totalMinutes: num(f.totalMinutes),
        finishedAt: f.finishedAt.getTime(),
      })),
      orders,
    };
  }

  // ---- machines ----
  async listMachines() {
    const machines = await this.prisma.machine.findMany({ orderBy: { createdAt: 'asc' } });
    return machines.map(mapMachine);
  }

  async createMachine(dto: CreateMachineDto) {
    const machine = await this.prisma.machine.create({ data: { name: dto.name.trim() } });
    return mapMachine(machine);
  }

  async updateMachine(id: string, dto: UpdateMachineDto) {
    await this.mustMachine(id);
    const machine = await this.prisma.machine.update({
      where: { id },
      data: { name: dto.name.trim() },
    });
    return mapMachine(machine);
  }

  async deleteMachine(id: string) {
    const machine = await this.mustMachine(id);
    if (machine.currentOrderId) {
      throw new BadRequestException('الماكينة عليها شغلانة شغالة، خلصها الأول قبل الحذف');
    }
    await this.prisma.machine.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustMachine(id: string) {
    const machine = await this.prisma.machine.findUnique({ where: { id } });
    if (!machine) throw new NotFoundException('الماكينة مش موجودة');
    return machine;
  }

  private async mustOrder(id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, deletedAt: null } });
    if (!order) throw new NotFoundException('الطلبية مش موجودة');
    return order;
  }

  // ---- session control ----
  async start(machineId: string, orderId: string) {
    const machine = await this.mustMachine(machineId);
    await this.mustOrder(orderId);
    if (machine.currentStatus === JobStatus.running) {
      throw new BadRequestException('الماكينة شغالة بالفعل على شغلانة، وقفها مؤقتًا الأول');
    }
    const now = new Date();
    // Resuming after a pause closes the open pause record (same job).
    if (machine.currentStatus === JobStatus.paused && machine.currentOrderId === orderId) {
      await this.prisma.laserPause.updateMany({
        where: { machineId, endedAt: null },
        data: { endedAt: now },
      });
    }
    const updated = await this.prisma.machine.update({
      where: { id: machineId },
      data: {
        currentOrderId: orderId,
        currentStatus: JobStatus.running,
        currentStartedAt: now,
        pauseReason: null,
        pauseNote: null,
        pauseStartedAt: null,
      },
    });
    return { machine: mapMachine(updated), startedAt: now.getTime() };
  }

  async pause(machineId: string, reason: string, note?: string) {
    const machine = await this.mustMachine(machineId);
    if (machine.currentStatus !== JobStatus.running || !machine.currentStartedAt || !machine.currentOrderId) {
      throw new BadRequestException('الماكينة مش شغالة دلوقتي عشان تتوقف');
    }
    const now = new Date();
    const minutes = round2(Math.max(0, (now.getTime() - machine.currentStartedAt.getTime()) / 60000));
    const [session, pauseRecord, updated] = await this.prisma.$transaction([
      this.prisma.laserSession.create({
        data: {
          machineId,
          orderId: machine.currentOrderId,
          date: dateOnly(todayISO(now)),
          startAt: machine.currentStartedAt,
          endAt: now,
          minutes,
          source: SessionSource.live,
          pauseReason: reason,
          pauseNote: note,
        },
      }),
      this.prisma.laserPause.create({
        data: {
          machineId,
          orderId: machine.currentOrderId,
          date: dateOnly(todayISO(now)),
          reason,
          note,
          startedAt: now,
          endedAt: null,
        },
      }),
      this.prisma.machine.update({
        where: { id: machineId },
        data: {
          currentStatus: JobStatus.paused,
          currentStartedAt: null,
          pauseReason: reason,
          pauseNote: note ?? null,
          pauseStartedAt: now,
        },
      }),
    ]);
    return { session: mapSession(session), pause: mapPause(pauseRecord), machine: mapMachine(updated) };
  }

  async resume(machineId: string) {
    const machine = await this.mustMachine(machineId);
    if (machine.currentStatus !== JobStatus.paused || !machine.currentOrderId) {
      throw new BadRequestException('الماكينة مش واقفة مؤقتًا عشان تستأنف');
    }
    return this.start(machineId, machine.currentOrderId);
  }

  /**
   * Finish the job for the day: close the running stretch (if any), close any
   * open pause, record the finished job, and for client-material orders sync
   * actual minutes + computed total. The agreed finalTotal is preserved when
   * there was a discount/agreement (discount absorbs the difference); with no
   * agreement the final follows the new computed (never below what was paid).
   * This is exactly the frontend's syncOrderMinutes rule.
   */
  async finishDay(machineId: string) {
    const machine = await this.mustMachine(machineId);
    if (!machine.currentOrderId) {
      throw new BadRequestException('مفيش شغلانة شغالة على الماكينة دي');
    }
    const orderId = machine.currentOrderId;
    const now = new Date();
    const today = todayISO(now);

    if (machine.currentStatus === JobStatus.running && machine.currentStartedAt) {
      const minutes = round2(
        Math.max(0, (now.getTime() - machine.currentStartedAt.getTime()) / 60000),
      );
      await this.prisma.laserSession.create({
        data: {
          machineId,
          orderId,
          date: dateOnly(today),
          startAt: machine.currentStartedAt,
          endAt: now,
          minutes,
          source: SessionSource.live,
        },
      });
    }
    await this.prisma.laserPause.updateMany({
      where: { machineId, endedAt: null },
      data: { endedAt: now },
    });

    const todaySessions = await this.prisma.laserSession.findMany({
      where: { machineId, orderId, date: dateOnly(today) },
    });
    const jobTotalMinutes = round2(todaySessions.reduce((s, x) => s + num(x.minutes), 0));

    const [finished, updatedMachine] = await this.prisma.$transaction([
      this.prisma.finishedJob.create({
        data: {
          orderId,
          machineId,
          date: dateOnly(today),
          totalMinutes: jobTotalMinutes,
          finishedAt: now,
        },
      }),
      this.prisma.machine.update({
        where: { id: machineId },
        data: {
          currentOrderId: null,
          currentStatus: null,
          currentStartedAt: null,
          pauseReason: null,
          pauseNote: null,
          pauseStartedAt: null,
        },
      }),
    ]);

    const order = await this.syncClientOrderMinutes(orderId);
    return {
      finished: {
        id: finished.id,
        orderId,
        machineId,
        date: finished.date,
        totalMinutes: jobTotalMinutes,
        finishedAt: now.getTime(),
      },
      machine: mapMachine(updatedMachine),
      order,
    };
  }

  /** Recompute a client-material order from ALL its recorded sessions. */
  async syncClientOrderMinutes(orderId: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order || order.source !== 'client') return order;
    const sessions = await this.prisma.laserSession.findMany({ where: { orderId } });
    const totalActual = Math.round(sessions.reduce((s, x) => s + num(x.minutes), 0));
    const computedTotal = round2(num(order.minutePrice) * totalActual);
    const hadAgreement =
      num(order.discountAmount) !== 0 || num(order.finalTotal) !== num(order.computedTotal);
    const finalTotal = hadAgreement
      ? num(order.finalTotal)
      : Math.max(computedTotal, num(order.paid));
    const { amount, percent } = discountOf(computedTotal, finalTotal);
    return this.prisma.order.update({
      where: { id: orderId },
      data: {
        minutes: totalActual,
        computedTotal,
        discountAmount: amount,
        discountPercent: percent,
        finalTotal,
      },
    });
  }

  // ---- manual entry + session edit/delete ----
  async manualSession(dto: ManualSessionDto) {
    await this.mustMachine(dto.machineId);
    await this.mustOrder(dto.orderId);
    const date = dto.date ?? todayISO();
    let startAt: Date;
    let endAt: Date;
    let minutes: number;
    if (dto.minutes !== undefined) {
      minutes = round2(dto.minutes);
      const [y, m, d] = date.split('-').map(Number);
      startAt = new Date(y, m - 1, d, 9, 0, 0, 0);
      endAt = new Date(startAt.getTime() + minutes * 60000);
    } else {
      if (!dto.startTime || !dto.endTime) {
        throw new BadRequestException('ابعت وقت البداية والنهاية، أو عدد الدقايق');
      }
      const [fh, fm] = dto.startTime.split(':').map(Number);
      const [th, tm] = dto.endTime.split(':').map(Number);
      minutes = th * 60 + tm - (fh * 60 + fm);
      if (minutes <= 0) {
        throw new BadRequestException('وقت النهاية لازم يكون بعد وقت البداية، راجع الساعات');
      }
      const [y, m, d] = date.split('-').map(Number);
      startAt = new Date(y, m - 1, d, fh, fm, 0, 0);
      endAt = new Date(startAt.getTime() + minutes * 60000);
    }
    const session = await this.prisma.laserSession.create({
      data: {
        machineId: dto.machineId,
        orderId: dto.orderId,
        date: dateOnly(date),
        startAt,
        endAt,
        minutes,
        source: SessionSource.manual,
      },
    });
    return mapSession(session);
  }

  async listSessions(date?: string) {
    const sessions = await this.prisma.laserSession.findMany({
      where: date ? { date: dateOnly(date) } : undefined,
      orderBy: { startAt: 'desc' },
      take: 500,
    });
    return sessions.map(mapSession);
  }

  async updateSession(id: string, dto: UpdateSessionDto) {
    const session = await this.prisma.laserSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException('الجلسة مش موجودة');
    const updated = await this.prisma.laserSession.update({
      where: { id },
      data: {
        minutes: dto.minutes,
        endAt: new Date(session.startAt.getTime() + dto.minutes * 60000),
      },
    });
    return mapSession(updated);
  }

  async deleteSession(id: string) {
    const session = await this.prisma.laserSession.findUnique({ where: { id } });
    if (!session) throw new NotFoundException('الجلسة مش موجودة');
    await this.prisma.laserSession.delete({ where: { id } });
    return { deleted: true, id };
  }
}
