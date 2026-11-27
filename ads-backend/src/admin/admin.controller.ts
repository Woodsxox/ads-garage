import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnalyticsService, type SyncResult } from '../analytics/analytics.service.js';
import { Roles } from '../common/guards/roles.guard.js';
import { lastDays } from '../common/util/days.js';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { PartnerQuery, RangeQuery, SetPlanDto, SyncQuery, UpdatePartnerDto, UserListQuery } from './dto/admin.dto.js';
import { PartnersService, type PartnerSummary, type PartnerView } from './partners/partners.service.js';

/**
 * The admin dashboard's API. Every route needs an access token whose role is `admin`; grant that
 * role on the server with `npm run admin:grant -- <email>`.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly reports: AdminAnalyticsService,
    private readonly analytics: AnalyticsService,
    private readonly partners: PartnersService,
    private readonly adminUsers: AdminUsersService,
  ) {}

  /** Headline numbers for the range, each with the same-length period before it. */
  @Get('overview')
  overview(@Query() query: RangeQuery) {
    return this.reports.overview(query.days);
  }

  /** Daily series for the charts. */
  @Get('series')
  series(@Query() query: RangeQuery) {
    return this.reports.series(query.days);
  }

  @Get('users')
  users(@Query() query: UserListQuery) {
    return this.reports.userList(query);
  }

  /**
   * Sets a user's plan without payment, for testing, support and partner accounts. Refused when the
   * user pays through the billing provider.
   */
  @Put('users/:id/plan')
  setPlan(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: SetPlanDto) {
    return this.adminUsers.setPlan(id, dto.plan);
  }

  /** Campaigns published through Ads Garage, with each one's platform results in the range. */
  @Get('campaigns')
  campaigns(@Query() query: RangeQuery) {
    return this.reports.campaignReport(query.days);
  }

  /** Imports recent daily results for every campaign from its platform. */
  @Post('campaigns/sync')
  @HttpCode(HttpStatus.OK)
  syncCampaigns(@Query() query: SyncQuery): Promise<SyncResult> {
    return this.analytics.syncPlatformMetrics(lastDays(query.days));
  }

  /** Earnings from the ads on Ads Garage's own pages. */
  @Get('website-ads')
  websiteAds(@Query() query: RangeQuery) {
    return this.reports.websiteReport(query.days);
  }

  @Post('website-ads/sync')
  @HttpCode(HttpStatus.OK)
  syncWebsiteAds(@Query() query: SyncQuery): Promise<SyncResult> {
    return this.analytics.syncWebsiteEarnings(lastDays(query.days));
  }

  /** First-party events: views, clicks, video quartiles and game steps, per source and per ad. */
  @Get('ad-events')
  adEvents(@Query() query: RangeQuery) {
    return this.reports.eventReport(query.days);
  }

  @Get('revenue')
  revenue(@Query() query: RangeQuery) {
    return this.reports.revenueReport(query.days);
  }

  @Get('partners')
  listPartners(@Query() query: PartnerQuery): Promise<PartnerView[]> {
    return this.partners.list(query);
  }

  @Get('partners/summary')
  partnerSummary(): Promise<PartnerSummary> {
    return this.partners.summary();
  }

  /** Updates onboarding: status, access level, contact and notes. The research columns are read-only. */
  @Patch('partners/:id')
  updatePartner(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdatePartnerDto): Promise<PartnerView> {
    return this.partners.update(id, dto);
  }

  /** What is connected, what is simulated, and how much data each table holds. */
  @Get('system')
  system() {
    return this.reports.system();
  }
}
