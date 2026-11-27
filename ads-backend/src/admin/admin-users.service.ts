import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EntitlementsService } from '../plans/entitlements.service.js';
import type { PlanId } from '../plans/plan-catalog.js';
import { User } from '../users/user.entity.js';

/** Changes an admin may make to a user account. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly entitlements: EntitlementsService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async setPlan(userId: string, planId: PlanId): Promise<{ userId: string; plan: PlanId }> {
    if (!(await this.users.existsBy({ id: userId }))) throw new NotFoundException({ message: 'User not found', code: 'USER_NOT_FOUND' });
    await this.entitlements.setManualPlan(userId, planId);
    return { userId, plan: await this.entitlements.getPlanId(userId) };
  }
}
