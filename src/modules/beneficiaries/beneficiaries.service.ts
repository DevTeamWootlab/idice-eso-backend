import { AuditLogService } from '@/modules/audit-log/audit-log.service';
import { BulkUpdateBeneficiaryStatusDto } from './dto/bulk-update-beneficiary-status.dto';
import { JwtPayload } from '@/common/interfaces/jwt-payload.interface';
import { Injectable, ConflictException, UnprocessableEntityException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository, InjectDataSource } from '@nestjs/typeorm';
import { Repository, DataSource, QueryFailedError, In, SelectQueryBuilder } from 'typeorm';
import { CohortMember } from '@/modules/training/entities/cohort-member.entity';
import { randomInt } from 'crypto';

import { Beneficiary } from './entities/beneficiary.entity';
import { ReferralLink } from '@/modules/referrals/entities/referral-link.entity';
import { normaliseReferralCode } from '@/modules/referrals/referral-code';
import { BeneficiarySkillsProfile } from './entities/beneficiary-skills-profile.entity';
import { BeneficiaryIncubationProfile } from './entities/beneficiary-incubation-profile.entity';
import { BeneficiaryAccelerationProfile } from './entities/beneficiary-acceleration-profile.entity';

import { Pillar, BeneficiaryStatus } from '@/common/enums/beneficiary.enum';
import { CreateBeneficiaryDto } from './dto/create-beneficiary.dto';
// import { CryptoService } from '@/common/services/crypto.service';
import { GeoAllocationService } from './services/geo-allocation.service';
import { StorageService } from '../storage/storage.service';
import { NotificationsService } from '../notifications/notifications.service';
import { encrypt, hashDeterministic } from '@/common/utils/encryption';
import { ConfigService } from '@nestjs/config';
import { Institution } from '@/modules/institutions/entities/institution.entity';
import { ListBeneficiariesDto } from './dto/list-beneficiaries.dto';
import { UpdateBeneficiaryStatusDto } from './dto/update-beneficiary-status.dto';
import { canTransitionBeneficiary } from './beneficiary-lifecycle';
import {
  clampPagination,
  escapeLikePattern,
  totalPagesFor,
} from '@/modules/applications/admin-applications.query';
import { checkAcademicStatus } from './academic-status';
import { hubsShareCourses } from './hub-compatibility';
import { checkCourseForTier } from './skill-preference';
import {
  ACCELERATION_QUESTIONS,
  INCUBATION_QUESTIONS,
  checkAnswers,
  deriveAccelerationColumns,
  deriveIncubationColumns,
} from './prd-questions';

const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const FILE_ANSWER_KEYS = ['pitchDeck', 'evidenceUpload', 'supportingDocuments'];

const FULL_DETAIL_RELATIONS = {
  skillsProfile: true,
  incubationProfile: true,
  accelerationProfile: true,
  preferredInstitution: true,
  assignedInstitution: true,
} as const;

function withoutFiles(details: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!details) return null;
  return Object.fromEntries(Object.entries(details).filter(([key]) => !FILE_ANSWER_KEYS.includes(key)));
}

export function generateBeneficiaryReference(year = new Date().getFullYear()): string {
  let suffix = '';
  for (let i = 0; i < 5; i += 1) suffix += REFERENCE_ALPHABET[randomInt(REFERENCE_ALPHABET.length)];
  return `iDICE-ESONC-${year}-${suffix}`;
}
import { parseCloudinaryUrl } from '@/modules/storage/cloudinary.client';
import { sniffFileType } from '@/common/utils/file-sniff';

const PITCH_DECK_FOLDER = 'beneficiaries/pitch-decks';
const CAC_DOCUMENT_FOLDER = 'beneficiaries/cac-documents';
const CAC_DOCUMENT_TYPES = new Set(['pdf', 'jpg', 'png', 'webp', 'heic', 'heif']);
import {
  EsoBeneficiaryAccelerationDto,
  EsoBeneficiaryDto,
  EsoBeneficiaryIncubationDto,
  EsoBeneficiaryListDto,
  EsoBeneficiarySkillsDto,
} from './dto/eso-beneficiary-response.dto';
@Injectable()
export class BeneficiariesService {
  constructor(
    @InjectRepository(Beneficiary)
    private readonly beneficiaryRepo: Repository<Beneficiary>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    // private readonly cryptoService: CryptoService,
    private readonly configService: ConfigService,
    private readonly geoAllocationService: GeoAllocationService,
    private readonly storageService: StorageService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogService: AuditLogService,
  ) {}

  /**
   * Handles public intake registration with strict NDPA security & conditional validation
   */
  async listForAdmin(query: ListBeneficiariesDto) {
    const { page, limit, skip } = clampPagination(query.page, query.limit);

    const qb = this.beneficiaryRepo
      .createQueryBuilder('b')
      .leftJoin('b.assignedInstitution', 'institution')
      .leftJoin('b.skillsProfile', 'skills')
      .leftJoin('b.referralLink', 'referral')
      .select([
        'b.id',
        'b.referenceId',
        'b.fullName',
        'b.gender',
        'b.email',
        'b.phoneNumber',
        'b.pillar',
        'b.status',
        'b.stateOfResidence',
        'b.assignedInstitutionId',
        'b.createdAt',
      ])
      .addSelect(['institution.id', 'institution.name', 'institution.state'])
      .addSelect(['referral.id', 'referral.kind', 'referral.name'])
      .addSelect([
        'skills.id',
        'skills.skillTier',
        'skills.specificSkillArea',
        'skills.experienceLevel',
        'skills.knowledgeRating',
      ]);

    this.applyAdminFilters(qb, query);

    const [items, total] = await qb
      .orderBy('b.createdAt', 'DESC')
      .addOrderBy('b.id', 'ASC')
      .offset(skip)
      .limit(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: totalPagesFor(total, limit) };
  }

  private applyAdminFilters(qb: SelectQueryBuilder<Beneficiary>, query: ListBeneficiariesDto) {
    if (query.status) qb.andWhere('b.status = :status', { status: query.status });
    if (query.pillar) qb.andWhere('b.pillar = :pillar', { pillar: query.pillar });
    if (query.skillTier) qb.andWhere('skills.skillTier = :skillTier', { skillTier: query.skillTier });
    if (query.experienceLevel) {
      qb.andWhere('skills.experienceLevel = :experienceLevel', { experienceLevel: query.experienceLevel });
    }
    if (query.referralLinkId) {
      qb.andWhere('b.referralLinkId = :referralLinkId', { referralLinkId: query.referralLinkId });
    }
    if (query.institutionId) {
      qb.andWhere('b.assignedInstitutionId = :institutionId', {
        institutionId: query.institutionId,
      });
    }
    const term = query.search?.trim();
    if (term) {
      qb.andWhere(
        '(b.fullName ILIKE :term OR b.email ILIKE :term OR b.referenceId ILIKE :term)',
        { term: `%${escapeLikePattern(term)}%` },
      );
    }
  }

  async exportForAdmin(query: ListBeneficiariesDto) {
    const qb = this.beneficiaryRepo
      .createQueryBuilder('b')
      .leftJoin('b.assignedInstitution', 'institution')
      .leftJoin('b.preferredInstitution', 'preferred')
      .leftJoin('b.skillsProfile', 'skills')
      .leftJoin('b.referralLink', 'referral')
      .select([
        'b.id',
        'b.referenceId',
        'b.fullName',
        'b.gender',
        'b.ageBracket',
        'b.email',
        'b.phoneNumber',
        'b.pillar',
        'b.status',
        'b.stateOfResidence',
        'b.lga',
        'b.isNeet',
        'b.pwdAssistiveRequirement',
        'b.assignedInstitutionId',
        'b.allocatedAt',
        'b.createdAt',
      ])
      .addSelect(['institution.id', 'institution.name', 'preferred.id', 'preferred.name'])
      .addSelect(['referral.id', 'referral.kind', 'referral.name'])
      .addSelect(['skills.id', 'skills.skillTier', 'skills.specificSkillArea', 'skills.experienceLevel']);
    this.applyAdminFilters(qb, query);
    const rows = await qb.orderBy('b.createdAt', 'DESC').addOrderBy('b.id', 'ASC').getMany();

    const ids = rows.map((b) => b.id);
    const memberships = ids.length
      ? await this.dataSource
          .getRepository(CohortMember)
          .createQueryBuilder('m')
          .innerJoin('m.cohort', 'cohort')
          .select('m.beneficiaryId', 'beneficiaryId')
          .addSelect('cohort.name', 'name')
          .where('m.beneficiaryId IN (:...ids)', { ids })
          .andWhere('m.isActive = true')
          .orderBy('m.enrolledAt', 'ASC')
          .getRawMany<{ beneficiaryId: string; name: string }>()
      : [];
    const cohortsOf = new Map<string, string[]>();
    for (const m of memberships) cohortsOf.set(m.beneficiaryId, [...(cohortsOf.get(m.beneficiaryId) ?? []), m.name]);

    return rows.map((b) => ({
      id: b.id,
      referenceId: b.referenceId,
      fullName: b.fullName,
      email: b.email,
      phoneNumber: b.phoneNumber,
      gender: b.gender,
      ageBracket: b.ageBracket ?? null,
      stateOfResidence: b.stateOfResidence,
      lga: b.lga ?? null,
      pillar: b.pillar,
      status: b.status,
      skillTier: b.skillsProfile?.skillTier ?? null,
      course: b.skillsProfile?.specificSkillArea ?? null,
      experienceLevel: b.skillsProfile?.experienceLevel ?? null,
      preferredInstitution: b.preferredInstitution?.name ?? null,
      assignedInstitution: b.assignedInstitution?.name ?? null,
      cohorts: cohortsOf.get(b.id) ?? [],
      isPwd: !!b.pwdAssistiveRequirement?.trim(),
      isNeet: b.isNeet,
      createdAt: b.createdAt,
      allocatedAt: b.allocatedAt ?? null,
      referral: b.referralLink ? { id: b.referralLink.id, kind: b.referralLink.kind, name: b.referralLink.name } : null,
    }));
  }

  /**
   * A matched ESO's own view of their cohort: only beneficiaries actually ALLOCATED
   * (by a SYSADMIN, via updateStatusForAdmin) to the Centre of Excellence this ESO is
   * matched to — never everyone who merely typed that CoE as a preference at intake,
   * and never NIN (not selected off the entity by default) or other KYC fields an ESO
   * doesn't need to run training/incubation/acceleration.
   *
   * The caller (ApplicationsService.getApplicantBeneficiaries) is responsible for
   * resolving institutionId from the ESO's own committed Match record — this method
   * trusts whatever institutionId it is given, so it must never be called with one
   * sourced from client input.
   */
  async listForEso(institutionIds: string[]): Promise<EsoBeneficiaryListDto> {
    const found = institutionIds.length
      ? await this.dataSource.getRepository(Institution).find({ where: { id: In(institutionIds) } })
      : [];
    const institutions = institutionIds
      .map((id) => found.find((i) => i.id === id))
      .filter((i): i is Institution => !!i)
      .map((i) => ({ id: i.id, name: i.name, state: i.state }));
    if (institutions.length === 0) throw new NotFoundException('Institution not found');
    const centreIds = institutions.map((i) => i.id);

    const beneficiaries = await this.beneficiaryRepo.find({
      where: { assignedInstitutionId: In(centreIds), status: BeneficiaryStatus.ALLOCATED },
      relations: { skillsProfile: true, incubationProfile: true, accelerationProfile: true },
      order: { allocatedAt: 'DESC' },
    });

    const memberships = beneficiaries.length
      ? await this.dataSource.getRepository(CohortMember).find({
          where: { beneficiaryId: In(beneficiaries.map((b) => b.id)), isActive: true },
          relations: { cohort: true },
          order: { enrolledAt: 'DESC' },
        })
      : [];
    const centreOf = new Map(beneficiaries.map((b) => [b.id, b.assignedInstitutionId]));
    const cohortOf = new Map<string, { cohortId: string; cohortName: string }>();
    for (const member of memberships) {
      if (member.cohort?.institutionId !== centreOf.get(member.beneficiaryId) || cohortOf.has(member.beneficiaryId)) continue;
      cohortOf.set(member.beneficiaryId, { cohortId: member.cohortId, cohortName: member.cohort.name });
    }

    return {
      institution: institutions[0],
      institutions,
      items: beneficiaries.map((b) => this.toEsoBeneficiaryDto(b, cohortOf.get(b.id) ?? null)),
    };
  }

  private toEsoBeneficiaryDto(
    b: Beneficiary,
    cohort: { cohortId: string; cohortName: string } | null = null,
  ): EsoBeneficiaryDto {
    const skillsProfile: EsoBeneficiarySkillsDto | null = b.skillsProfile
      ? {
          preferredHubType: b.skillsProfile.preferredHubType,
          skillTier: b.skillsProfile.skillTier,
          specificSkillArea: b.skillsProfile.specificSkillArea,
          priorExperience: b.skillsProfile.priorExperience ?? null,
          highestEducationLevel: b.skillsProfile.highestEducationLevel ?? b.highestEducationLevel ?? '',
          ownsPersonalDevice: b.skillsProfile.ownsPersonalDevice,
          deviceAccess: b.skillsProfile.deviceAccess ?? null,
          hasReliableInternet: b.skillsProfile.hasReliableInternet,
          portfolioLink: b.skillsProfile.portfolioLink ?? null,
          focusArea: b.skillsProfile.focusArea ?? null,
          preferredSkill: b.skillsProfile.preferredSkill ?? null,
          experienceLevel: b.skillsProfile.experienceLevel ?? null,
          knowledgeRating: b.skillsProfile.knowledgeRating ?? null,
          coursesTaken: b.skillsProfile.coursesTaken ?? null,
          confidenceRating: b.skillsProfile.confidenceRating ?? null,
          practicalApplication: b.skillsProfile.practicalApplication ?? null,
          independence: b.skillsProfile.independence ?? null,
          deliveryFormat: b.skillsProfile.deliveryFormat ?? null,
          hasSmartphone: b.skillsProfile.hasSmartphone ?? null,
          hasBackupPower: b.skillsProfile.hasBackupPower ?? null,
        }
      : null;

    const incubationProfile: EsoBeneficiaryIncubationDto | null = b.incubationProfile
      ? {
          ventureName: b.incubationProfile.ventureName ?? null,
          sectorFocus: b.incubationProfile.sectorFocus,
          problemStatement: b.incubationProfile.problemStatement,
          proposedSolution: b.incubationProfile.proposedSolution,
          targetCustomer: b.incubationProfile.targetCustomer,
          currentStage: b.incubationProfile.currentStage,
          teamSizeAndRoles: b.incubationProfile.teamSizeAndRoles,
          technologyPlatform: b.incubationProfile.technologyPlatform ?? null,
          supportNeeded: b.incubationProfile.supportNeeded ?? null,
          availableForFullDuration: b.incubationProfile.availableForFullDuration,
          details: withoutFiles(b.incubationProfile.details),
        }
      : null;

    const accelerationProfile: EsoBeneficiaryAccelerationDto | null = b.accelerationProfile
      ? {
          registeredBusinessName: b.accelerationProfile.registeredBusinessName,
          cacRegistrationNumber: b.accelerationProfile.cacRegistrationNumber,
          yearFounded: b.accelerationProfile.yearFounded,
          sector: b.accelerationProfile.sector,
          employeeCount: b.accelerationProfile.employeeCount ?? null,
          estimatedMonthlyRevenueNgn: b.accelerationProfile.estimatedMonthlyRevenueNgn ?? null,
          keyTraction: b.accelerationProfile.keyTraction ?? null,
          hasRaisedExternalFunding: b.accelerationProfile.hasRaisedExternalFunding,
          fundingSourceDetails: b.accelerationProfile.fundingSourceDetails ?? null,
          primaryGrowthChallenge: b.accelerationProfile.primaryGrowthChallenge,
          supportNeeded: b.accelerationProfile.supportNeeded ?? null,
          twelveMonthGrowthTarget: b.accelerationProfile.twelveMonthGrowthTarget ?? null,
          liveProductUrl: b.accelerationProfile.liveProductUrl ?? null,
          hasPitchDeck: !!b.accelerationProfile.pitchDeckStorageKey,
          developmentStage: b.accelerationProfile.developmentStage ?? null,
          teamSize: b.accelerationProfile.teamSize ?? null,
          hasCacDocument: !!b.accelerationProfile.cacDocumentStorageKey,
          details: withoutFiles(b.accelerationProfile.details),
        }
      : null;

    return {
      id: b.id,
      referenceId: b.referenceId,
      fullName: b.fullName,
      firstName: b.firstName ?? null,
      middleName: b.middleName ?? null,
      lastName: b.lastName ?? null,
      gender: b.gender,
      email: b.email,
      phoneNumber: b.phoneNumber,
      isNeet: b.isNeet,
      isCurrentStudent: b.isCurrentStudent,
      isRecentGraduate: b.isRecentGraduate,
      academicStatus: b.academicStatus ?? null,
      employmentStatus: b.employmentStatus ?? null,
      highestEducationLevel: b.highestEducationLevel ?? b.skillsProfile?.highestEducationLevel ?? null,
      institutionName: b.institutionName ?? null,
      studentMatricNumber: b.studentMatricNumber ?? null,
      studentLevel: b.studentLevel ?? null,
      pwdAssistiveRequirement: b.pwdAssistiveRequirement ?? null,
      stateOfOrigin: b.stateOfOrigin,
      stateOfResidence: b.stateOfResidence,
      lga: b.lga,
      pillar: b.pillar,
      status: b.status,
      allocatedAt: b.allocatedAt ? new Date(b.allocatedAt).toISOString() : null,
      statementOfPurpose: b.statementOfPurpose ?? null,
      skillsProfile,
      incubationProfile,
      accelerationProfile,
      assignedInstitutionId: b.assignedInstitutionId ?? null,
      cohortId: cohort?.cohortId ?? null,
      cohortName: cohort?.cohortName ?? null,
    };
  }

  private async resolveReferralLinkId(raw: unknown): Promise<string | null> {
    const code = normaliseReferralCode(raw);
    if (!code) return null;
    try {
      const link = await this.dataSource.getRepository(ReferralLink).findOne({
        where: { code, isActive: true },
        select: { id: true },
      });
      return link?.id ?? null;
    } catch {
      return null;
    }
  }

  async getForAdmin(id: string) {
    const b = await this.beneficiaryRepo.findOne({
      where: { id },
      relations: { ...FULL_DETAIL_RELATIONS, referralLink: true },
    });
    if (!b) throw new NotFoundException('Beneficiary not found');
    return {
      ...this.toFullDetail(b),
      referral: b.referralLink
        ? { id: b.referralLink.id, kind: b.referralLink.kind, name: b.referralLink.name, code: b.referralLink.code }
        : null,
    };
  }

  async getForEso(institutionIds: string[], beneficiaryId: string) {
    const b = await this.findAllocatedForEso(institutionIds, beneficiaryId);
    const member = await this.dataSource.getRepository(CohortMember).findOne({
      where: { beneficiaryId: b.id, isActive: true, cohort: { institutionId: b.assignedInstitutionId } },
      relations: { cohort: true },
      order: { enrolledAt: 'DESC' },
    });
    const cohort = member ? { cohortId: member.cohortId, cohortName: member.cohort.name } : null;
    return this.toFullDetail(b, cohort, false);
  }

  async getDocumentForEso(institutionIds: string[], beneficiaryId: string, kind: 'cac-document' | 'pitch-deck') {
    await this.findAllocatedForEso(institutionIds, beneficiaryId);
    return this.getDocumentForAdmin(beneficiaryId, kind);
  }

  private async findAllocatedForEso(institutionIds: string[], beneficiaryId: string) {
    if (institutionIds.length === 0) {
      throw new NotFoundException('This beneficiary is not allocated to your Centre of Excellence');
    }
    const b = await this.beneficiaryRepo.findOne({
      where: { id: beneficiaryId, assignedInstitutionId: In(institutionIds), status: BeneficiaryStatus.ALLOCATED },
      relations: FULL_DETAIL_RELATIONS,
    });
    if (!b) throw new NotFoundException('This beneficiary is not allocated to your Centre of Excellence');
    return b;
  }

  private toFullDetail(
    b: Beneficiary,
    cohort: { cohortId: string; cohortName: string } | null = null,
    includeIdDocument = true,
  ) {
    const institutionRef = (institution?: Institution | null) =>
      institution
        ? { id: institution.id, name: institution.name, state: institution.state, hubType: institution.hubType }
        : null;
    return {
      ...this.toEsoBeneficiaryDto(b, cohort),
      dateOfBirth: b.dateOfBirth,
      homeAddress: b.homeAddress,
      emergencyContactName: b.emergencyContactName ?? null,
      emergencyContactRelationship: b.emergencyContactRelationship ?? null,
      emergencyContactPhone: b.emergencyContactPhone ?? null,
      preferredInstitution: institutionRef(b.preferredInstitution),
      assignedInstitution: institutionRef(b.assignedInstitution),
      createdAt: b.createdAt,
      signedAt: b.signedAt ?? null,
      ageBracket: b.ageBracket ?? null,
      commitmentHoursConfirmed: b.commitmentHoursConfirmed ?? null,
      ...(includeIdDocument ? { hasGovernmentIdDocument: !!b.governmentIdStorageKey } : {}),
      signatureName: b.signatureName ?? null,
      informationAccurateConfirmed: b.informationAccurateConfirmed,
      falseInformationAcknowledged: b.falseInformationAcknowledged,
      ndprConsentGiven: b.ndprConsentGiven,
      codeOfConductAccepted: b.codeOfConductAccepted,
      incubationDetails: b.incubationProfile?.details ?? null,
      accelerationDetails: b.accelerationProfile?.details ?? null,
    };
  }

  async getDocumentForAdmin(id: string, kind: 'cac-document' | 'pitch-deck' | 'id-document') {
    let storageKey: string | null | undefined;
    if (kind === 'id-document') {
      const beneficiary = await this.beneficiaryRepo.findOne({ where: { id } });
      storageKey = beneficiary?.governmentIdStorageKey;
    } else {
      const profile = await this.dataSource
        .getRepository(BeneficiaryAccelerationProfile)
        .findOne({ where: { beneficiaryId: id } });
      storageKey = kind === 'cac-document' ? profile?.cacDocumentStorageKey : profile?.pitchDeckStorageKey;
    }
    if (!storageKey) throw new NotFoundException('No document of this kind is on file for this beneficiary');
    const buffer = await this.storageService.readFile(storageKey);
    const sniffed = sniffFileType(buffer);
    const tail = storageKey.split(/[?#]/)[0].split('/').pop() || kind;
    const base = decodeURIComponent(tail).replace(/\.[a-z0-9]{1,8}$/i, '');
    return {
      buffer,
      fileName: sniffed ? `${base}.${sniffed.ext}` : decodeURIComponent(tail),
      contentType: sniffed?.mime ?? 'application/octet-stream',
    };
  }

  async bulkUpdateStatusForAdmin(dto: BulkUpdateBeneficiaryStatusDto, actor: JwtPayload) {
    const succeeded: string[] = [];
    const failed: { id: string; reason: string }[] = [];
    for (const id of dto.ids) {
      try {
        await this.updateStatusForAdmin(id, { status: dto.status, institutionId: dto.institutionId });
        succeeded.push(id);
      } catch (error) {
        failed.push({ id, reason: (error as Error).message || 'Could not update this beneficiary' });
      }
    }
    await this.auditLogService.record({
      actorId: actor.sub,
      actorRole: actor.role,
      action: 'BENEFICIARY_BULK_STATUS_UPDATE',
      entityType: 'Beneficiary',
      entityId: dto.ids[0],
      metadata: {
        status: dto.status,
        institutionId: dto.institutionId ?? null,
        requested: dto.ids.length,
        succeeded: succeeded.length,
        failed,
      },
    });
    return { status: dto.status, succeeded, failed };
  }

  async updateStatusForAdmin(id: string, dto: UpdateBeneficiaryStatusDto) {
    const beneficiary = await this.beneficiaryRepo.findOne({ where: { id } });
    if (!beneficiary) throw new NotFoundException('Beneficiary not found');

    if (!canTransitionBeneficiary(beneficiary.status, dto.status)) {
      throw new BadRequestException(
        `Cannot move a beneficiary from ${beneficiary.status} to ${dto.status}`,
      );
    }

    let allocatedInstitutionName: string | null = null;
    if (dto.status === BeneficiaryStatus.ALLOCATED) {
      const institutionId = dto.institutionId ?? beneficiary.assignedInstitutionId;
      if (!institutionId) {
        throw new BadRequestException(
          'institutionId is required to allocate a beneficiary',
        );
      }
      const institution = await this.dataSource
        .getRepository(Institution)
        .findOne({ where: { id: institutionId, isActive: true } });
      if (!institution) {
        throw new BadRequestException('Institution not found or inactive');
      }
      if (beneficiary.pillar === Pillar.SKILLS) {
        const skills = await this.dataSource
          .getRepository(BeneficiarySkillsProfile)
          .findOne({ where: { beneficiaryId: beneficiary.id } });
        if (skills && !hubsShareCourses(institution.hubType, skills.preferredHubType)) {
          throw new BadRequestException(
            `${institution.name} is a ${institution.hubType.toLowerCase()} hub and does not run "${skills.specificSkillArea}", the ${skills.preferredHubType.toLowerCase()} course this person applied for. Allocate them to a ${skills.preferredHubType.toLowerCase()} hub instead.`,
          );
        }
      }
      if (institution.beneficiaryCapacity > 0) {
        const allocated = await this.beneficiaryRepo.count({
          where: {
            assignedInstitutionId: institutionId,
            status: BeneficiaryStatus.ALLOCATED,
          },
        });
        if (allocated >= institution.beneficiaryCapacity) {
          throw new ConflictException(
            `${institution.name} is at capacity (${institution.beneficiaryCapacity})`,
          );
        }
      }
      beneficiary.assignedInstitutionId = institutionId;
      allocatedInstitutionName = institution.name;
      beneficiary.allocatedAt = new Date();
    } else if (dto.institutionId) {
      throw new BadRequestException(
        'institutionId is only accepted when allocating',
      );
    }

    beneficiary.status = dto.status;
    await this.beneficiaryRepo.save(beneficiary);

    if (allocatedInstitutionName) {
      try {
        await this.notificationsService.sendBeneficiaryAllocated(
          beneficiary.email,
          beneficiary.phoneNumber,
          beneficiary.referenceId,
          allocatedInstitutionName,
        );
      } catch {
        // The allocation is already saved; a failed email must not undo or fail it.
      }
    }

    const updated = await this.beneficiaryRepo.findOneOrFail({
      where: { id },
      relations: { assignedInstitution: true },
    });
    return {
      id: updated.id,
      referenceId: updated.referenceId,
      fullName: updated.fullName,
      gender: updated.gender,
      email: updated.email,
      phoneNumber: updated.phoneNumber,
      pillar: updated.pillar,
      status: updated.status,
      stateOfResidence: updated.stateOfResidence,
      assignedInstitutionId: updated.assignedInstitutionId ?? null,
      assignedInstitution: updated.assignedInstitution
        ? {
            id: updated.assignedInstitution.id,
            name: updated.assignedInstitution.name,
            state: updated.assignedInstitution.state,
          }
        : null,
      createdAt: updated.createdAt,
    };
  }

  async registerIntake(dto: CreateBeneficiaryDto): Promise<Beneficiary> {
    // ---- 1. Server-Side Conditional Pillar Payload Rules ----
    this.validatePillarPayloads(dto);
    const statusProblem = checkAcademicStatus(dto);
    if (statusProblem) throw new BadRequestException(statusProblem);
    if (dto.governmentIdStorageKey && !parseCloudinaryUrl(dto.governmentIdStorageKey)) {
      throw new UnprocessableEntityException('The ID document was not uploaded through this form. Upload it again.');
    }
    const declarationsMissing = [
      dto.informationAccurateConfirmed,
      dto.falseInformationAcknowledged,
      dto.ndprConsentGiven,
      dto.codeOfConductAccepted,
    ].some((confirmed) => confirmed !== true);
    if (declarationsMissing) {
      throw new UnprocessableEntityException('Confirm all four declarations before submitting.');
    }
    if (dto.pillar === Pillar.SKILLS && dto.skillsProfile) {
      const preferred = await this.dataSource.getRepository(Institution).findOne({
        where: { id: dto.preferredInstitutionId },
      });
      const courseProblem = checkCourseForTier(
        dto.skillsProfile.skillTier,
        dto.skillsProfile.specificSkillArea,
        preferred?.hubType,
      );
      if (courseProblem) throw new UnprocessableEntityException(courseProblem);
    }
    const referralLinkId = await this.resolveReferralLinkId(dto.referralCode);
    const fullName = [dto.firstName, dto.middleName ?? '', dto.lastName].map((part) => part.trim()).filter(Boolean).join(' ');

    // ---- 2. Email & NIN Deduplication Check ----
    const existingEmail = await this.beneficiaryRepo.findOne({
      where: { email: dto.email.toLowerCase().trim() },
    });
    if (existingEmail) {
      throw new ConflictException(
        'An application with this email address has already been submitted.',
      );
    }

    // Encrypt NIN at rest and compute deterministic hash for unique lookup
    const nin_hash = this.configService.getOrThrow<string>('nin.hashKey');
    const hashedNin = hashDeterministic(dto.nin, nin_hash);

    const encryptedNin = encrypt(
      dto.nin,
      this.configService.getOrThrow<string>('nin.encryptionKey'),
    );

    const existingNin = await this.beneficiaryRepo.findOne({
      where: { ninHash: hashedNin },
    });
    if (existingNin) {
      throw new ConflictException(
        'An application with this National Identification Number (NIN) has already been submitted.',
      );
    }

    const accelerationColumns =
      dto.pillar === Pillar.ACCELERATION && dto.accelerationProfile
        ? deriveAccelerationColumns(dto.accelerationProfile.details)
        : null;
    const cac = accelerationColumns?.cacRegistrationNumber;
    if (cac) {
      const existingCac = await this.dataSource
        .getRepository(BeneficiaryAccelerationProfile)
        .createQueryBuilder('profile')
        .where('LOWER(TRIM(profile.cacRegistrationNumber)) = LOWER(:cac)', { cac })
        .getCount();
      if (existingCac > 0) {
        throw new ConflictException(
          'A business with this CAC registration number has already applied for acceleration.',
        );
      }
    }

    // ---- 3. Geo/Hub Allocation ----
    const assignedInstitution = await this.geoAllocationService.allocateHub(
      dto.preferredInstitutionId,
      dto.stateOfResidence,
      dto.pillar === Pillar.SKILLS ? dto.skillsProfile?.preferredHubType : null,
    );
    const assignedInstitutionId = assignedInstitution.id;
    const highestEducationLevel =
      (dto.highestEducationLevel ?? (dto.pillar === Pillar.SKILLS ? dto.skillsProfile?.highestEducationLevel : undefined))?.trim() ||
      null;

    let referenceId = generateBeneficiaryReference();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const taken = await this.beneficiaryRepo.count({ where: { referenceId } });
      if (!taken) break;
      referenceId = generateBeneficiaryReference();
    }

    // ---- 5. Database Transaction Execution ----
    let beneficiary: Beneficiary;
    try {
      beneficiary = await this.dataSource.transaction(async (manager) => {
        // Build core beneficiary entity
        const beneficiary = manager.create(Beneficiary, {
          referenceId,
          fullName,
          firstName: dto.firstName.trim(),
          middleName: dto.middleName?.trim() || null,
          lastName: dto.lastName.trim(),
          dateOfBirth: dto.dateOfBirth,
          gender: dto.gender,
          ageBracket: dto.ageBracket,
          phoneNumber: dto.phoneNumber,
          email: dto.email.toLowerCase().trim(),
          nin: encryptedNin,
          ninHash: hashedNin,
          pwdAssistiveRequirement: dto.pwdAssistiveRequirement,
          isNeet: dto.isNeet,
          isCurrentStudent: dto.isCurrentStudent,
          institutionName: dto.institutionName,
          studentMatricNumber: dto.studentMatricNumber,
          studentLevel: dto.isCurrentStudent ? dto.studentLevel?.trim() || null : null,
          isRecentGraduate: dto.isRecentGraduate,
          academicStatus: dto.academicStatus,
          employmentStatus: dto.employmentStatus,
          highestEducationLevel,
          emergencyContactName: dto.emergencyContactName,
          emergencyContactRelationship: dto.emergencyContactRelationship,
          emergencyContactPhone: dto.emergencyContactPhone,
          stateOfOrigin: dto.stateOfOrigin,
          stateOfResidence: dto.stateOfResidence,
          lga: dto.lga,
          homeAddress: dto.homeAddress,
          pillar: dto.pillar,
          preferredInstitutionId: dto.preferredInstitutionId,
          assignedInstitutionId,
          referralLinkId,
          statementOfPurpose: dto.statementOfPurpose,
          ndprConsentGiven: dto.ndprConsentGiven,
          codeOfConductAccepted: dto.codeOfConductAccepted,
          informationAccurateConfirmed: dto.informationAccurateConfirmed,
          falseInformationAcknowledged: dto.falseInformationAcknowledged,
          signatureName: dto.signatureName.trim(),
          commitmentHoursConfirmed: dto.commitmentHoursConfirmed ?? null,
          governmentIdStorageKey: dto.governmentIdStorageKey ?? null,
          signedAt: new Date(),
          status: BeneficiaryStatus.SUBMITTED,
        });

        const savedBeneficiary = await manager.save(beneficiary);

        // Save corresponding dynamic pillar profile
        if (dto.pillar === Pillar.SKILLS && dto.skillsProfile) {
          const skillsProfile = manager.create(BeneficiarySkillsProfile, {
            ...dto.skillsProfile,
            priorExperience: dto.skillsProfile.priorExperience?.trim() || undefined,
            highestEducationLevel: highestEducationLevel ?? '',
            beneficiaryId: savedBeneficiary.id,
          });
          await manager.save(skillsProfile);
        } else if (dto.pillar === Pillar.INCUBATION && dto.incubationProfile) {
          const incubationProfile = manager.create(BeneficiaryIncubationProfile, {
            ...deriveIncubationColumns(dto.incubationProfile.details),
            details: dto.incubationProfile.details,
            beneficiaryId: savedBeneficiary.id,
          });
          await manager.save(incubationProfile);
        } else if (dto.pillar === Pillar.ACCELERATION && dto.accelerationProfile && accelerationColumns) {
          const accelerationProfile = manager.create(BeneficiaryAccelerationProfile, {
            ...accelerationColumns,
            details: dto.accelerationProfile.details,
            beneficiaryId: savedBeneficiary.id,
          });
          await manager.save(accelerationProfile);
        }

        // Re-fetch complete beneficiary with relations
        return await manager.findOneOrFail(Beneficiary, {
          where: { id: savedBeneficiary.id },
          relations: {
            skillsProfile: true,
            incubationProfile: true,
            accelerationProfile: true,
            preferredInstitution: true,
          },
        });
      });
    } catch (error) {
      if (error instanceof QueryFailedError && (error as unknown as { code?: string }).code === '23505') {
        const detail = String((error as unknown as { detail?: string }).detail ?? '');
        throw new ConflictException(
          /cacRegistrationNumber/i.test(detail)
            ? 'A business with this CAC registration number has already applied for acceleration.'
            : /ninHash/i.test(detail)
              ? 'An application with this National Identification Number (NIN) has already been submitted.'
              : 'An application with this email address has already been submitted.',
        );
      }
      throw error;
    }

    // Sent after the transaction commits, not inside it — a confirmation email
    // failing (e.g. the mail provider being briefly unavailable) shouldn't roll back
    // an otherwise-successful registration. Previously this was never called at all,
    // so a beneficiary got no confirmation of any kind beyond the frontend's
    // client-side success screen.
    try {
      await this.notificationsService.sendBeneficiaryConfirmation(
        beneficiary.email,
        beneficiary.phoneNumber,
        beneficiary.referenceId,
      );
    } catch {
      // Swallowed deliberately — the registration itself already succeeded and is
      // committed; a notification failure shouldn't turn into a 500 for the
      // applicant after their data was saved correctly.
    }

    return beneficiary;
  }

  /**
   * Pitch Deck document upload prior to public intake form submission
   */
  async uploadPitchDeck(
    file: Express.Multer.File,
  ): Promise<{ storageKey: string }> {
    if (!file) throw new BadRequestException('Pitch deck file is required');
    if (file.size > 10 * 1024 * 1024) {
      throw new BadRequestException(
        'Pitch deck file size must not exceed 10MB',
      );
    }

    const storageKey = await this.storageService.uploadFile(
      file.buffer,
      PITCH_DECK_FOLDER,
      file.originalname,
    );

    return { storageKey };
  }

  async uploadCacDocument(file: Express.Multer.File): Promise<{ storageKey: string; fileName: string; contentType: string }> {
    if (!file?.buffer?.length) throw new BadRequestException('Attach the CAC certificate to upload');
    if (file.size > 10 * 1024 * 1024) {
      throw new BadRequestException('The CAC document must not be larger than 10MB');
    }
    const sniffed = sniffFileType(file.buffer);
    if (!sniffed || !CAC_DOCUMENT_TYPES.has(sniffed.ext)) {
      throw new BadRequestException('Upload the CAC certificate as a PDF or a clear photo (JPEG, PNG, WebP or HEIC).');
    }
    const stored = await this.storageService.uploadEvidence(
      file.buffer,
      CAC_DOCUMENT_FOLDER,
      file.originalname,
      sniffed.mime,
    );
    return { storageKey: stored.storageKey, fileName: stored.fileName, contentType: stored.contentType };
  }

  private validatePillarPayloads(dto: CreateBeneficiaryDto): void {
    if (dto.pillar === Pillar.SKILLS) {
      if (!dto.skillsProfile) {
        throw new UnprocessableEntityException(
          'skillsProfile is required when Pillar is set to SKILLS.',
        );
      }
      if (dto.incubationProfile || dto.accelerationProfile) {
        throw new UnprocessableEntityException(
          'Cannot submit incubationProfile or accelerationProfile when Pillar is SKILLS.',
        );
      }
    }
    if (!dto.highestEducationLevel && !(dto.pillar === Pillar.SKILLS && dto.skillsProfile?.highestEducationLevel)) {
      throw new UnprocessableEntityException('Select your highest level of education completed.');
    }

    if (dto.pillar === Pillar.INCUBATION) {
      if (!dto.incubationProfile) {
        throw new UnprocessableEntityException(
          'incubationProfile is required when Pillar is set to INCUBATION.',
        );
      }
      if (dto.skillsProfile || dto.accelerationProfile) {
        throw new UnprocessableEntityException(
          'Cannot submit skillsProfile or accelerationProfile when Pillar is INCUBATION.',
        );
      }
      const problems = checkAnswers(INCUBATION_QUESTIONS, dto.incubationProfile.details);
      if (problems.length) {
        throw new UnprocessableEntityException({ statusCode: 422, error: 'Unprocessable Entity', message: problems });
      }
    }

    if (dto.pillar === Pillar.ACCELERATION) {
      if (!dto.accelerationProfile) {
        throw new UnprocessableEntityException(
          'accelerationProfile is required when Pillar is set to ACCELERATION.',
        );
      }
      if (dto.skillsProfile || dto.incubationProfile) {
        throw new UnprocessableEntityException(
          'Cannot submit skillsProfile or incubationProfile when Pillar is ACCELERATION.',
        );
      }

      const problems = checkAnswers(ACCELERATION_QUESTIONS, dto.accelerationProfile.details);
      if (problems.length) {
        throw new UnprocessableEntityException({ statusCode: 422, error: 'Unprocessable Entity', message: problems });
      }
    }
  }
}
