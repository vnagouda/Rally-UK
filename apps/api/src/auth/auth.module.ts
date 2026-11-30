import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtService } from './jwt.service.js';
import { TokenFamilyService } from './token-family.service.js';
import { UserIdentityStore } from './user-identity.store.js';
import { ClockService, CLOCK_SERVICE } from '../common/clock.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    UserIdentityStore,
    AuthService,
    JwtService,
    TokenFamilyService,
    { provide: CLOCK_SERVICE, useClass: ClockService },
  ],
  exports: [UserIdentityStore, AuthService, JwtService, TokenFamilyService],
})
export class AuthModule {}
