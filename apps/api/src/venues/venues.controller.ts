import { Controller, Get, Param, Query, HttpStatus } from '@nestjs/common';
import { VenuesService } from './venues.service.js';
import { VenueSearchSchema, VenueAvailabilitySchema } from '@sportsapp/shared';
import { ApiException } from '../common/api-exception.js';

@Controller('v1/venues')
export class VenuesController {
  constructor(private readonly venuesService: VenuesService) {}

  @Get()
  async searchVenues(@Query() query: Record<string, string>) {
    const parsed = VenueSearchSchema.safeParse(query);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid venue search parameters',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }
    return this.venuesService.searchVenues(parsed.data);
  }

  @Get(':id')
  getVenueById(@Param('id') id: string) {
    return this.venuesService.getVenueById(id);
  }

  @Get(':id/availability')
  getAvailability(
    @Param('id') id: string,
    @Query() query: Record<string, string>,
  ) {
    const parsed = VenueAvailabilitySchema.safeParse(query);
    if (!parsed.success) {
      throw new ApiException(
        'VALIDATION_FAILED',
        'Invalid availability parameters',
        HttpStatus.BAD_REQUEST,
        parsed.error.errors,
      );
    }

    return this.venuesService.getAvailability(
      id,
      parsed.data.date,
      parsed.data.duration,
      parsed.data.sport,
      parsed.data.audience,
    );
  }
}
