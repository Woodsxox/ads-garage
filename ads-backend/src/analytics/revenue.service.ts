import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { dayOf } from '../common/util/days.js';
import { User } from '../users/user.entity.js';
import type { RevenueStream } from './analytics.constants.js';
import { RevenueEntry } from './analytics.entities.js';

export interface RevenueInput {
  occurredAt: Date;
  stream: RevenueStream;
  amountCents: number;
  currency: string;
  userId: string | null;
  /** The provider's id for this money movement. Recording the same reference again updates it. */
  reference: string;
  description: string;
  simulated?: boolean;
}

/** The ledger of money Ads Garage receives. Everything that earns writes here, so the admin reads one table. */
@Injectable()
export class RevenueService {
  constructor(
    @InjectRepository(RevenueEntry) private readonly entries: Repository<RevenueEntry>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /**
   * Inserts the entry, or updates the amount if the reference is already known (a refund that grows,
   * or a network revising yesterday's earnings). Safe to call twice with the same input.
   */
  async record(input: RevenueInput): Promise<RevenueEntry> {
    // A payment can arrive after the account was deleted. Keep the money, drop the link.
    const userId = input.userId && (await this.users.existsBy({ id: input.userId })) ? input.userId : null;
    const values = {
      day: dayOf(input.occurredAt),
      occurredAt: input.occurredAt,
      stream: input.stream,
      amountCents: Math.round(input.amountCents),
      currency: input.currency.toLowerCase(),
      userId,
      reference: input.reference,
      description: input.description.slice(0, 200),
      simulated: input.simulated ?? false,
    };

    const existing = await this.entries.findOneBy({ reference: input.reference });
    if (existing) return this.entries.save(this.entries.merge(existing, values));
    try {
      return await this.entries.save(this.entries.create(values));
    } catch (error) {
      // A concurrent delivery inserted the same reference first. Update that row instead.
      const raced = await this.entries.findOneBy({ reference: input.reference });
      if (!raced) throw error;
      return this.entries.save(this.entries.merge(raced, values));
    }
  }
}
