import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

const publicUser = { id: true, username: true, name: true, role: true, createdAt: true, updatedAt: true };

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.user.findMany({ select: publicUser, orderBy: { createdAt: 'asc' } });
  }

  async create(dto: CreateUserDto) {
    const exists = await this.prisma.user.findUnique({ where: { username: dto.username.trim() } });
    if (exists) throw new ConflictException('اسم المستخدم ده مستخدم قبل كده');
    return this.prisma.user.create({
      data: {
        username: dto.username.trim(),
        name: dto.name.trim(),
        role: dto.role,
        passwordHash: await bcrypt.hash(dto.password, 10),
      },
      select: publicUser,
    });
  }

  async update(id: string, dto: UpdateUserDto, currentUserId: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('المستخدم مش موجود');
    if (dto.username && dto.username.trim() !== user.username) {
      const clash = await this.prisma.user.findUnique({ where: { username: dto.username.trim() } });
      if (clash) throw new ConflictException('اسم المستخدم ده مستخدم قبل كده');
    }
    // Don't let the last partner demote themselves out of existence.
    if (dto.role && dto.role !== Role.partner && user.role === Role.partner) {
      await this.assertNotLastPartner(id, 'ما ينفعش تغير دور آخر شريك في النظام');
    }
    if (id === currentUserId && dto.role && dto.role !== Role.partner) {
      throw new BadRequestException('ما ينفعش تنزل صلاحية نفسك');
    }
    return this.prisma.user.update({
      where: { id },
      data: {
        username: dto.username?.trim(),
        name: dto.name?.trim(),
        role: dto.role,
        passwordHash: dto.password ? await bcrypt.hash(dto.password, 10) : undefined,
      },
      select: publicUser,
    });
  }

  async remove(id: string, currentUserId: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('المستخدم مش موجود');
    if (id === currentUserId) throw new BadRequestException('ما ينفعش تحذف حسابك وانت مسجل دخول بيه');
    if (user.role === Role.partner) {
      await this.assertNotLastPartner(id, 'ما ينفعش تحذف آخر شريك في النظام');
    }
    await this.prisma.user.delete({ where: { id } });
    return { deleted: true, id };
  }

  private async assertNotLastPartner(exceptId: string, message: string) {
    const others = await this.prisma.user.count({
      where: { role: Role.partner, id: { not: exceptId } },
    });
    if (others === 0) throw new BadRequestException(message);
  }
}
