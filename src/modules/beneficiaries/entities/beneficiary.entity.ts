import {
  Entity,
  Column,
  ManyToOne,
  OneToOne,
  Index,
  JoinColumn,
} from 'typeorm';
import { BaseEntity } from '@/common/entities/base.entity';
import { Institution } from '@/modules/institutions/entities/institution.entity';
import { ReferralLink } from '@/modules/referrals/entities/referral-link.entity';
import { BeneficiarySkillsProfile } from './beneficiary-skills-profile.entity';
import { BeneficiaryIncubationProfile } from './beneficiary-incubation-profile.entity';
import { BeneficiaryAccelerationProfile } from './beneficiary-acceleration-profile.entity';
import {
  Pillar,
  BeneficiaryStatus,
  Gender,
  StateOfNigeria,
} from '@/common/enums/beneficiary.enum';

@Entity('beneficiaries')
@Index(['nin'], { unique: true })
@Index(['assignedInstitutionId', 'pillar'])
@Index(['email'], { unique: true })
@Index(['referenceId'], { unique: true })
export class Beneficiary extends BaseEntity {
  @Column({ unique: true })
  referenceId!: string;

  // ---- Section A: Demographics & Bio (NDPA-sensitive) ----
  @Column()
  fullName!: string;

  @Column({ type: 'varchar', nullable: true })
  firstName!: string | null;

  @Column({ type: 'varchar', nullable: true })
  middleName!: string | null;

  @Column({ type: 'varchar', nullable: true })
  lastName!: string | null;

  @Column({ type: 'date' })
  dateOfBirth!: Date;

  @Column({ type: 'enum', enum: Gender })
  gender!: Gender;

  @Column({ type: 'varchar', nullable: true })
  ageBracket!: string | null;

  @Column()
  phoneNumber!: string;

  @Column({ unique: true })
  email!: string;

  @Column({ select: false })
  nin!: string;

  @Column({ select: false, unique: true })
  ninHash!: string;

  @Column({ nullable: true })
  pwdAssistiveRequirement?: string;

  @Column({ default: false })
  isNeet!: boolean;

  @Column({ default: false })
  isCurrentStudent!: boolean;

  @Column({ nullable: true })
  institutionName?: string;

  @Column({ nullable: true })
  studentMatricNumber?: string;

  @Column({ type: 'varchar', nullable: true })
  studentLevel!: string | null;

  @Column({ default: false })
  isRecentGraduate!: boolean;

  // Compulsory on new intakes; null only for rows created before the field existed.
  @Column({ type: 'varchar', nullable: true })
  academicStatus!: string | null;

  // Set when the youth is allocated to a Centre of Excellence (drives the PCU period filter).
  @Column({ type: 'timestamptz', nullable: true })
  allocatedAt!: Date | null;

  @Column({ type: 'varchar', nullable: true })
  employmentStatus!: string | null;

  @Column({ type: 'varchar', nullable: true })
  highestEducationLevel!: string | null;

  @Column({ nullable: true })
  emergencyContactName?: string;

  @Column({ nullable: true })
  emergencyContactRelationship?: string;

  @Column({ nullable: true })
  emergencyContactPhone?: string;

  @Column({ type: 'enum', enum: StateOfNigeria })
  stateOfOrigin!: StateOfNigeria;

  @Column({ type: 'enum', enum: StateOfNigeria })
  stateOfResidence!: StateOfNigeria;

  @Column()
  lga!: string;

  @Column()
  homeAddress!: string;

  @Column({ type: 'enum', enum: Pillar })
  pillar!: Pillar;

  @ManyToOne(() => Institution, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'preferredInstitutionId' })
  preferredInstitution!: Institution;

  @Column()
  preferredInstitutionId!: string;

  @ManyToOne(() => Institution, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignedInstitutionId' })
  assignedInstitution?: Institution;

  @Column({ nullable: true })
  assignedInstitutionId?: string;

  @ManyToOne(() => ReferralLink, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'referralLinkId' })
  referralLink?: ReferralLink | null;

  @Index('IDX_beneficiaries_referralLinkId')
  @Column({ type: 'uuid', nullable: true })
  referralLinkId?: string | null;

  @Column({ type: 'text', nullable: true })
  statementOfPurpose?: string;

  @Column({ default: false })
  ndprConsentGiven!: boolean;

  @Column({ default: false })
  codeOfConductAccepted!: boolean;

  @Column({ default: false })
  informationAccurateConfirmed!: boolean;

  @Column({ default: false })
  falseInformationAcknowledged!: boolean;

  @Column({ type: 'varchar', nullable: true })
  signatureName!: string | null;

  @Column({ type: 'boolean', nullable: true })
  commitmentHoursConfirmed!: boolean | null;

  @Column({ type: 'varchar', nullable: true })
  governmentIdStorageKey!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  signedAt?: Date;

  @Column({
    type: 'enum',
    enum: BeneficiaryStatus,
    default: BeneficiaryStatus.SUBMITTED,
  })
  status!: BeneficiaryStatus;

  // ---- Dynamic Pillar Profile Relationships ----
  @OneToOne(() => BeneficiarySkillsProfile, (profile) => profile.beneficiary, {
    cascade: true,
    nullable: true,
  })
  skillsProfile?: BeneficiarySkillsProfile;

  @OneToOne(
    () => BeneficiaryIncubationProfile,
    (profile) => profile.beneficiary,
    {
      cascade: true,
      nullable: true,
    },
  )
  incubationProfile?: BeneficiaryIncubationProfile;

  @OneToOne(
    () => BeneficiaryAccelerationProfile,
    (profile) => profile.beneficiary,
    {
      cascade: true,
      nullable: true,
    },
  )
  accelerationProfile?: BeneficiaryAccelerationProfile;
}
