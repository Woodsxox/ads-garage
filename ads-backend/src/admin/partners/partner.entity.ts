import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { PartnerCategory, PartnerRegion, PartnerRoute, PartnerStatus } from './partner.types.js';

/**
 * A company Ads Garage could publish through: an ad platform, a billboard marketplace or owner, a
 * TV seller. The catalog columns come from `partner-catalog.data.ts`; the onboarding columns are
 * the admin's, and seeding never overwrites them.
 */
@Entity('partners')
export class Partner {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 120 })
  slug: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Index()
  @Column({ type: 'varchar', length: 32 })
  category: PartnerCategory;

  @Column({ type: 'varchar', length: 16 })
  region: PartnerRegion;

  @Column({ type: 'varchar', length: 300 })
  countries: string;

  @Column({ type: 'varchar', length: 16 })
  route: PartnerRoute;

  @Column({ type: 'boolean', default: false })
  verified: boolean;

  @Column({ type: 'varchar', length: 400 })
  note: string;

  @Index()
  @Column({ type: 'varchar', length: 16, default: 'not_started' })
  status: PartnerStatus;

  /** The access the partner has granted, for example `Google Ads API Basic`. */
  @Column({ type: 'varchar', length: 80, nullable: true })
  accessLevel: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  contactName: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  contactEmail: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  nextStep: string | null;

  /** Free-form notes from the admin, separate from the research note. */
  @Column({ type: 'varchar', length: 1000, nullable: true })
  adminNotes: string | null;

  @Column({ type: Date, nullable: true })
  statusChangedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
