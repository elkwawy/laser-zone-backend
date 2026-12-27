import { Injectable, NotFoundException } from '@nestjs/common';
import { MaintenancePartStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import {
  CreateMaintenanceLogDto,
  CreateMaintenancePartDto,
  CreateScheduleItemDto,
  UpdateMaintenanceLogDto,
  UpdateMaintenancePartDto,
  UpdateScheduleItemDto,
} from './maintenance.dto';

const round1 = (n: number) => Math.round(n * 10) / 10;

@Injectable()
export class MaintenanceService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [parts, schedule, log, base, todaySessions] = await Promise.all([
      this.prisma.maintenancePart.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.maintenanceScheduleItem.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.maintenanceLog.findMany({ orderBy: { date: 'desc' } }),
      this.prisma.maintenanceBase.upsert({
        where: { id: 'current' },
        create: { id: 'current' },
        update: {},
      }),
      this.prisma.laserSession.findMany({ where: { date: dateOnly(todayISO()) } }),
    ]);
    const todayMinutes = round2(todaySessions.reduce((s, x) => s + num(x.minutes), 0));
    return {
      parts,
      schedule,
      log,
      baseRunHoursThisMonth: num(base.baseRunHoursThisMonth),
      downtimeSeed: base.downtimeSeed,
      runHoursThisMonth: round2(num(base.baseRunHoursThisMonth) + todayMinutes / 60),
      laserTodayMinutes: todayMinutes,
    };
  }

  // ---- parts ----
  listParts() {
    return this.prisma.maintenancePart.findMany({ orderBy: { createdAt: 'asc' } });
  }

  createPart(dto: CreateMaintenancePartDto) {
    return this.prisma.maintenancePart.create({
      data: {
        name: dto.name.trim(),
        installDate: dateOnly(dto.installDate),
        lifeHours: dto.lifeHours ?? null,
        consumedHours: dto.consumedHours ?? 0,
        technician: dto.technician.trim(),
        status: MaintenancePartStatus.active,
        note: dto.note,
      },
    });
  }

  async updatePart(id: string, dto: UpdateMaintenancePartDto) {
    await this.mustPart(id);
    return this.prisma.maintenancePart.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        installDate: dto.installDate ? dateOnly(dto.installDate) : undefined,
        lifeHours: dto.lifeHours === undefined ? undefined : dto.lifeHours,
        consumedHours: dto.consumedHours,
        technician: dto.technician?.trim(),
        note: dto.note,
      },
    });
  }

  async deletePart(id: string) {
    await this.mustPart(id);
    await this.prisma.maintenancePart.delete({ where: { id } });
    return { deleted: true, id };
  }

  /** Replace: counter back to zero, install date today, log entry added. */
  async replacePart(id: string, technicianName: string) {
    const part = await this.mustPart(id);
    const [updated, logEntry] = await this.prisma.$transaction([
      this.prisma.maintenancePart.update({
        where: { id },
        data: {
          consumedHours: 0,
          installDate: dateOnly(todayISO()),
          status: MaintenancePartStatus.active,
          replacedDate: null,
        },
      }),
      this.prisma.maintenanceLog.create({
        data: {
          description: `استبدال ${part.name}`,
          date: dateOnly(todayISO()),
          technician: technicianName || part.technician,
        },
      }),
    ]);
    return { part: updated, logEntry };
  }

  private async mustPart(id: string) {
    const part = await this.prisma.maintenancePart.findUnique({ where: { id } });
    if (!part) throw new NotFoundException('قطعة الصيانة مش موجودة');
    return part;
  }

  // ---- schedule ----
  listSchedule() {
    return this.prisma.maintenanceScheduleItem.findMany({ orderBy: { createdAt: 'asc' } });
  }

  createSchedule(dto: CreateScheduleItemDto) {
    const progress = dto.progressPercent ?? 0;
    return this.prisma.maintenanceScheduleItem.create({
      data: {
        name: dto.name.trim(),
        frequency: dto.frequency.trim(),
        progressPercent: progress,
        intervalHours: dto.intervalHours,
        hoursRemaining: dto.hoursRemaining ?? round1(dto.intervalHours * (1 - progress / 100)),
      },
    });
  }

  async updateSchedule(id: string, dto: UpdateScheduleItemDto) {
    const existing = await this.mustSchedule(id);
    const interval = dto.intervalHours ?? num(existing.intervalHours);
    const progress = dto.progressPercent ?? num(existing.progressPercent);
    return this.prisma.maintenanceScheduleItem.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        frequency: dto.frequency?.trim(),
        progressPercent: dto.progressPercent,
        intervalHours: dto.intervalHours,
        hoursRemaining:
          dto.hoursRemaining ??
          (dto.progressPercent !== undefined || dto.intervalHours !== undefined
            ? round1(interval * (1 - progress / 100))
            : undefined),
      },
    });
  }

  async deleteSchedule(id: string) {
    await this.mustSchedule(id);
    await this.prisma.maintenanceScheduleItem.delete({ where: { id } });
    return { deleted: true, id };
  }

  /** Mark done: progress resets, remaining = interval, log entry added. */
  async doneSchedule(id: string, technicianName: string) {
    const item = await this.mustSchedule(id);
    const [updated, logEntry] = await this.prisma.$transaction([
      this.prisma.maintenanceScheduleItem.update({
        where: { id },
        data: { progressPercent: 0, hoursRemaining: item.intervalHours },
      }),
      this.prisma.maintenanceLog.create({
        data: {
          description: `صيانة دورية: ${item.name}`,
          date: dateOnly(todayISO()),
          technician: technicianName || 'غير محدد',
        },
      }),
    ]);
    return { item: updated, logEntry };
  }

  private async mustSchedule(id: string) {
    const item = await this.prisma.maintenanceScheduleItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('بند الصيانة الدورية مش موجود');
    return item;
  }

  // ---- log ----
  listLog() {
    return this.prisma.maintenanceLog.findMany({ orderBy: { date: 'desc' } });
  }

  createLog(dto: CreateMaintenanceLogDto, fallbackTechnician: string) {
    return this.prisma.maintenanceLog.create({
      data: {
        description: dto.description.trim(),
        date: dateOnly(dto.date ?? todayISO()),
        technician: dto.technician?.trim() || fallbackTechnician,
        note: dto.note,
      },
    });
  }

  async updateLog(id: string, dto: UpdateMaintenanceLogDto) {
    await this.mustLog(id);
    return this.prisma.maintenanceLog.update({
      where: { id },
      data: {
        description: dto.description?.trim(),
        date: dto.date ? dateOnly(dto.date) : undefined,
        technician: dto.technician?.trim(),
        note: dto.note,
      },
    });
  }

  async deleteLog(id: string) {
    await this.mustLog(id);
    await this.prisma.maintenanceLog.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustLog(id: string) {
    const row = await this.prisma.maintenanceLog.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('سجل الصيانة مش موجود');
    return row;
  }
}
