import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator.js';
import { AnalyticsService } from './analytics.service.js';
import { IngestEventsDto } from './dto/analytics.dto.js';

@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /**
   * First-party ad events from the web app: views, clicks, video quartiles, game steps. Public, so
   * signed-out visitors count too, and rate limited per IP. Nothing here identifies the visitor.
   */
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('events')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingest(@Body() dto: IngestEventsDto): Promise<{ accepted: number }> {
    return { accepted: await this.analytics.ingest(dto.events) };
  }
}
