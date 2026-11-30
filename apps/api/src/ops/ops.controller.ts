import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Headers,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { OpsService } from './ops.service.js';
import { JwtService } from '../auth/jwt.service.js';
import { ClubRoleGuard } from '../common/guards/club-role.guard.js';
import { ApiException } from '../common/api-exception.js';

@Controller('v1')
export class OpsController {
  constructor(
    private readonly opsService: OpsService,
    private readonly jwtService: JwtService,
  ) {}

  private authenticate(authHeader?: string): { sub: string; role: string } {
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

  // S5.1 Player Memberships (F22)
  @Post('memberships/link')
  @HttpCode(HttpStatus.CREATED)
  linkMembership(@Body() body: any, @Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.linkMembership(user.sub, body);
  }

  @Get('me/memberships')
  @HttpCode(HttpStatus.OK)
  getMyMemberships(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.getMyMemberships(user.sub);
  }

  // S5.2 Notifications & Preferences
  @Get('me/preferences')
  @HttpCode(HttpStatus.OK)
  getPreferences(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.getPreferences(user.sub);
  }

  @Patch('me/preferences')
  @HttpCode(HttpStatus.OK)
  updatePreferences(@Body() body: any, @Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.updatePreferences(user.sub, body);
  }

  @Get('me/notifications')
  @HttpCode(HttpStatus.OK)
  getMyNotifications(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.getMyNotifications(user.sub);
  }

  @Post('me/notifications/read-all')
  @HttpCode(HttpStatus.OK)
  markAllNotificationsRead(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.markAllNotificationsRead(user.sub);
  }

  @Post('me/notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  markNotificationRead(
    @Param('id') notificationId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.opsService.markNotificationRead(user.sub, notificationId);
  }

  // S5.3 Game Message Board (P31, F25) & Support Tickets (F26)
  @Get('games/:id/messages')
  @HttpCode(HttpStatus.OK)
  getGameMessages(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.opsService.getGameMessages(user.sub, gameId);
  }

  @Post('games/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  postGameMessage(
    @Param('id') gameId: string,
    @Body() body: { body?: string },
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.opsService.postGameMessage(user.sub, gameId, body?.body || '');
  }

  @Post('support/tickets')
  @HttpCode(HttpStatus.CREATED)
  createSupportTicket(@Body() body: any, @Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.createSupportTicket(user.sub, body);
  }

  @Get('me/tickets')
  @HttpCode(HttpStatus.OK)
  getMySupportTickets(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.getMySupportTickets(user.sub);
  }

  // S5.4 Account Deletion & GDPR Export (F19)
  @Delete('me')
  @HttpCode(HttpStatus.OK)
  deleteMyAccount(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.deleteMyAccount(user.sub);
  }

  @Post('me/data-export')
  @HttpCode(HttpStatus.OK)
  exportMyData(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.opsService.exportMyData(user.sub);
  }
}

@Controller('v1/club/:clubId')
@UseGuards(ClubRoleGuard)
export class ClubOpsController {
  constructor(private readonly opsService: OpsService) {}

  @Post('memberships/import')
  @HttpCode(HttpStatus.OK)
  importMemberships(@Param('clubId') clubId: string, @Body() body: any) {
    return this.opsService.importClubMembershipsCsv(clubId, body);
  }

  @Get('memberships')
  @HttpCode(HttpStatus.OK)
  listMemberships(@Param('clubId') clubId: string) {
    return this.opsService.getClubMemberships(clubId);
  }

  @Post('memberships/:id/approve')
  @HttpCode(HttpStatus.OK)
  approveMembership(@Param('clubId') clubId: string, @Param('id') memId: string) {
    return this.opsService.reviewClubMembership(clubId, memId, 'approve');
  }

  @Post('memberships/:id/reject')
  @HttpCode(HttpStatus.OK)
  rejectMembership(@Param('clubId') clubId: string, @Param('id') memId: string) {
    return this.opsService.reviewClubMembership(clubId, memId, 'reject');
  }

  @Get('reports/summary')
  @HttpCode(HttpStatus.OK)
  getReportSummary(@Param('clubId') clubId: string) {
    return this.opsService.getClubReportSummary(clubId);
  }

  @Get('reports/csv')
  @HttpCode(HttpStatus.OK)
  getReportCsv(@Param('clubId') clubId: string, @Res() res: Response) {
    const csv = this.opsService.getClubReportCsv(clubId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="rally-${clubId}-report.csv"`,
    );
    res.status(200).send(csv);
  }

  @Get('staff')
  @HttpCode(HttpStatus.OK)
  listStaff(@Param('clubId') clubId: string) {
    return this.opsService.listClubStaff(clubId);
  }

  @Post('staff')
  @HttpCode(HttpStatus.CREATED)
  inviteStaff(
    @Param('clubId') clubId: string,
    @Body() body: any,
    @Req() req: Request,
  ) {
    const staff = (req as any).staffPayload;
    if (staff?.role !== 'club_manager') {
      throw new ApiException(
        'FORBIDDEN',
        'Only club managers can invite staff',
        HttpStatus.FORBIDDEN,
      );
    }
    return this.opsService.inviteClubStaff(clubId, body);
  }

  @Delete('staff/:staffId')
  @HttpCode(HttpStatus.OK)
  removeStaff(
    @Param('clubId') clubId: string,
    @Param('staffId') staffId: string,
    @Req() req: Request,
  ) {
    const staff = (req as any).staffPayload;
    if (staff?.role !== 'club_manager') {
      throw new ApiException(
        'FORBIDDEN',
        'Only club managers can remove staff',
        HttpStatus.FORBIDDEN,
      );
    }
    return this.opsService.removeClubStaff(clubId, staffId);
  }
}
