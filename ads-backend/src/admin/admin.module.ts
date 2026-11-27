import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiUsage } from '../ai/ai-usage.entity.js';
import { AdEvent, PlatformMetricsDaily, RevenueEntry, WebsiteAdEarningsDaily } from '../analytics/analytics.entities.js';
import { AnalyticsModule } from '../analytics/analytics.module.js';
import { Campaign, ConnectedAccount } from '../integrations/integrations.entities.js';
import { IntegrationsModule } from '../integrations/integrations.module.js';
import { LessonProgress } from '../learning/learning.entities.js';
import { PlansModule } from '../plans/plans.module.js';
import { Subscription } from '../plans/subscription.entity.js';
import { Project } from '../projects/project.entity.js';
import { User } from '../users/user.entity.js';
import { AdminAnalyticsService } from './admin-analytics.service.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminController } from './admin.controller.js';
import { Partner } from './partners/partner.entity.js';
import { PartnersService } from './partners/partners.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Subscription,
      Project,
      Campaign,
      ConnectedAccount,
      AiUsage,
      LessonProgress,
      AdEvent,
      PlatformMetricsDaily,
      WebsiteAdEarningsDaily,
      RevenueEntry,
      Partner,
    ]),
    AnalyticsModule,
    IntegrationsModule,
    PlansModule,
  ],
  controllers: [AdminController],
  providers: [AdminAnalyticsService, AdminUsersService, PartnersService],
})
export class AdminModule {}
