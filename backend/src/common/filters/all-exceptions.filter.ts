import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';

/**
 * Maps exceptions to a consistent JSON error envelope without leaking secrets.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Unexpected server error';
    let details: unknown;

    if (exception instanceof ZodValidationException) {
      status = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Request validation failed';
      details = exception.getResponse();
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        message = body;
      } else if (body && typeof body === 'object') {
        const record = body as Record<string, unknown>;
        message = typeof record.message === 'string' ? record.message : message;
        code = typeof record.code === 'string' ? record.code : HttpStatus[status] ?? code;
        details = record.details;
      }
    } else {
      this.logger.error(
        `Unhandled error on ${request.method} ${request.url}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const requestId = (request as Request & { requestId?: string }).requestId;
    if (status >= 500) {
      this.logger.error(
        JSON.stringify({
          msg: 'request_error',
          requestId,
          method: request.method,
          path: request.url,
          statusCode: status,
          code,
        }),
      );
    }

    response.status(status).json({
      statusCode: status,
      code,
      message,
      path: request.url,
      requestId: requestId ?? null,
      timestamp: new Date().toISOString(),
      ...(details !== undefined ? { details } : {}),
    });
  }
}
