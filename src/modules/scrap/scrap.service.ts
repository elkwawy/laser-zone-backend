import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Remnant, RemnantStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2 } from '../../common/serialize';
import {
  CreateRemnantDto,
  CreateScrapLogDto,
  CreateScrapSaleDto,
  ReserveRemnantDto,
  UpdateRemnantDto,
  UpdateScrapLogDto,
  UpdateScrapSaleDto,
} from './scrap.dto';

/** Estimated scrap kg price per material — same table as the frontend. */
export const scrapKgPrice = (material: string): number => {
  if (material.includes('ستانلس')) return 95;
  if (material.includes('ألمونيوم')) return 110;
  if (material.includes('نحاس')) return 220;
  if (material.includes('صاج')) return 40;
  return 0;
};

const decorateRemnant = (r: Remnant, includeValue: boolean) => ({
  ...r,
  ...(includeValue
    ? { estimatedValue: round2(num(r.weightKg) * scrapKgPrice(r.material)) }
    : {}),
});

@Injectable()
export class ScrapService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Overview. Technician sees remnants + scrap log but NOT sales/revenue,
   * and remnant values (money) are stripped for the technician too.
   */
  async overview(role: Role) {
    const canSeeMoney = role !== Role.technician;
    const [remnants, scrapLog, sales] = await Promise.all([
      this.prisma.remnant.findMany({
        where: { status: { not: RemnantStatus.used } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.scrapLog.findMany({ orderBy: { date: 'desc' } }),
      canSeeMoney
        ? this.prisma.scrapSale.findMany({ orderBy: { date: 'desc' } })
        : Promise.resolve(null),
    ]);
    return {
      remnants: remnants.map((r) => decorateRemnant(r, canSeeMoney)),
      scrapLog,
      sales,
      ...(canSeeMoney && sales
        ? {
            totals: {
              salesRevenue: round2(sales.reduce((s, x) => s + num(x.amount), 0)),
              remnantsValue: round2(
                remnants.reduce((s, r) => s + num(r.weightKg) * scrapKgPrice(r.material), 0),
              ),
            },
          }
        : {}),
    };
  }

  // ---- remnants ----
  async listRemnants(role: Role) {
    const remnants = await this.prisma.remnant.findMany({
      where: { status: { not: RemnantStatus.used } },
      orderBy: { createdAt: 'asc' },
    });
    return remnants.map((r) => decorateRemnant(r, role !== Role.technician));
  }

  async createRemnant(dto: CreateRemnantDto, role: Role) {
    const remnant = await this.prisma.remnant.create({
      data: {
        material: dto.material.trim(),
        thickness: dto.thickness,
        lengthCm: dto.lengthCm,
        widthCm: dto.widthCm,
        weightKg: dto.weightKg,
        shelf: dto.shelf.trim(),
        source: dto.source.trim(),
        status: RemnantStatus.available,
      },
    });
    return decorateRemnant(remnant, role !== Role.technician);
  }

  async updateRemnant(id: string, dto: UpdateRemnantDto, role: Role) {
    await this.mustRemnant(id);
    const remnant = await this.prisma.remnant.update({
      where: { id },
      data: {
        material: dto.material?.trim(),
        thickness: dto.thickness,
        lengthCm: dto.lengthCm,
        widthCm: dto.widthCm,
        weightKg: dto.weightKg,
        shelf: dto.shelf?.trim(),
        source: dto.source?.trim(),
      },
    });
    return decorateRemnant(remnant, role !== Role.technician);
  }

  async deleteRemnant(id: string) {
    await this.mustRemnant(id);
    await this.prisma.remnant.delete({ where: { id } });
    return { deleted: true, id };
  }

  async reserve(id: string, dto: ReserveRemnantDto, role: Role) {
    const remnant = await this.mustRemnant(id);
    if (remnant.status === RemnantStatus.used) {
      throw new BadRequestException('الفضلة دي اتستخدمت خلاص');
    }
    const updated = await this.prisma.remnant.update({
      where: { id },
      data: { status: RemnantStatus.reserved, reservedFor: dto.reservedFor.trim() },
    });
    return decorateRemnant(updated, role !== Role.technician);
  }

  async unreserve(id: string, role: Role) {
    await this.mustRemnant(id);
    const updated = await this.prisma.remnant.update({
      where: { id },
      data: { status: RemnantStatus.available, reservedFor: null },
    });
    return decorateRemnant(updated, role !== Role.technician);
  }

  /** Using a remnant removes it from stock (kept as a used record). */
  async use(id: string) {
    const remnant = await this.mustRemnant(id);
    if (remnant.status === RemnantStatus.used) {
      throw new BadRequestException('الفضلة دي اتستخدمت خلاص');
    }
    const updated = await this.prisma.remnant.update({
      where: { id },
      data: { status: RemnantStatus.used, usedAt: new Date(), reservedFor: null },
    });
    return { used: true, remnant: updated };
  }

  private async mustRemnant(id: string) {
    const remnant = await this.prisma.remnant.findUnique({ where: { id } });
    if (!remnant) throw new NotFoundException('الفضلة مش موجودة');
    return remnant;
  }

  // ---- scrap log ----
  listLog() {
    return this.prisma.scrapLog.findMany({ orderBy: { date: 'desc' } });
  }

  createLog(dto: CreateScrapLogDto) {
    return this.prisma.scrapLog.create({
      data: {
        type: dto.type.trim(),
        reason: dto.reason.trim(),
        weightKg: dto.weightKg,
        date: dateOnly(dto.date),
        source: dto.source.trim(),
      },
    });
  }

  async updateLog(id: string, dto: UpdateScrapLogDto) {
    await this.mustLog(id);
    return this.prisma.scrapLog.update({
      where: { id },
      data: {
        type: dto.type?.trim(),
        reason: dto.reason?.trim(),
        weightKg: dto.weightKg,
        date: dto.date ? dateOnly(dto.date) : undefined,
        source: dto.source?.trim(),
      },
    });
  }

  async deleteLog(id: string) {
    await this.mustLog(id);
    await this.prisma.scrapLog.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustLog(id: string) {
    const row = await this.prisma.scrapLog.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('سجل الهالك مش موجود');
    return row;
  }

  // ---- scrap sales (money — partner/accountant only, enforced in controller) ----
  listSales() {
    return this.prisma.scrapSale.findMany({ orderBy: { date: 'desc' } });
  }

  createSale(dto: CreateScrapSaleDto) {
    return this.prisma.scrapSale.create({
      data: {
        type: dto.type.trim(),
        weightKg: dto.weightKg,
        trader: dto.trader.trim(),
        amount: dto.amount,
        date: dateOnly(dto.date),
      },
    });
  }

  async updateSale(id: string, dto: UpdateScrapSaleDto) {
    await this.mustSale(id);
    return this.prisma.scrapSale.update({
      where: { id },
      data: {
        type: dto.type?.trim(),
        weightKg: dto.weightKg,
        trader: dto.trader?.trim(),
        amount: dto.amount,
        date: dto.date ? dateOnly(dto.date) : undefined,
      },
    });
  }

  async deleteSale(id: string) {
    await this.mustSale(id);
    await this.prisma.scrapSale.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustSale(id: string) {
    const row = await this.prisma.scrapSale.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('عملية بيع الخردة مش موجودة');
    return row;
  }
}
