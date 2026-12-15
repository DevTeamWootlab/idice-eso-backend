import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum ReferralKind {
  FOCAL_PERSON = 'FOCAL_PERSON',
  ESO = 'ESO',
}

@Entity('referral_links')
@Index('IDX_referral_links_code', ['code'], { unique: true })
@Index('IDX_referral_links_applicationId', ['applicationId'])
export class ReferralLink extends BaseEntity {
  @Column({ type: 'varchar', length: 20 })
  kind!: ReferralKind;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 254 })
  email!: string;

  @Column({ type: 'varchar', length: 16 })
  code!: string;

  @Column({ type: 'uuid', nullable: true })
  applicationId?: string | null;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ type: 'uuid', nullable: true })
  createdById?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastEmailedAt?: Date | null;
}
