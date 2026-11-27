import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { PLAN_IDS, type PlanId } from '../../plans/plan-catalog.js';
import {
  PARTNER_CATEGORIES,
  PARTNER_REGIONS,
  PARTNER_ROUTES,
  PARTNER_STATUSES,
  type PartnerCategory,
  type PartnerRegion,
  type PartnerRoute,
  type PartnerStatus,
} from '../partners/partner.types.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Trims, and turns an empty string into null so a field can be cleared. */
const trimOrNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

export class RangeQuery {
  /** How many days back from today, including today. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days: number = 30;
}

export class SyncQuery {
  /** How many recent days to import. Platforms revise the last few days, so a week is the default. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days: number = 7;
}

export class UserListQuery {
  /** Part of an email address. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize: number = 25;
}

export class PartnerQuery {
  @IsOptional()
  @IsIn(PARTNER_STATUSES as unknown as string[])
  status?: PartnerStatus;

  @IsOptional()
  @IsIn(PARTNER_CATEGORIES as unknown as string[])
  category?: PartnerCategory;

  @IsOptional()
  @IsIn(PARTNER_REGIONS as unknown as string[])
  region?: PartnerRegion;

  @IsOptional()
  @IsIn(PARTNER_ROUTES as unknown as string[])
  route?: PartnerRoute;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Every field is optional. Send an empty string or null to clear a text field. */
export class UpdatePartnerDto {
  @IsOptional()
  @IsIn(PARTNER_STATUSES as unknown as string[])
  status?: PartnerStatus;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  accessLevel?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  contactName?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsEmail()
  @MaxLength(254)
  contactEmail?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(300)
  nextStep?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(1000)
  adminNotes?: string | null;
}

export class SetPlanDto {
  @IsIn(PLAN_IDS as unknown as string[])
  plan: PlanId;
}
