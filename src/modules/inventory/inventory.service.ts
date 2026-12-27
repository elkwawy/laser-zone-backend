import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import {
  CreateSparePartDto,
  CreateStockItemDto,
  CreateWithdrawalDto,
  UpdateSparePartDto,
  UpdateStockItemDto,
} from './inventory.dto';

export const stockLabel = (material: string, thickness: number) =>
  `${material} ${Number.isInteger(thickness) ? thickness.toFixed(1) : thickness} مم`;

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [materials, spareParts, withdrawals] = await Promise.all([
      this.prisma.stockItem.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.sparePart.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.withdrawal.findMany({ orderBy: { date: 'desc' } }),
    ]);
    return { materials, spareParts, withdrawals };
  }

  // ---- materials (quantities only — no prices, technician-safe) ----
  listMaterials() {
    return this.prisma.stockItem.findMany({ orderBy: { createdAt: 'asc' } });
  }

  /** Adding the same material+thickness merges into the existing row. */
  async createMaterial(dto: CreateStockItemDto) {
    const material = dto.material.trim();
    const existing = await this.prisma.stockItem.findUnique({
      where: { material_thickness: { material, thickness: dto.thickness } },
    });
    if (existing) {
      const merged = await this.prisma.stockItem.update({
        where: { id: existing.id },
        data: {
          sheets: round2(num(existing.sheets) + dto.sheets),
          weightKg: round2(num(existing.weightKg) + dto.weightKg),
          minSheets: dto.minSheets && dto.minSheets > 0 ? dto.minSheets : existing.minSheets,
        },
      });
      return { item: merged, merged: true };
    }
    const item = await this.prisma.stockItem.create({
      data: {
        material,
        thickness: dto.thickness,
        sheets: dto.sheets,
        weightKg: dto.weightKg,
        minSheets: dto.minSheets ?? 0,
      },
    });
    return { item, merged: false };
  }

  async updateMaterial(id: string, dto: UpdateStockItemDto) {
    const existing = await this.mustMaterial(id);
    const material = dto.material?.trim() ?? existing.material;
    const thickness = dto.thickness ?? num(existing.thickness);
    if (material !== existing.material || thickness !== num(existing.thickness)) {
      const clash = await this.prisma.stockItem.findUnique({
        where: { material_thickness: { material, thickness } },
      });
      if (clash && clash.id !== id) {
        throw new ConflictException('فيه خامة بنفس الاسم والتخن في المخزون قبل كده');
      }
    }
    return this.prisma.stockItem.update({
      where: { id },
      data: {
        material: dto.material?.trim(),
        thickness: dto.thickness,
        sheets: dto.sheets,
        weightKg: dto.weightKg,
        minSheets: dto.minSheets,
      },
    });
  }

  async deleteMaterial(id: string) {
    await this.mustMaterial(id);
    await this.prisma.stockItem.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustMaterial(id: string) {
    const item = await this.prisma.stockItem.findUnique({ where: { id } });
    if (!item) throw new NotFoundException('الخامة مش موجودة في المخزون');
    return item;
  }

  // ---- spare parts (inventory) ----
  listSpareParts() {
    return this.prisma.sparePart.findMany({ orderBy: { createdAt: 'asc' } });
  }

  createSparePart(dto: CreateSparePartDto) {
    return this.prisma.sparePart.create({
      data: {
        name: dto.name.trim(),
        qty: dto.qty,
        unit: dto.unit ?? 'قطعة',
        minQty: dto.minQty ?? 0,
      },
    });
  }

  async updateSparePart(id: string, dto: UpdateSparePartDto) {
    await this.mustSparePart(id);
    return this.prisma.sparePart.update({
      where: { id },
      data: { name: dto.name?.trim(), qty: dto.qty, unit: dto.unit, minQty: dto.minQty },
    });
  }

  async deleteSparePart(id: string) {
    await this.mustSparePart(id);
    await this.prisma.sparePart.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustSparePart(id: string) {
    const part = await this.prisma.sparePart.findUnique({ where: { id } });
    if (!part) throw new NotFoundException('قطعة الغيار مش موجودة');
    return part;
  }

  // ---- withdrawals ----
  listWithdrawals() {
    return this.prisma.withdrawal.findMany({ orderBy: { date: 'desc' } });
  }

  async createWithdrawal(dto: CreateWithdrawalDto, by: string) {
    const item = await this.mustMaterial(dto.itemId);
    const available = num(item.sheets);
    if (dto.qty > available) {
      throw new BadRequestException(
        `الكمية المسحوبة أكبر من الموجود في المخزون (${available} لوح)`,
      );
    }
    // Weight follows sheets proportionally when we know the per-sheet weight.
    const perSheetKg = available > 0 ? num(item.weightKg) / available : 0;
    const [withdrawal, updatedItem] = await this.prisma.$transaction([
      this.prisma.withdrawal.create({
        data: {
          date: dateOnly(dto.date ?? todayISO()),
          itemId: item.id,
          itemLabel: stockLabel(item.material, num(item.thickness)),
          qty: dto.qty,
          orderLabel: dto.orderLabel?.trim() || 'شغل داخلي',
          by,
        },
      }),
      this.prisma.stockItem.update({
        where: { id: item.id },
        data: {
          sheets: round2(available - dto.qty),
          weightKg: round2(Math.max(0, num(item.weightKg) - perSheetKg * dto.qty)),
        },
      }),
    ]);
    return { withdrawal, item: updatedItem };
  }

  /** Deleting a withdrawal returns the quantity to stock. */
  async deleteWithdrawal(id: string) {
    const withdrawal = await this.prisma.withdrawal.findUnique({ where: { id } });
    if (!withdrawal) throw new NotFoundException('سجل السحب مش موجود');
    let restoredItem = null;
    if (withdrawal.itemId) {
      const item = await this.prisma.stockItem.findUnique({ where: { id: withdrawal.itemId } });
      if (item) {
        const sheets = num(item.sheets);
        const perSheetKg = sheets > 0 ? num(item.weightKg) / sheets : 0;
        restoredItem = await this.prisma.stockItem.update({
          where: { id: item.id },
          data: {
            sheets: round2(sheets + num(withdrawal.qty)),
            weightKg: round2(num(item.weightKg) + perSheetKg * num(withdrawal.qty)),
          },
        });
      }
    }
    await this.prisma.withdrawal.delete({ where: { id } });
    return { deleted: true, id, item: restoredItem };
  }
}
