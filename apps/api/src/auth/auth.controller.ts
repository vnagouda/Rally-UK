import {
  Controller,
  Post,
  Get,
  Body,
  Headers,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import { JwtService } from './jwt.service.js';
import { ApiException } from '../common/api-exception.js';

@Controller('v1/auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
  ) {}

  @Post('otp/send')
  @HttpCode(HttpStatus.ACCEPTED)
  async sendOtp(@Body() body: { phone: string }, @Req() req: Request) {
    if (!body || !body.phone) {
      throw new ApiException(
        'VALIDATION_FAILED',
        "Field 'phone' is required.",
        HttpStatus.BAD_REQUEST,
      );
    }
    const ip = req.ip || req.socket.remoteAddress;
    return await this.authService.sendOtp(body.phone, ip);
  }

  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() body: { phone: string; code: string }) {
    if (!body || !body.phone || !body.code) {
      throw new ApiException(
        'VALIDATION_FAILED',
        "Fields 'phone' and 'code' are required.",
        HttpStatus.BAD_REQUEST,
      );
    }
    return await this.authService.verifyOtp(body.phone, body.code);
  }

  @Post('oauth/google')
  @HttpCode(HttpStatus.OK)
  async signInWithGoogle(
    @Body()
    body: {
      idToken?: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      dateOfBirth?: string;
      ageConfirmed18Plus?: boolean;
    },
  ) {
    if (!body || !body.idToken || typeof body.idToken !== 'string') {
      throw new ApiException(
        'VALIDATION_FAILED',
        "Field 'idToken' is required.",
        HttpStatus.BAD_REQUEST,
      );
    }
    return await this.authService.signInWithOAuth('google', body.idToken, {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      dateOfBirth: body.dateOfBirth,
      ageConfirmed18Plus: body.ageConfirmed18Plus,
    });
  }

  @Post('oauth/apple')
  @HttpCode(HttpStatus.OK)
  async signInWithApple(
    @Body()
    body: {
      idToken?: string;
      identityToken?: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      dateOfBirth?: string;
      ageConfirmed18Plus?: boolean;
    },
  ) {
    const token = body?.idToken || body?.identityToken;
    if (!token || typeof token !== 'string') {
      throw new ApiException(
        'VALIDATION_FAILED',
        "Field 'idToken' (or 'identityToken') is required.",
        HttpStatus.BAD_REQUEST,
      );
    }
    return await this.authService.signInWithOAuth('apple', token, {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      dateOfBirth: body.dateOfBirth,
      ageConfirmed18Plus: body.ageConfirmed18Plus,
    });
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Body() body: { refreshToken: string }) {
    if (!body || !body.refreshToken) {
      throw new ApiException(
        'VALIDATION_FAILED',
        "Field 'refreshToken' is required.",
        HttpStatus.BAD_REQUEST,
      );
    }
    return await this.authService.refreshTokens(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Body() body: { refreshToken: string }) {
    if (body?.refreshToken) {
      this.authService.logout(body.refreshToken);
    }
    return { success: true };
  }

  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMe(@Headers('authorization') authHeader?: string) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiException(
        'UNAUTHORIZED',
        'Missing or invalid Authorization header.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const token = authHeader.substring(7);
    const verification = this.jwtService.verifyAccessToken(token);

    if (!verification.valid || !verification.payload) {
      throw new ApiException(
        'UNAUTHORIZED',
        'Invalid or expired access token.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const user = this.authService.getUserById(verification.payload.sub);
    if (!user) {
      throw new ApiException(
        'USER_NOT_FOUND',
        'User not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    return { user };
  }
}
