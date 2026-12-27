import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2 } from '../../common/serialize';
import {
  CreateCategoryDto,
  CreateOtherExpenseDto,
  CreateRawExpenseDto,
  UpdateCategoryDto,
  UpdateOtherExpenseDto,
  UpdateRawExpenseDto,
} from './expenses.dto';

/** Same approximation as the frontend: sheets from weight + thickness. */
const calcSheets = (weightKg: number, thickness: number) =>
  Math.max(1, Math.round(weightKg / (50 * (thickness || 1))));

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [categories, rawMaterials, otherExpenses] = await Promise.all([
      this.prisma.expenseCategory.findMany({ orderBy: { createdAt: 'asc' } }),
      this.prisma.rawMaterialExpense.findMany({ orderBy: { date: 'desc' } }),
      this.prisma.otherExpense.findMany({ orderBy: { date: 'desc' } }),
    ]);
    const rawTotal = round2(rawMaterials.reduce((s, e) => s + num(e.total), 0));
    const otherTotal = round2(otherExpenses.reduce((s, e) => s + num(e.amount), 0));
    return {
      categories,
      rawMaterials,
      otherExpenses,
      totals: { rawTotal, otherTotal, grandTotal: round2(rawTotal + otherTotal) },
    };
  }

  // ---- categories ----
  listCategories() {
    return this.prisma.expenseCategory.findMany({ orderBy: { createdAt: 'asc' } });
  }

  async createCategory(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    const exists = await this.prisma.expenseCategory.findUnique({ where: { name } });
    if (exists) throw new ConflictException('التصنيف ده موجود قبل كده');
    return this.prisma.expenseCategory.create({ data: { name } });
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const cat = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('التصنيف مش موجود');
    const name = dto.name.trim();
    const clash = await this.prisma.expenseCategory.findUnique({ where: { name } });
    if (clash && clash.id !== id) throw new ConflictException('التصنيف ده موجود قبل كده');
    const updated = await this.prisma.expenseCategory.update({ where: { id }, data: { name } });
    // Keep expense rows pointing at the renamed category (frontend stores the name).
    await this.prisma.otherExpense.updateMany({
      where: { category: cat.name },
      data: { category: name },
    });
    return updated;
  }

  async deleteCategory(id: string) {
    const cat = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!cat) throw new NotFoundException('التصنيف مش موجود');
    await this.prisma.expenseCategory.delete({ where: { id } });
    return { deleted: true, id };
  }

  // ---- raw materials ----
  listRaw() {
    return this.prisma.rawMaterialExpense.findMany({ orderBy: { date: 'desc' } });
  }

  createRaw(dto: CreateRawExpenseDto) {
    return this.prisma.rawMaterialExpense.create({
      data: {
        material: dto.material.trim(),
        thickness: dto.thickness,
        weightKg: dto.weightKg,
        sheets: dto.sheets ?? calcSheets(dto.weightKg, dto.thickness),
        pricePerKg: dto.pricePerKg,
        total: dto.total ?? round2(dto.weightKg * dto.pricePerKg),
        date: dateOnly(dto.date),
      },
    });
  }

  async updateRaw(id: string, dto: UpdateRawExpenseDto) {
    await this.mustRaw(id);
    return this.prisma.rawMaterialExpense.update({
      where: { id },
      data: {
        material: dto.material?.trim(),
        thickness: dto.thickness,
        weightKg: dto.weightKg,
        sheets: dto.sheets,
        pricePerKg: dto.pricePerKg,
        total: dto.total,
        date: dto.date ? dateOnly(dto.date) : undefined,
      },
    });
  }

  async deleteRaw(id: string) {
    await this.mustRaw(id);
    await this.prisma.rawMaterialExpense.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustRaw(id: string) {
    const row = await this.prisma.rawMaterialExpense.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('مصروف الخامة مش موجود');
    return row;
  }

  // ---- other expenses ----
  listOther() {
    return this.prisma.otherExpense.findMany({ orderBy: { date: 'desc' } });
  }

  createOther(dto: CreateOtherExpenseDto) {
    return this.prisma.otherExpense.create({
      data: {
        name: dto.name.trim(),
        category: dto.category.trim(),
        type: dto.type ?? 'عادية',
        amount: dto.amount,
        date: dateOnly(dto.date),
      },
    });
  }

  async updateOther(id: string, dto: UpdateOtherExpenseDto) {
    await this.mustOther(id);
    return this.prisma.otherExpense.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        category: dto.category?.trim(),
        type: dto.type,
        amount: dto.amount,
        date: dto.date ? dateOnly(dto.date) : undefined,
      },
    });
  }

  async deleteOther(id: string) {
    await this.mustOther(id);
    await this.prisma.otherExpense.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async mustOther(id: string) {
    const row = await this.prisma.otherExpense.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('المصروف مش موجود');
    return row;
  }
}
