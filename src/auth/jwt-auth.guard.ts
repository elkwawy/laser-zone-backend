import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from './roles.decorator';
import { AuthUser, AuthedRequest } from './auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('لازم تسجل دخول الأول');
    }
    try {
      const payload = await this.jwt.verifyAsync<AuthUser & { sub: string }>(
        header.slice('Bearer '.length),
      );
      req.user = {
        id: payload.sub,
        username: payload.username,
        name: payload.name,
        role: payload.role,
      };
    } catch {
      throw new UnauthorizedException('الجلسة انتهت أو التوكن مش صالح، سجل دخول تاني');
    }
    return true;
  }
}
