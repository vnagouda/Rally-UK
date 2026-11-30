import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { MatchmakingService } from './matchmaking.service.js';
import { JwtService } from '../auth/jwt.service.js';
import { ApiException } from '../common/api-exception.js';

@Controller('v1')
export class MatchmakingController {
  constructor(
    private readonly matchmakingService: MatchmakingService,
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

  private optionalAuthenticate(authHeader?: string): { sub: string; role: string; aud?: string } | undefined {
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

  @Post('bookings/:id/game')
  @HttpCode(HttpStatus.CREATED)
  openBookingToGame(
    @Param('id') bookingId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.openBookingToGame(user.sub, bookingId, body);
  }

  @Get('me/games')
  @HttpCode(HttpStatus.OK)
  getMyGames(@Headers('authorization') authHeader?: string) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.getMyGames(user.sub);
  }

  @Get('games')
  @HttpCode(HttpStatus.OK)
  browseGames(
    @Query() query: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.optionalAuthenticate(authHeader);
    return this.matchmakingService.browseGames(user?.sub, query);
  }

  @Get('games/:id')
  @HttpCode(HttpStatus.OK)
  getGameDetail(
    @Param('id') id: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.optionalAuthenticate(authHeader);
    return this.matchmakingService.getGameByIdOrShortCode(id, user?.sub);
  }

  @Get('g/:shortCode')
  @HttpCode(HttpStatus.OK)
  getGameByShortCode(
    @Param('shortCode') shortCode: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.optionalAuthenticate(authHeader);
    return this.matchmakingService.getGameByIdOrShortCode(shortCode, user?.sub);
  }

  @Patch('games/:id')
  @HttpCode(HttpStatus.OK)
  updateGame(
    @Param('id') gameId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.updateGame(user.sub, gameId, body);
  }

  @Post('games/:id/close')
  @HttpCode(HttpStatus.OK)
  closeGame(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.closeGame(user.sub, gameId);
  }

  @Post('games/:id/join')
  @HttpCode(HttpStatus.OK)
  async instantJoin(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.matchmakingService.instantJoin(user.sub, gameId);
  }

  @Post('games/:id/requests')
  @HttpCode(HttpStatus.CREATED)
  requestToJoin(
    @Param('id') gameId: string,
    @Body() body: any,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.requestToJoin(user.sub, gameId, body);
  }

  @Post('games/:id/requests/:pid/approve')
  @HttpCode(HttpStatus.OK)
  approveJoinRequest(
    @Param('id') gameId: string,
    @Param('pid') participantId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.approveJoinRequest(user.sub, gameId, participantId);
  }

  @Post('games/:id/requests/:pid/decline')
  @HttpCode(HttpStatus.OK)
  declineJoinRequest(
    @Param('id') gameId: string,
    @Param('pid') participantId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.declineJoinRequest(user.sub, gameId, participantId);
  }

  @Post('games/:id/participants/:pid/pay')
  @HttpCode(HttpStatus.OK)
  async payApprovedSpot(
    @Param('id') gameId: string,
    @Param('pid') participantId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.matchmakingService.payApprovedSpot(user.sub, gameId, participantId);
  }

  @Post('games/:id/waitlist')
  @HttpCode(HttpStatus.CREATED)
  joinWaitlist(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return this.matchmakingService.joinWaitlist(user.sub, gameId);
  }

  @Delete('games/:id/waitlist')
  @HttpCode(HttpStatus.NO_CONTENT)
  leaveWaitlist(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    this.matchmakingService.leaveWaitlist(user.sub, gameId);
  }

  @Post('games/:id/leave')
  @HttpCode(HttpStatus.OK)
  async leaveGame(
    @Param('id') gameId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.matchmakingService.leaveGame(user.sub, gameId);
  }

  @Delete('games/:id/participants/:pid')
  @HttpCode(HttpStatus.OK)
  async removeParticipant(
    @Param('id') gameId: string,
    @Param('pid') participantId: string,
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticate(authHeader);
    return await this.matchmakingService.removeParticipant(user.sub, gameId, participantId);
  }
}
