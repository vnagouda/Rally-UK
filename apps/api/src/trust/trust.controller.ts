import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { TrustService } from './trust.service.js';
import { JwtService } from '../auth/jwt.service.js';
import { ApiException } from '../common/api-exception.js';
import type { ReportStatus } from '@sportsapp/shared';

@Controller('v1')
export class TrustController {
  constructor(
    private readonly trustService: TrustService,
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

  private optionalAuthenticate(
    authHeader?: string,
  ): { sub: string; role: string; aud?: string } | undefined {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return undefined;
    }
    const token = authHeader.substring(7);
    const verified = this.jwtService.verifyAccessToken(token);
    if (!verified.valid || !verified.payload) {
      return undefined;
    }
    return verified.payload as any;
  }

  private authenticatePlatformAdmin(authHeader?: string): { sub: string; role: string } {
    const payload = this.authenticate(authHeader);
    if (payload.role !== 'platform_admin') {
      throw new ApiException(
        'FORBIDDEN',
        'Platform Admin role with TOTP verification required',
        HttpStatus.FORBIDDEN,
      );
    }
    return payload;
  }

  // S4.1: Post-Game Rating Form
  @Get('games/:id/rating-form')
  @HttpCode(HttpStatus.OK)
  getRatingForm(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.trustService.getRatingForm(user.sub, gameId);
  }

  // S4.1: Submit / Edit Peer Ratings & No-Show Flags
  @Post('games/:id/ratings')
  @HttpCode(HttpStatus.CREATED)
  submitRatings(
    @Param('id') gameId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.trustService.submitRatings(user.sub, gameId, body);
  }

  // S4.2: User Blocking (R-SAF-5)
  @Post('users/:id/block')
  @HttpCode(HttpStatus.CREATED)
  blockUser(
    @Param('id') targetUserId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.trustService.blockUser(user.sub, targetUserId);
  }

  @Delete('users/:id/block')
  @HttpCode(HttpStatus.OK)
  unblockUser(
    @Param('id') targetUserId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.trustService.unblockUser(user.sub, targetUserId);
  }

  @Get('me/blocks')
  @HttpCode(HttpStatus.OK)
  getMyBlocks(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.trustService.getBlockedUsers(user.sub);
  }

  // S4.2: Public Profile (R-SAF-3)
  @Get('users/:id/profile')
  @HttpCode(HttpStatus.OK)
  getPublicProfile(
    @Param('id') targetUserId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const viewer = this.optionalAuthenticate(authHeader);
    return this.trustService.getPublicProfile(viewer?.sub, targetUserId);
  }

  // S4.2: Moderation Reports (R-REP-1)
  @Post('reports')
  @HttpCode(HttpStatus.CREATED)
  async createReport(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.trustService.createReport(user.sub, body);
  }

  // ===========================================================================
  // Platform Admin Endpoints (/v1/admin/*, Spec §8.5)
  // ===========================================================================

  @Get('admin/clubs')
  @HttpCode(HttpStatus.OK)
  getAdminClubs(@Headers('authorization') authHeader?: string) {
    this.authenticatePlatformAdmin(authHeader);
    return this.trustService.getAdminClubs();
  }

  @Patch('admin/clubs/:clubId')
  @HttpCode(HttpStatus.OK)
  updateAdminClub(
    @Param('clubId') clubId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const admin = this.authenticatePlatformAdmin(authHeader);
    return this.trustService.updateAdminClub(admin.sub, clubId, body);
  }

  @Get('admin/reports')
  @HttpCode(HttpStatus.OK)
  getAdminReports(
    @Query('status') status?: ReportStatus,
    @Headers('authorization') authHeader?: string,
  ) {
    this.authenticatePlatformAdmin(authHeader);
    return this.trustService.getAdminReports(status);
  }

  @Post('admin/reports/:reportId/resolve')
  @HttpCode(HttpStatus.OK)
  resolveAdminReport(
    @Param('reportId') reportId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const admin = this.authenticatePlatformAdmin(authHeader);
    return this.trustService.resolveAdminReport(admin.sub, reportId, body);
  }

  @Post('admin/users/:userId/sanction')
  @HttpCode(HttpStatus.OK)
  async sanctionUser(
    @Param('userId') userId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const admin = this.authenticatePlatformAdmin(authHeader);
    return await this.trustService.sanctionUser(admin.sub, userId, body);
  }

  @Post('admin/ratings/:ratingId/void')
  @HttpCode(HttpStatus.OK)
  voidRating(
    @Param('ratingId') ratingId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const admin = this.authenticatePlatformAdmin(authHeader);
    return this.trustService.voidRating(admin.sub, ratingId, body);
  }

  @Get('admin/audit-logs')
  @HttpCode(HttpStatus.OK)
  getAuditLogs(@Headers('authorization') authHeader?: string) {
    this.authenticatePlatformAdmin(authHeader);
    return this.trustService.getAuditLogs();
  }

  @Get('admin/config')
  @HttpCode(HttpStatus.OK)
  getPlatformConfig(@Headers('authorization') authHeader?: string) {
    this.authenticatePlatformAdmin(authHeader);
    return this.trustService.getPlatformConfig();
  }

  @Patch('admin/config')
  @HttpCode(HttpStatus.OK)
  updatePlatformConfig(
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const admin = this.authenticatePlatformAdmin(authHeader);
    return this.trustService.updatePlatformConfig(admin.sub, body);
  }
}
