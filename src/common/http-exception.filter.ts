import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

/** Consistent error shape everywhere: { statusCode, message, error } */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const b = body as Record<string, unknown>;
        message = (b.message as string | string[]) ?? exception.message;
        error = (b.error as string) ?? exception.name;
      }
      if (error === 'Internal Server Error' && status < 500) {
        error = HttpStatus[status] ?? 'Error';
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'السجل مش موجود';
        error = 'Not Found';
      } else if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'فيه سجل بنفس القيمة دي قبل كده';
        error = 'Conflict';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.BAD_REQUEST;
        message = 'مرجع مرتبط بسجل مش موجود';
        error = 'Bad Request';
      } else {
        this.logger.error(exception);
      }
    } else {
      this.logger.error(exception);
    }

    res.status(status).json({ statusCode: status, message, error });
  }
}
