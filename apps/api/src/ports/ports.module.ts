import { Module, Global } from '@nestjs/common';
import {
  OTP_PORT,
  OAUTH_PORT,
  PUSH_PORT,
  EMAIL_PORT,
  SMS_PORT,
  PAYMENTS_PORT,
  STORAGE_PORT,
} from './ports.interface.js';
import {
  FakeOtpAdapter,
  FakeOAuthAdapter,
  FakePushAdapter,
  FakeEmailAdapter,
  FakeSmsAdapter,
  FakePaymentsAdapter,
} from './fake-adapters.js';
import { LiveOAuthJwksAdapter } from './live-oauth.adapter.js';
import {
  FlociS3StorageAdapter,
  FlociSesEmailAdapter,
} from './floci-adapters.js';

@Global()
@Module({
  providers: [
    { provide: OTP_PORT, useClass: FakeOtpAdapter },
    {
      provide: OAUTH_PORT,
      useClass:
        process.env.OAUTH_PROVIDER === 'live'
          ? LiveOAuthJwksAdapter
          : FakeOAuthAdapter,
    },
    { provide: PUSH_PORT, useClass: FakePushAdapter },
    { provide: EMAIL_PORT, useClass: FlociSesEmailAdapter },
    { provide: SMS_PORT, useClass: FakeSmsAdapter },
    { provide: PAYMENTS_PORT, useClass: FakePaymentsAdapter },
    { provide: STORAGE_PORT, useClass: FlociS3StorageAdapter },
    FakeOtpAdapter,
    FakeOAuthAdapter,
    LiveOAuthJwksAdapter,
    FakePushAdapter,
    FakeEmailAdapter,
    FakeSmsAdapter,
    FakePaymentsAdapter,
    FlociS3StorageAdapter,
    FlociSesEmailAdapter,
  ],
  exports: [
    OTP_PORT,
    OAUTH_PORT,
    PUSH_PORT,
    EMAIL_PORT,
    SMS_PORT,
    PAYMENTS_PORT,
    STORAGE_PORT,
    FakeOtpAdapter,
    FakeOAuthAdapter,
    LiveOAuthJwksAdapter,
    FakePushAdapter,
    FakeEmailAdapter,
    FakeSmsAdapter,
    FakePaymentsAdapter,
    FlociS3StorageAdapter,
    FlociSesEmailAdapter,
  ],
})
export class PortsModule {}
