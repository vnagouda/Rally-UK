import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '../../auth/jwt.service.js';
import { ApiException } from '../api-exception.js';

@Injectable()
export class ClubRoleGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authHeader =
      request.headers['authorization'] || request.headers['Authorization'];

    if (!authHeader || typeof authHeader !== 'string') {
      throw new ApiException(
        'UNAUTHENTICATED',
        'Authorization header required',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new ApiException(
        'UNAUTHENTICATED',
        'Bearer token required',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const verification = this.jwtService.verifyAccessToken(token);
    if (!verification.valid || !verification.payload) {
      throw new ApiException(
        'UNAUTHENTICATED',
        'Invalid or expired access token',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const payload = verification.payload;

    // Enforce club audience for staff routes (Spec §9.2, §9.3)
    if (payload.aud !== 'club') {
      throw new ApiException(
        'FORBIDDEN',
        'Club staff token required',
        HttpStatus.FORBIDDEN,
      );
    }

    // Tenancy isolation (Spec §9.3, AGENTS.md §4):
    // If the route contains :clubId, verify the token belongs to this club.
    // Cross-tenant mismatch MUST return 404 NOT_FOUND (prevent BOLA enumeration).
    const routeClubId = request.params?.clubId;
    if (routeClubId && (!payload.clubId || payload.clubId !== routeClubId)) {
      throw new ApiException(
        'NOT_FOUND',
        'Club not found',
        HttpStatus.NOT_FOUND,
      );
    }

    request.staffAccount = payload;
    request.user = payload;
    return true;
  }
}
