import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred.';
    let details: any = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'object' && res !== null) {
        const anyRes = res as any;
        if (anyRes.error && typeof anyRes.error === 'object') {
          code = anyRes.error.code || code;
          message = anyRes.error.message || message;
          details = anyRes.error.details;
        } else if (anyRes.message) {
          message = Array.isArray(anyRes.message)
            ? anyRes.message.join(', ')
            : anyRes.message;
          code =
            anyRes.error ||
            (status === 400 ? 'VALIDATION_FAILED' : 'HTTP_ERROR');
        }
      } else if (typeof res === 'string') {
        message = res;
      }
    } else if (exception instanceof Error) {
      message = exception.message;
      if (exception.name === 'ZodError') {
        status = HttpStatus.BAD_REQUEST;
        code = 'VALIDATION_FAILED';
        details = (exception as any).issues;
      }
    }

    response.status(status).json({
      error: {
        code,
        message,
        details,
      },
    });
  }
}
