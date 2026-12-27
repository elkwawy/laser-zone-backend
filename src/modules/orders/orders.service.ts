import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Order } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { dateOnly, num, round2, todayISO } from '../../common/serialize';
import { priceOrder } from './order-pricing';
import { CreateOrderDto, OrderPaymentDto, UpdateOrderDto } from './orders.dto';

const withRemaining = (o: Order) => ({
  ...o,
  remaining: round2(Math.max(0, num(o.finalTotal) - num(o.paid))),
});

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: { source?: string; search?: string }) {
    const orders = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        source: query.source === 'factory' || query.source === 'client' ? query.source : undefined,
        clientName: query.search ? { contains: query.search } : undefined,
      },
      orderBy: { orderDate: 'desc' },
    });
    return orders.map(withRemaining);
  }

  async get(id: string) {
    const order = await this.mustOrder(id);
    const payments = await this.prisma.orderPayment.findMany({
      where: { orderId: id },
      orderBy: { date: 'asc' },
    });
    return { ...withRemaining(order), payments };
  }

  async create(dto: CreateOrderDto) {
    const pricing = priceOrder(dto);
    const paid = round2(dto.paid ?? 0);
    if (paid > pricing.finalTotal) {
      throw new BadRequestException('المدفوع أكبر من السعر النهائي للطلبية');
    }
    const customer = await this.prisma.customer.upsert({
      where: { name: dto.clientName.trim() },
      create: { name: dto.clientName.trim() },
      update: {},
    });
    const order = await this.prisma.order.create({
      data: {
        customerId: customer.id,
        clientName: dto.clientName.trim(),
        details: dto.details ?? '',
        orderDate: dateOnly(dto.orderDate),
        source: dto.source,
        materialCost: dto.materialCost,
        operationCost: dto.operationCost,
        material: dto.material,
        thickness: dto.thickness,
        minutePrice: dto.minutePrice,
        minutes: dto.minutes,
        ...pricing,
        paid,
        dueDate: dto.dueDate ? dateOnly(dto.dueDate) : null,
      },
    });
    return withRemaining(order);
  }

  async update(id: string, dto: UpdateOrderDto) {
    const existing = await this.mustOrder(id);
    const merged = {
      source: dto.source ?? existing.source,
      materialCost: dto.materialCost ?? (existing.materialCost ? num(existing.materialCost) : undefined),
      operationCost: dto.operationCost ?? (existing.operationCost ? num(existing.operationCost) : undefined),
      minutePrice: dto.minutePrice ?? (existing.minutePrice ? num(existing.minutePrice) : undefined),
      minutes: dto.minutes ?? (existing.minutes ? num(existing.minutes) : undefined),
    };
    // Reprice only when a pricing field was sent; otherwise keep stored totals.
    const pricingTouched =
      dto.computedTotal !== undefined ||
      dto.finalTotal !== undefined ||
      dto.discountAmount !== undefined ||
      dto.discountPercent !== undefined ||
      dto.materialCost !== undefined ||
      dto.operationCost !== undefined ||
      dto.minutePrice !== undefined ||
      dto.minutes !== undefined ||
      dto.source !== undefined;
    const pricing = pricingTouched
      ? priceOrder({
          ...merged,
          computedTotal: dto.computedTotal,
          // If only costs/minutes changed, keep the agreed final (discount absorbs it),
          // matching the frontend finish-day rule. Explicit final/discount wins.
          finalTotal:
            dto.finalTotal ??
            (dto.discountAmount === undefined && dto.discountPercent === undefined
              ? num(existing.finalTotal)
              : undefined),
          discountAmount: dto.discountAmount,
          discountPercent: dto.discountPercent,
        })
      : {
          computedTotal: num(existing.computedTotal),
          discountAmount: num(existing.discountAmount),
          discountPercent: num(existing.discountPercent),
          finalTotal: num(existing.finalTotal),
        };
    const paid = dto.paid !== undefined ? round2(dto.paid) : num(existing.paid);
    if (paid > pricing.finalTotal) {
      throw new BadRequestException('المدفوع أكبر من السعر النهائي للطلبية');
    }
    let customerId = existing.customerId;
    if (dto.clientName && dto.clientName.trim() !== existing.clientName) {
      const customer = await this.prisma.customer.upsert({
        where: { name: dto.clientName.trim() },
        create: { name: dto.clientName.trim() },
        update: {},
      });
      customerId = customer.id;
    }
    const order = await this.prisma.order.update({
      where: { id },
      data: {
        customerId,
        clientName: dto.clientName?.trim(),
        details: dto.details,
        orderDate: dto.orderDate ? dateOnly(dto.orderDate) : undefined,
        source: dto.source,
        materialCost: dto.materialCost,
        operationCost: dto.operationCost,
        material: dto.material,
        thickness: dto.thickness,
        minutePrice: dto.minutePrice,
        minutes: dto.minutes,
        ...pricing,
        paid,
        dueDate: dto.dueDate === undefined ? undefined : dto.dueDate ? dateOnly(dto.dueDate) : null,
      },
    });
    return withRemaining(order);
  }

  /** Soft delete — order disappears from lists/reports but history stays. */
  async remove(id: string) {
    await this.mustOrder(id);
    await this.prisma.order.update({ where: { id }, data: { deletedAt: new Date() } });
    return { deleted: true, id };
  }

  async addPayment(id: string, dto: OrderPaymentDto) {
    const order = await this.mustOrder(id);
    const remaining = round2(num(order.finalTotal) - num(order.paid));
    if (round2(dto.amount) > remaining) {
      throw new BadRequestException(
        `الدفعة أكبر من المتبقي على الطلبية (${remaining} ج.م)`,
      );
    }
    const [payment, updated] = await this.prisma.$transaction([
      this.prisma.orderPayment.create({
        data: {
          orderId: id,
          amount: round2(dto.amount),
          date: dateOnly(dto.date ?? todayISO()),
          note: dto.note,
        },
      }),
      this.prisma.order.update({
        where: { id },
        data: { paid: round2(num(order.paid) + dto.amount) },
      }),
    ]);
    return { payment, order: withRemaining(updated) };
  }

  async customers() {
    const customers = await this.prisma.customer.findMany({
      include: { orders: { where: { deletedAt: null } } },
      orderBy: { name: 'asc' },
    });
    return customers.map((c) => ({
      id: c.id,
      name: c.name,
      ordersCount: c.orders.length,
      totalFinal: round2(c.orders.reduce((s, o) => s + num(o.finalTotal), 0)),
      totalPaid: round2(c.orders.reduce((s, o) => s + num(o.paid), 0)),
      totalRemaining: round2(
        c.orders.reduce((s, o) => s + Math.max(0, num(o.finalTotal) - num(o.paid)), 0),
      ),
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
  }

  async customer(id: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id },
      include: { orders: { where: { deletedAt: null }, orderBy: { orderDate: 'desc' } } },
    });
    if (!customer) throw new NotFoundException('العميل مش موجود');
    return { ...customer, orders: customer.orders.map(withRemaining) };
  }

  async mustOrder(id: string) {
    const order = await this.prisma.order.findFirst({ where: { id, deletedAt: null } });
    if (!order) throw new NotFoundException('الطلبية مش موجودة');
    return order;
  }
}
