import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { SearchAvailability, type AvailabilitySearchResultDto } from '../../../application/search-availability.js';
import { parseStaySearchBody } from './stay-search.body.js';

@Controller('v1/resorts')
export class AvailabilityController {
  constructor(@Inject(SearchAvailability) private readonly searchAvailability: SearchAvailability) {}

  @Post(':slug/availability-search')
  @HttpCode(200)
  search(@Param('slug') slug: string, @Body() body: unknown): Promise<AvailabilitySearchResultDto> {
    return this.searchAvailability.execute(slug, parseStaySearchBody(body));
  }
}
