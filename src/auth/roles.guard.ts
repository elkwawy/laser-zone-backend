import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { ROLES_KEY } from './roles.decorator';
import { AuthedRequest } from './auth.types';

/**
 * Server-side enforcement of the frontend role matrix
 * (frontend/src/auth/AuthContext.tsx roleRoutes):
 * - partner: everything
 * - technician: inventory, laser, scrap (remnants/log only), maintenance, dashboard (no money)
 * - accountant: expenses, customers/orders, labor (read), inventory, scrap, suppliers, reports
 *   — no laser control, no maintenance, no users, no profit payout confirm
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.user || !roles.includes(req.user.role)) {
      throw new ForbiddenException('صلاحيتك ما تسمحش بالعملية دي');
    }
    return true;
  }
}
