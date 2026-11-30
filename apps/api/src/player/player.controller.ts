import {
  Controller,
  Get,
  Patch,
  Put,
  Post,
  Body,
  Param,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { JwtService } from '../auth/jwt.service.js';
import {
  UserIdentityStore,
  type UserRecord,
} from '../auth/user-identity.store.js';
import { MatchmakingService } from '../games/matchmaking.service.js';
import { ApiException } from '../common/api-exception.js';
import { STORAGE_PORT, type StoragePort } from '../ports/ports.interface.js';
import { formatPublicName } from '@sportsapp/shared';

function calculateAge(dobString: string): number {
  const dob = new Date(dobString);
  if (isNaN(dob.getTime())) {
    throw new ApiException(
      'VALIDATION_FAILED',
      'Invalid date format for date of birth.',
      HttpStatus.BAD_REQUEST,
    );
  }
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age;
}

@Controller('v1/me')
export class PlayerController {
  private readonly userStore: UserIdentityStore;

  constructor(
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
    @Optional() private readonly matchmakingService?: MatchmakingService,
    @Optional() @Inject(STORAGE_PORT) private readonly storagePort?: StoragePort,
    @Optional() userStore?: UserIdentityStore,
  ) {
    this.userStore = userStore ?? authService.userStore;
  }

  private authenticateUser(authHeader?: string): UserRecord {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiException(
        'UNAUTHORIZED',
        'Missing Authorization header.',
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
    const user =
      this.userStore.getById(verification.payload.sub) ??
      this.authService.getUserById(verification.payload.sub);
    if (!user) {
      throw new ApiException(
        'USER_NOT_FOUND',
        'User profile not found.',
        HttpStatus.NOT_FOUND,
      );
    }
    return user;
  }

  private enrichUser(user: UserRecord) {
    const sportData = this.userStore.getSportLevel(user.id, 'badminton');
    const profile = this.matchmakingService?.playerProfiles.get(user.id);
    const selfLevel =
      sportData?.level ?? profile?.selfLevel ?? user.selfLevel ?? 4.0;
    const effectiveLevel =
      profile?.effectiveLevel ?? sportData?.level ?? user.selfLevel ?? 4.0;
    return {
      ...user,
      selfLevel,
      effectiveLevel,
      preferredFormat:
        sportData?.preferredFormat ?? user.preferredFormat ?? 'both',
      onboardingRequired: this.authService.isOnboardingRequired(user),
    };
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  getProfile(@Headers('authorization') authHeader?: string) {
    const user = this.authenticateUser(authHeader);
    return { user: this.enrichUser(user) };
  }

  @Patch()
  @HttpCode(HttpStatus.OK)
  updateProfile(
    @Body()
    body: {
      firstName?: string;
      lastName?: string;
      dateOfBirth?: string;
      ageConfirmed18Plus?: boolean;
      email?: string;
      bio?: string;
      avatarUrl?: string;
    },
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticateUser(authHeader);

    // Enforce 18+ safeguarding rule (R-SAF-1, Spec §5.1 P04)
    if (body.dateOfBirth) {
      const age = calculateAge(body.dateOfBirth);
      if (age < 18) {
        // Create 30-day block across phone, email, and OAuth subjects (G-05, R-SAF-1)
        this.authService.blockUserForUnderage(user);

        throw new ApiException(
          'UNDERAGE',
          'Not eligible — Rally is for players aged 18 and over (R-SAF-1). Registration blocked for 30 days.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      user.dateOfBirth = body.dateOfBirth;
      user.ageConfirmed18Plus = true;
    } else if (body.ageConfirmed18Plus === true) {
      user.ageConfirmed18Plus = true;
    }

    if (body.firstName !== undefined && body.firstName.trim()) {
      user.firstName = body.firstName.trim();
    }
    if (body.lastName !== undefined && body.lastName.trim()) {
      user.lastName = body.lastName.trim();
    }
    if (body.email !== undefined) {
      user.email = body.email ? body.email.trim().toLowerCase() : null;
    }
    if (body.bio !== undefined) user.bio = body.bio;
    if (body.avatarUrl !== undefined) user.avatarUrl = body.avatarUrl;
    user.updated_at = new Date().toISOString();

    this.userStore.saveUser(user);

    if (this.matchmakingService) {
      const profile = this.matchmakingService.getOrCreateProfile(user.id);
      if (user.firstName) profile.firstName = user.firstName;
      if (user.lastName) profile.lastName = user.lastName;
      if (user.firstName || user.lastName) {
        profile.displayName = formatPublicName(
          profile.firstName || user.firstName || 'Player',
          profile.lastName || user.lastName,
        );
      }
      this.matchmakingService.persistState();
    }

    return { user: this.enrichUser(user) };
  }

  @Put('sports/:sport/level')
  @HttpCode(HttpStatus.OK)
  setSportLevel(
    @Param('sport') sport: string,
    @Body() body: { level: number; preferredFormat?: string },
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticateUser(authHeader);

    if (
      !body ||
      typeof body.level !== 'number' ||
      body.level < 1 ||
      body.level > 7
    ) {
      throw new ApiException(
        'INVALID_RATING',
        'Badminton skill level must be an integer between 1 and 7 (R-RAT-2).',
        HttpStatus.BAD_REQUEST,
      );
    }

    const existing = this.userStore.getSportLevel(user.id, sport);
    const now = Date.now();
    const preferredFormat =
      body.preferredFormat || existing?.preferredFormat || 'both';

    // Allow idempotent re-save of same level; enforce 14-day cooldown when changing level (R-RAT-11)
    if (
      existing &&
      existing.level !== body.level &&
      now - existing.updatedAt < 14 * 24 * 60 * 60 * 1000
    ) {
      const daysRemaining = Math.ceil(
        (14 * 24 * 60 * 60 * 1000 - (now - existing.updatedAt)) /
          (24 * 60 * 60 * 1000),
      );
      throw new ApiException(
        'COOLDOWN_ACTIVE',
        `Skill level can only be changed once every 14 days (R-RAT-11). Please wait ${daysRemaining} days.`,
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    this.userStore.setSportLevel(user.id, sport, {
      level: body.level,
      preferredFormat,
      updatedAt: existing?.level === body.level ? existing.updatedAt : now,
    });
    user.selfLevel = body.level;
    user.preferredFormat = preferredFormat;
    user.updated_at = new Date(now).toISOString();
    this.userStore.saveUser(user);

    // Sync selfLevel & effectiveLevel into MatchmakingService so GET /v1/users/:id/profile
    // and Play feed matchmaking immediately reflect the user's self-assessed skill level!
    if (this.matchmakingService) {
      const profile = this.matchmakingService.getOrCreateProfile(user.id);
      profile.selfLevel = body.level;
      if (profile.communityLevel === null) {
        profile.effectiveLevel = body.level;
      }
      if (user.firstName && !profile.firstName) {
        profile.firstName = user.firstName;
      }
      if (user.lastName && !profile.lastName) {
        profile.lastName = user.lastName;
      }
      if (user.firstName) {
        profile.displayName = formatPublicName(user.firstName, user.lastName);
      }
      this.matchmakingService.persistState();
    }

    return {
      sport,
      level: body.level,
      selfLevel: body.level,
      effectiveLevel:
        this.matchmakingService?.playerProfiles.get(user.id)?.effectiveLevel ??
        body.level,
      preferredFormat,
      updatedAt: new Date(now).toISOString(),
    };
  }

  @Post('avatar')
  @HttpCode(HttpStatus.OK)
  async uploadAvatar(
    @Body() body: { dataBase64?: string; contentType?: string },
    @Headers('authorization') authHeader?: string,
  ) {
    const user = this.authenticateUser(authHeader);
    if (!body?.dataBase64) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'dataBase64 is required',
        HttpStatus.BAD_REQUEST,
      );
    }
    const contentType = body.contentType || 'image/png';
    const ext =
      contentType.includes('jpeg') || contentType.includes('jpg')
        ? 'jpg'
        : 'png';
    const key = `avatars/${user.id}/${Date.now()}.${ext}`;
    const buf = Buffer.from(body.dataBase64, 'base64');

    if (this.storagePort) {
      const stored = await this.storagePort.putObject({
        key,
        body: buf,
        contentType,
      });
      user.avatarUrl = stored.url;
      this.userStore.saveUser(user);
      return stored;
    }

    const fallbackUrl = `http://localhost:4566/rally-media/${key}`;
    user.avatarUrl = fallbackUrl;
    this.userStore.saveUser(user);
    return { key, url: fallbackUrl, contentType, backend: 'memory' };
  }

  @Post('devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  registerDevice(
    @Body()
    body: { expoPushToken: string; installId: string; platform: string },
    @Headers('authorization') authHeader?: string,
  ) {
    this.authenticateUser(authHeader);

    if (!body || !body.expoPushToken || !body.installId) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'expoPushToken and installId are required.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return;
  }
}
