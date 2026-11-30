import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ClubRoleGuard } from '../../common/guards/club-role.guard.js';
import { ClubConfigService } from './club-config.service.js';
import {
  FacilitySchema,
  SlotTemplateSchema,
  PriceRuleSchema,
  BookingRuleSchema,
  CancellationPolicySchema,
  PlatformAllocationSchema,
  ClubProfileSchema,
} from '@sportsapp/shared';
import { ApiException } from '../../common/api-exception.js';

@Controller('v1/club/:clubId')
@UseGuards(ClubRoleGuard)
export class ClubConfigController {
  constructor(private readonly clubConfigService: ClubConfigService) {}

  // 1. Facilities (Courts)
  @Get('facilities')
  getFacilities(@Param('clubId') clubId: string) {
    return this.clubConfigService.getFacilities(clubId);
  }

  @Post('facilities')
  createFacility(@Param('clubId') clubId: string, @Body() body: unknown) {
    const parsed = FacilitySchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid facility data',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }
    return this.clubConfigService.createFacility(clubId, parsed.data);
  }

  @Patch('facilities/:id')
  updateFacility(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const parsed = FacilitySchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid facility update data',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }
    return this.clubConfigService.updateFacility(clubId, id, parsed.data);
  }

  @Delete('facilities/:id')
  deleteFacility(@Param('clubId') clubId: string, @Param('id') id: string) {
    return this.clubConfigService.deleteFacility(clubId, id);
  }

  // 2. Slot Templates
  @Get('slot-templates')
  getSlotTemplates(@Param('clubId') clubId: string) {
    return this.clubConfigService.getSlotTemplates(clubId);
  }

  @Put('slot-templates')
  setSlotTemplates(@Param('clubId') clubId: string, @Body() body: unknown) {
    const list = Array.isArray(body) ? body : [body];
    const validated = list.map((item) => {
      const parsed = SlotTemplateSchema.safeParse(item);
      if (!parsed.success) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'Invalid slot template',
          HttpStatus.BAD_REQUEST,
          parsed.error.errors,
        );
      }
      return parsed.data;
    });
    return this.clubConfigService.setSlotTemplates(clubId, validated);
  }

  // 3. Price Rules (with unpriced-gap validation)
  @Get('price-rules')
  getPriceRules(@Param('clubId') clubId: string) {
    return this.clubConfigService.getPriceRules(clubId);
  }

  @Put('price-rules')
  setPriceRules(@Param('clubId') clubId: string, @Body() body: any) {
    const rulesInput = Array.isArray(body) ? body : body.rules;
    const opHoursInput = body.operatingHours;

    if (!Array.isArray(rulesInput)) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Expected array of price rules',
        HttpStatus.BAD_REQUEST,
      );
    }

    const validatedRules = rulesInput.map((r) => {
      const parsed = PriceRuleSchema.safeParse(r);
      if (!parsed.success) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'Invalid price rule',
          HttpStatus.BAD_REQUEST,
          parsed.error.errors,
        );
      }
      return parsed.data;
    });

    return this.clubConfigService.setPriceRules(
      clubId,
      validatedRules,
      opHoursInput,
    );
  }

  // 4. Booking Rules
  @Get('booking-rules')
  getBookingRules(@Param('clubId') clubId: string) {
    return this.clubConfigService.getBookingRules(clubId);
  }

  @Put('booking-rules')
  setBookingRules(@Param('clubId') clubId: string, @Body() body: unknown) {
    const list = Array.isArray(body) ? body : [body];
    const validated = list.map((item) => {
      const parsed = BookingRuleSchema.safeParse(item);
      if (!parsed.success) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'Invalid booking rule',
          HttpStatus.BAD_REQUEST,
          parsed.error.errors,
        );
      }
      return parsed.data;
    });
    return this.clubConfigService.setBookingRules(clubId, validated);
  }

  // 5. Cancellation Policies
  @Get('cancellation-policies')
  getCancellationPolicies(@Param('clubId') clubId: string) {
    return this.clubConfigService.getCancellationPolicies(clubId);
  }

  @Put('cancellation-policies')
  setCancellationPolicies(
    @Param('clubId') clubId: string,
    @Body() body: unknown,
  ) {
    const list = Array.isArray(body) ? body : [body];
    const validated = list.map((item) => {
      const parsed = CancellationPolicySchema.safeParse(item);
      if (!parsed.success) {
        throw new ApiException(
          'VALIDATION_FAILED',
          'Invalid cancellation policy',
          HttpStatus.BAD_REQUEST,
          parsed.error.errors,
        );
      }
      return parsed.data;
    });
    return this.clubConfigService.setCancellationPolicies(clubId, validated);
  }

  // 6. Platform Allocations
  @Get('platform-allocations')
  getPlatformAllocations(@Param('clubId') clubId: string) {
    return this.clubConfigService.getPlatformAllocations(clubId);
  }

  @Post('platform-allocations')
  createPlatformAllocation(
    @Param('clubId') clubId: string,
    @Body() body: unknown,
  ) {
    const parsed = PlatformAllocationSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid platform allocation',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }
    return this.clubConfigService.createPlatformAllocation(clubId, parsed.data);
  }

  @Delete('platform-allocations/:id')
  deletePlatformAllocation(
    @Param('clubId') clubId: string,
    @Param('id') id: string,
  ) {
    return this.clubConfigService.deletePlatformAllocation(clubId, id);
  }

  // 7. Profile & Settings
  @Get('profile')
  getProfile(@Param('clubId') clubId: string) {
    return this.clubConfigService.getProfile(clubId);
  }

  @Patch('profile')
  updateProfile(@Param('clubId') clubId: string, @Body() body: unknown) {
    const parsed = ClubProfileSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid profile update',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }
    return this.clubConfigService.updateProfile(clubId, parsed.data);
  }

  @Get('settings')
  getSettings(@Param('clubId') clubId: string) {
    return this.clubConfigService.getSettings(clubId);
  }

  @Patch('settings')
  updateSettings(@Param('clubId') clubId: string, @Body() body: any) {
    return this.clubConfigService.updateSettings(clubId, body);
  }
}
