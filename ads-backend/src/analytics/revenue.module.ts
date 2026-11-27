import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/user.entity.js';
import { RevenueEntry } from './analytics.entities.js';
import { RevenueService } from './revenue.service.js';

/** Separate from the analytics module so billing can record payments without importing analytics. */
@Module({
  imports: [TypeOrmModule.forFeature([RevenueEntry, User])],
  providers: [RevenueService],
  exports: [RevenueService],
})
export class RevenueModule {}
