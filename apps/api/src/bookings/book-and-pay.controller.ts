import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  Query,
  Headers,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { Request } from 'express';
import { BookAndPayService } from './book-and-pay.service.js';
import { JwtService } from '../auth/jwt.service.js';
import { ClubRoleGuard } from '../common/guards/club-role.guard.js';
import { ApiException } from '../common/api-exception.js';

@Controller('v1')
export class BookAndPayController {
  constructor(
    private readonly bookAndPayService: BookAndPayService,
    private readonly jwtService: JwtService,
  ) {}

  private authenticate(authHeader?: string): { sub: string; role: string; aud?: string } {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiException(
        'UNAUTHENTICATED',
        'Bearer token required',
        HttpStatus.UNAUTHORIZED,
      );
    }
    const token = authHeader.substring(7);
    const verified = this.jwtService.verifyAccessToken(token);
    if (!verified.valid || !verified.payload) {
      throw new ApiException(
        'UNAUTHENTICATED',
        'Invalid or expired access token',
        HttpStatus.UNAUTHORIZED,
      );
    }
    return verified.payload as any;
  }

  @Post('holds')
  @HttpCode(HttpStatus.CREATED)
  async createHold(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.bookAndPayService.createHold(user.sub, user.role, body);
  }

  @Post('holds/:bookingId/extend')
  @HttpCode(HttpStatus.OK)
  extendHold(
    @Param('bookingId') bookingId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.bookAndPayService.extendHold(user.sub, bookingId);
  }

  @Delete('holds/:bookingId')
  @HttpCode(HttpStatus.NO_CONTENT)
  releaseHold(
    @Param('bookingId') bookingId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    this.bookAndPayService.releaseHold(user.sub, bookingId);
  }

  @Post('bookings/:id/pay')
  @HttpCode(HttpStatus.OK)
  async payBooking(
    @Param('id') id: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.bookAndPayService.payBooking(user.sub, id, body);
  }

  @Get('bookings/:id/cancel-preview')
  @HttpCode(HttpStatus.OK)
  getCancelPreview(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.bookAndPayService.getCancelPreview(user.sub, id);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelBooking(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.bookAndPayService.cancelBookingByPlayer(user.sub, id);
  }

  @Get('bookings/:id')
  @HttpCode(HttpStatus.OK)
  getBookingDetail(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.bookAndPayService.getBookingDetail(user.sub, user.aud || 'player', id);
  }

  @Get('me/bookings')
  @HttpCode(HttpStatus.OK)
  getMyBookings(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.bookAndPayService.getPlayerBookings(user.sub);
  }

  @Post('webhooks/stripe/connect')
  @HttpCode(HttpStatus.OK)
  async handleConnectWebhook(
    @Headers('stripe-signature') sigHeader: string | undefined,
    @Body() body: any,
  ) {
    return await this.bookAndPayService.handleConnectWebhook(sigHeader, body);
  }
}

@Controller('v1/club/:clubId')
@UseGuards(ClubRoleGuard)
export class ClubScheduleController {
  constructor(private readonly bookAndPayService: BookAndPayService) {}

  @Post('stripe/connect-link')
  @HttpCode(HttpStatus.OK)
  createConnectLink(@Param('clubId') clubId: string, @Req() req: Request) {
    const payload = (req as any).staffPayload;
    if (payload?.role !== 'club_manager') {
      throw new ApiException(
        'FORBIDDEN',
        'Only club managers can generate Stripe Connect links',
        HttpStatus.FORBIDDEN,
      );
    }
    return {
      url: `https://connect.stripe.com/setup/s/${clubId}_${Date.now()}`,
    };
  }

  @Get('stripe/status')
  @HttpCode(HttpStatus.OK)
  getStripeStatus(@Param('clubId') clubId: string) {
    const acct = this.bookAndPayService.stripeAccounts.get(clubId) ?? {
      connected: false,
      chargesEnabled: false,
      payoutsEnabled: false,
      detailsSubmitted: false,
    };
    return acct;
  }

  @Get('day-sheet')
  @HttpCode(HttpStatus.OK)
  getDaySheet(@Param('clubId') clubId: string, @Query('date') date: string) {
    return this.bookAndPayService.getDaySheet(clubId, date);
  }

  @Post('blocks')
  @HttpCode(HttpStatus.OK)
  async createBlock(
    @Param('clubId') clubId: string,
    @Query('preview') preview: string | undefined,
    @Body() body: any,
  ) {
    return await this.bookAndPayService.createCourtBlock(
      clubId,
      body,
      preview === 'true',
    );
  }

  @Delete('blocks/:id')
  @HttpCode(HttpStatus.OK)
  deleteBlock(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.bookAndPayService.deleteCourtBlock(clubId, id);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancelBooking(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
  ) {
    return await this.bookAndPayService.cancelBookingByClub(clubId, id);
  }

  @Post('bookings/:id/move')
  @HttpCode(HttpStatus.OK)
  moveBooking(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @Body() body: { facilityId: string },
  ) {
    return this.bookAndPayService.moveBookingCourt(clubId, id, body?.facilityId);
  }
}
