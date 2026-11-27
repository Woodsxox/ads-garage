import { Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type FindOptionsWhere, Repository } from 'typeorm';
import { PARTNER_CATALOG } from './partner-catalog.data.js';
import { Partner } from './partner.entity.js';
import {
  PARTNER_CATEGORIES,
  PARTNER_STATUSES,
  type PartnerCategory,
  type PartnerRegion,
  type PartnerRoute,
  type PartnerStatus,
} from './partner.types.js';

export interface PartnerFilter {
  status?: PartnerStatus;
  category?: PartnerCategory;
  region?: PartnerRegion;
  route?: PartnerRoute;
  /** Matches name, countries and notes, ignoring case. */
  q?: string;
}

export interface PartnerUpdate {
  status?: PartnerStatus;
  accessLevel?: string | null;
  contactName?: string | null;
  contactEmail?: string | null;
  nextStep?: string | null;
  adminNotes?: string | null;
}

export interface PartnerView {
  id: string;
  slug: string;
  name: string;
  category: PartnerCategory;
  region: PartnerRegion;
  countries: string[];
  route: PartnerRoute;
  verified: boolean;
  note: string;
  status: PartnerStatus;
  accessLevel: string | null;
  contactName: string | null;
  contactEmail: string | null;
  nextStep: string | null;
  adminNotes: string | null;
  statusChangedAt: string | null;
  updatedAt: string;
}

export interface PartnerSummary {
  total: number;
  verified: number;
  byStatus: Record<PartnerStatus, number>;
  byCategory: { category: PartnerCategory; total: number; live: number; inProgress: number }[];
}

/** Statuses that mean someone is actively working on the partnership. */
const IN_PROGRESS: readonly PartnerStatus[] = ['researching', 'applied', 'in_review', 'approved'];

@Injectable()
export class PartnersService implements OnModuleInit {
  private readonly logger = new Logger(PartnersService.name);

  constructor(@InjectRepository(Partner) private readonly partners: Repository<Partner>) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.syncCatalog();
    } catch (error) {
      // A missing table (migrations not run yet) must not stop the API from starting.
      this.logger.error(`Could not seed the partner catalog: ${(error as Error).message}`);
    }
  }

  /**
   * Adds catalog companies that are missing and refreshes the research columns of known ones. The
   * onboarding columns (status, contacts, notes) belong to the admin and are never touched.
   */
  async syncCatalog(): Promise<{ added: number; updated: number }> {
    const existing = new Map((await this.partners.find()).map((partner) => [partner.slug, partner]));
    const toSave: Partner[] = [];
    let added = 0;
    for (const entry of PARTNER_CATALOG) {
      const known = existing.get(entry.slug);
      if (!known) {
        added += 1;
        toSave.push(this.partners.create({ ...entry, status: entry.route === 'blocked' ? 'on_hold' : 'not_started' }));
      } else if (
        known.name !== entry.name ||
        known.category !== entry.category ||
        known.region !== entry.region ||
        known.countries !== entry.countries ||
        known.route !== entry.route ||
        known.verified !== entry.verified ||
        known.note !== entry.note
      ) {
        toSave.push(this.partners.merge(known, entry));
      }
    }
    for (let i = 0; i < toSave.length; i += 100) await this.partners.save(toSave.slice(i, i + 100));
    return { added, updated: toSave.length - added };
  }

  async list(filter: PartnerFilter = {}): Promise<PartnerView[]> {
    const where: FindOptionsWhere<Partner> = {};
    if (filter.status) where.status = filter.status;
    if (filter.category) where.category = filter.category;
    if (filter.region) where.region = filter.region;
    if (filter.route) where.route = filter.route;
    let rows = await this.partners.find({ where, order: { name: 'ASC' } });
    // The catalog is a few hundred rows, so matching text here is simpler than per-database SQL.
    const q = filter.q?.trim().toLowerCase();
    if (q) {
      rows = rows.filter((p) =>
        [p.name, p.countries, p.note, p.nextStep ?? '', p.adminNotes ?? ''].some((text) => text.toLowerCase().includes(q)),
      );
    }
    return rows.map((row) => this.view(row));
  }

  async summary(): Promise<PartnerSummary> {
    const rows = await this.partners.find({ select: { status: true, category: true, verified: true } });
    const byStatus = Object.fromEntries(PARTNER_STATUSES.map((status) => [status, 0])) as Record<PartnerStatus, number>;
    for (const row of rows) byStatus[row.status] += 1;
    const byCategory = PARTNER_CATEGORIES.map((category) => {
      const inCategory = rows.filter((row) => row.category === category);
      return {
        category,
        total: inCategory.length,
        live: inCategory.filter((row) => row.status === 'live').length,
        inProgress: inCategory.filter((row) => IN_PROGRESS.includes(row.status)).length,
      };
    });
    return { total: rows.length, verified: rows.filter((row) => row.verified).length, byStatus, byCategory };
  }

  async update(id: string, patch: PartnerUpdate, now = new Date()): Promise<PartnerView> {
    const partner = await this.partners.findOneBy({ id });
    if (!partner) throw new NotFoundException({ message: 'Partner not found', code: 'PARTNER_NOT_FOUND' });
    const changes: Partial<Partner> = {};
    for (const key of ['accessLevel', 'contactName', 'contactEmail', 'nextStep', 'adminNotes'] as const) {
      if (patch[key] !== undefined) changes[key] = patch[key];
    }
    if (patch.status !== undefined && patch.status !== partner.status) {
      changes.status = patch.status;
      changes.statusChangedAt = now;
    }
    return this.view(await this.partners.save(this.partners.merge(partner, changes)));
  }

  private view(row: Partner): PartnerView {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      region: row.region,
      countries: row.countries.split(', ').filter(Boolean),
      route: row.route,
      verified: row.verified,
      note: row.note,
      status: row.status,
      accessLevel: row.accessLevel,
      contactName: row.contactName,
      contactEmail: row.contactEmail,
      nextStep: row.nextStep,
      adminNotes: row.adminNotes,
      statusChangedAt: row.statusChangedAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
