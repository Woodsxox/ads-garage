import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { AppConfig } from '../config/configuration.js';
import { Campaign } from '../integrations/integrations.entities.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { AnalyticsController } from './analytics.controller.js';
import { AdEvent, PlatformMetricsDaily, WebsiteAdEarningsDaily } from './analytics.entities.js';
import { AnalyticsService } from './analytics.service.js';
import { RevenueModule } from './revenue.module.js';
import { SimulatedWebsiteAdsProvider, UnconnectedWebsiteAdsProvider, WebsiteAdsProvider } from './website-ads.provider.js';

@Module({
  imports: [TypeOrmModule.forFeature([AdEvent, Campaign, PlatformMetricsDaily, WebsiteAdEarningsDaily]), IntegrationsModule, RevenueModule],
  controllers: [AnalyticsController],
  providers: [
    AnalyticsService,
    {
      // Replace with an AdSense Management API provider once OAuth credentials exist.
      provide: WebsiteAdsProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const { simulate, adsenseAccountId } = config.get('analytics', { infer: true });
        return simulate ? new SimulatedWebsiteAdsProvider() : new UnconnectedWebsiteAdsProvider(adsenseAccountId ?? null);
      },
    },
  ],
  exports: [AnalyticsService, WebsiteAdsProvider],
})
export class AnalyticsModule {}
