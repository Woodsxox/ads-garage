import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsOptional, Matches, ValidateNested } from 'class-validator';
import { AD_EVENT_SOURCES, AD_EVENT_TYPES, type AdEventSource, type AdEventType } from '../analytics.constants.js';

export class AdEventDto {
  @IsIn(AD_EVENT_SOURCES as unknown as string[])
  source: AdEventSource;

  /** A demo ad id or a website placement id: lower-case letters, digits and hyphens. */
  @Matches(/^[a-z0-9][a-z0-9-]{0,79}$/, { message: 'adId must be lower-case letters, digits and hyphens (max 80)' })
  adId: string;

  @IsIn(AD_EVENT_TYPES as unknown as string[])
  type: AdEventType;

  /** Which step, card or quartile, for example `step-2` or `slide-3`. */
  @IsOptional()
  @Matches(/^[a-z0-9][a-z0-9_-]{0,39}$/, { message: 'detail must be lower-case letters, digits, hyphens or underscores (max 40)' })
  detail?: string;
}

export class IngestEventsDto {
  /** Up to 50 events per request, so a page can batch what happened since its last send. */
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => AdEventDto)
  events: AdEventDto[];
}
