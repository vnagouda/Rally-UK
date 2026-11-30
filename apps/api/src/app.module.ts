import { Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { PersistenceModule } from './common/persistence/persistence.module.js';
import { PortsModule } from './ports/ports.module.js';
import { AuthModule } from './auth/auth.module.js';
import { PlayerController } from './player/player.controller.js';
import { ConfigController } from './config-endpoint/config.controller.js';
import { ClubAuthController } from './club/auth/club-auth.controller.js';
import { ClubAuthService } from './club/auth/club-auth.service.js';
import { ClubConfigController } from './club/config/club-config.controller.js';
import { ClubConfigService } from './club/config/club-config.service.js';
import { ClubRoleGuard } from './common/guards/club-role.guard.js';
import { GeoController } from './geo/geo.controller.js';
import { GeoService } from './geo/geo.service.js';
import { VenuesController } from './venues/venues.controller.js';
import { VenuesService } from './venues/venues.service.js';
import {
  BookAndPayController,
  ClubScheduleController,
} from './bookings/book-and-pay.controller.js';
import { BookAndPayService } from './bookings/book-and-pay.service.js';
import { MatchmakingController } from './games/matchmaking.controller.js';
import { MatchmakingService } from './games/matchmaking.service.js';
import { TrustController } from './trust/trust.controller.js';
import { TrustService } from './trust/trust.service.js';
import { OpsController, ClubOpsController } from './ops/ops.controller.js';
import { OpsService } from './ops/ops.service.js';
import { ClockService, CLOCK_SERVICE } from './common/clock.service.js';
import { GlobalExceptionFilter } from './common/error.filter.js';
import { IdempotencyInterceptor } from './common/idempotency.interceptor.js';
import { StructuredLogger } from './common/logger.js';

@Module({
  imports: [PersistenceModule, PortsModule, AuthModule],
  controllers: [
    PlayerController,
    ConfigController,
    ClubAuthController,
    ClubConfigController,
    ClubScheduleController,
    GeoController,
    VenuesController,
    BookAndPayController,
    MatchmakingController,
    TrustController,
    OpsController,
    ClubOpsController,
  ],
  providers: [
    StructuredLogger,
    ClubAuthService,
    ClubConfigService,
    ClubRoleGuard,
    GeoService,
    VenuesService,
    BookAndPayService,
    MatchmakingService,
    TrustService,
    OpsService,
    { provide: CLOCK_SERVICE, useClass: ClockService },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: IdempotencyInterceptor,
    },
  ],
})
export class AppModule {}
