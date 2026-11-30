import { Controller, Get, Param } from '@nestjs/common';
import { GeoService } from './geo.service.js';

@Controller('v1/geo')
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Get('postcode/:pc')
  async getPostcode(@Param('pc') pc: string) {
    return this.geoService.lookupPostcode(pc);
  }
}
