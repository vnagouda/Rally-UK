import { HttpException, HttpStatus } from '@nestjs/common';
import { type ErrorCode } from '@sportsapp/shared';

export class ApiException extends HttpException {
  constructor(
    public readonly code: ErrorCode | string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: any,
  ) {
    super(
      {
        error: {
          code,
          message,
          details,
        },
      },
      status,
    );
    this.message = `${code}: ${message}`;
  }
}
