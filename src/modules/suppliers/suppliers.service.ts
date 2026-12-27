import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupplierInvoice } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import {
  CreateSupplierInvoiceDto,
  SupplierPaymentDto,
  UpdateSupplierInvoiceDto,
} from './suppliers.dto';

export type SupplierStatus = 'paid' | 'due-today' | 'overdue' | 'pending';

const decorate = (inv: SupplierInvoice) => {
  const remaining = round2(Math.max(0, num(inv.total) - num(inv.paid)));
  const today = todayISO();
  const due = inv.dueDate ? inv.dueDate.toISOString().slice(0, 10) : null;
  const status: SupplierStatus =
    remaining <= 0 ? 'paid' : due && due < today ? 'overdue' : due === today ? 'due-today' : 'pending';
  return { ...inv, remaining, status };
};

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const invoices = await this.prisma.supplierInvoice.findMany({
      orderBy: { invoiceDate: 'desc' },
    });
    const decorated = invoices.map(decorate);
    return {
      invoices: decorated,
      totals: {
        total: round2(decorated.reduce((s, i) => s + num(i.total), 0)),
        paid: round2(decorated.reduce((s, i) => s + num(i.paid), 0)),
        remaining: round2(decorated.reduce((s, i) => s + i.remaining, 0)),
        overdueCount: decorated.filter((i) => i.status === 'overdue').length,
        dueTodayCount: decorated.filter((i) => i.status === 'due-today').length,
      },
    };
  }

  async list() {
    const invoices = await this.prisma.supplierInvoice.findMany({
      orderBy: { invoiceDate: 'desc' },
    });
    return invoices.map(decorate);
  }

  async suppliers() {
    const suppliers = await this.prisma.supplier.findMany({
      include: { invoices: true },
      orderBy: { name: 'asc' },
    });
    return suppliers.map((s) => ({
      id: s.id,
      name: s.name,
      invoicesCount: s.invoices.length,
      total: round2(s.invoices.reduce((sum, i) => sum + num(i.total), 0)),
      paid: round2(s.invoices.reduce((sum, i) => sum + num(i.paid), 0)),
      remaining: round2(
        s.invoices.reduce((sum, i) => sum + Math.max(0, num(i.total) - num(i.paid)), 0),
      ),
    }));
  }

  async create(dto: CreateSupplierInvoiceDto) {
    const paid = round2(dto.paid ?? 0);
    if (paid > dto.total) {
      throw new BadRequestException('المدفوع أكبر من إجمالي الفاتورة');
    }
    const supplier = await this.prisma.supplier.upsert({
      where: { name: dto.supplierName.trim() },
      create: { name: dto.supplierName.trim() },
      update: {},
    });
    const invoice = await this.prisma.supplierInvoice.create({
      data: {
        supplierId: supplier.id,
        supplierName: dto.supplierName.trim(),
        invoiceDate: dateOnly(dto.invoiceDate),
        material: dto.material.trim(),
        total: dto.total,
        paid,
        dueDate: dto.dueDate ? dateOnly(dto.dueDate) : null,
      },
    });
    return decorate(invoice);
  }

  async update(id: string, dto: UpdateSupplierInvoiceDto) {
    const existing = await this.mustInvoice(id);
    const total = dto.total ?? num(existing.total);
    const paid = dto.paid !== undefined ? round2(dto.paid) : num(existing.paid);
    if (paid > total) {
      throw new BadRequestException('المدفوع أكبر من إجمالي الفاتورة');
    }
    let supplierId = existing.supplierId;
    if (dto.supplierName && dto.supplierName.trim() !== existing.supplierName) {
      const supplier = await this.prisma.supplier.upsert({
        where: { name: dto.supplierName.trim() },
        create: { name: dto.supplierName.trim() },
        update: {},
      });
      supplierId = supplier.id;
    }
    const invoice = await this.prisma.supplierInvoice.update({
      where: { id },
      data: {
        supplierId,
        supplierName: dto.supplierName?.trim(),
        invoiceDate: dto.invoiceDate ? dateOnly(dto.invoiceDate) : undefined,
        material: dto.material?.trim(),
        total: dto.total,
        paid: dto.paid,
        dueDate: dto.dueDate === undefined ? undefined : dto.dueDate ? dateOnly(dto.dueDate) : null,
      },
    });
    return decorate(invoice);
  }

  async remove(id: string) {
    await this.mustInvoice(id);
    await this.prisma.supplierInvoice.delete({ where: { id } });
    return { deleted: true, id };
  }

  async addPayment(id: string, dto: SupplierPaymentDto) {
    const invoice = await this.mustInvoice(id);
    const remaining = round2(num(invoice.total) - num(invoice.paid));
    if (round2(dto.amount) > remaining) {
      throw new BadRequestException(`الدفعة أكبر من المتبقي للمورد (${remaining} ج.م)`);
    }
    const [payment, updated] = await this.prisma.$transaction([
      this.prisma.supplierPayment.create({
        data: {
          invoiceId: id,
          amount: round2(dto.amount),
          date: dateOnly(dto.date ?? todayISO()),
          note: dto.note,
        },
      }),
      this.prisma.supplierInvoice.update({
        where: { id },
        data: { paid: round2(num(invoice.paid) + dto.amount) },
      }),
    ]);
    return { payment, invoice: decorate(updated) };
  }

  private async mustInvoice(id: string) {
    const invoice = await this.prisma.supplierInvoice.findUnique({ where: { id } });
    if (!invoice) throw new NotFoundException('فاتورة المورد مش موجودة');
    return invoice;
  }
}
