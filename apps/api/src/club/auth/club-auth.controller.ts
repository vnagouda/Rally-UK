import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { ClubAuthService } from './club-auth.service.js';
import { StaffLoginSchema } from '@sportsapp/shared';
import { ApiException } from '../../common/api-exception.js';

@Controller('v1/club/auth')
export class ClubAuthController {
  constructor(private readonly clubAuthService: ClubAuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: unknown) {
    const parsed = StaffLoginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid staff login payload',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }

    return this.clubAuthService.login(parsed.data);
  }
}
