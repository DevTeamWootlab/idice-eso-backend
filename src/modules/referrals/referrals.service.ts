import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { ReferralKind, ReferralLink } from './entities/referral-link.entity';
import { CreateEsoReferralsDto, CreateFocalPersonsDto, UpdateReferralLinkDto } from './dto/referral.dto';
import { generateReferralCode, normaliseReferralCode } from './referral-code';
import { Beneficiary } from '@/modules/beneficiaries/entities/beneficiary.entity';
import { Application } from '@/modules/applications/entities/application.entity';
import { User } from '@/modules/users/entities/user.entity';
import { Match, MatchStatus } from '@/modules/matching/entities/match.entity';
import { BeneficiaryStatus, Pillar } from '@/common/enums/beneficiary.enum';
import { NotificationsService } from '@/modules/notifications/notifications.service';
import { AuditLogService } from '@/modules/audit-log/audit-log.service';
import { JwtPayload } from '@/common/interfaces/jwt-payload.interface';

export interface ApplicationCounts {
  total: number;
  SKILLS: number;
  INCUBATION: number;
  ACCELERATION: number;
  allocated: number;
}

const emptyCounts = (): ApplicationCounts => ({ total: 0, SKILLS: 0, INCUBATION: 0, ACCELERATION: 0, allocated: 0 });

@Injectable()
export class ReferralsService {
  constructor(
    @InjectRepository(ReferralLink) private readonly linkRepo: Repository<ReferralLink>,
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async resolveActiveCode(raw: unknown): Promise<ReferralLink | null> {
    const code = normaliseReferralCode(raw);
    if (!code) return null;
    return this.linkRepo.findOne({ where: { code, isActive: true } });
  }

  async list() {
    const links = await this.linkRepo.find({ order: { createdAt: 'DESC' } });
    const rows = links.length
      ? await this.dataSource
          .getRepository(Beneficiary)
          .createQueryBuilder('b')
          .select('b.referralLinkId', 'referralLinkId')
          .addSelect('b.pillar', 'pillar')
          .addSelect('b.status', 'status')
          .addSelect('COUNT(*)', 'count')
          .where('b.referralLinkId IN (:...ids)', { ids: links.map((l) => l.id) })
          .groupBy('b.referralLinkId')
          .addGroupBy('b.pillar')
          .addGroupBy('b.status')
          .getRawMany<{ referralLinkId: string; pillar: Pillar; status: BeneficiaryStatus; count: string }>()
      : [];
    const countsOf = new Map<string, ApplicationCounts>();
    for (const row of rows) {
      const counts = countsOf.get(row.referralLinkId) ?? emptyCounts();
      const n = Number(row.count) || 0;
      counts.total += n;
      if (row.pillar in counts) counts[row.pillar as Pillar] += n;
      if (row.status === BeneficiaryStatus.ALLOCATED) counts.allocated += n;
      countsOf.set(row.referralLinkId, counts);
    }
    const items = links.map((link) => ({ ...this.toDto(link), applications: countsOf.get(link.id) ?? emptyCounts() }));
    return {
      items,
      totals: {
        links: links.length,
        activeLinks: links.filter((l) => l.isActive).length,
        focalPersons: links.filter((l) => l.kind === ReferralKind.FOCAL_PERSON).length,
        esos: links.filter((l) => l.kind === ReferralKind.ESO).length,
        applications: items.reduce((sum, item) => sum + item.applications.total, 0),
      },
    };
  }

  async createFocalPersons(actor: JwtPayload, dto: CreateFocalPersonsDto) {
    const emails = dto.people.map((p) => p.email);
    const duplicateInBatch = emails.find((email, index) => emails.indexOf(email) !== index);
    if (duplicateInBatch) {
      throw new BadRequestException(`${duplicateInBatch} is entered more than once.`);
    }
    const existing = await this.linkRepo.find({
      where: { kind: ReferralKind.FOCAL_PERSON, email: In(emails) },
    });
    if (existing.length) {
      throw new ConflictException(
        `A focal person link already exists for ${existing.map((l) => l.email).join(', ')}.`,
      );
    }
    const created: ReferralLink[] = [];
    for (const person of dto.people) {
      created.push(
        await this.saveWithUniqueCode({
          kind: ReferralKind.FOCAL_PERSON,
          name: person.fullName,
          email: person.email,
          applicationId: null,
          createdById: actor.sub,
        }),
      );
    }
    await this.audit(actor, 'REFERRAL_LINKS_CREATED', created[0].id, {
      kind: ReferralKind.FOCAL_PERSON,
      count: created.length,
    });
    return created.map((link) => ({ ...this.toDto(link), applications: emptyCounts() }));
  }

  async esoOptions() {
    const accepted = await this.dataSource
      .getRepository(Match)
      .createQueryBuilder('m')
      .select('DISTINCT m.applicationId', 'applicationId')
      .where('m.status = :status', { status: MatchStatus.ACCEPTED })
      .getRawMany<{ applicationId: string }>();
    const ids = accepted.map((r) => r.applicationId);
    if (ids.length === 0) return [];
    const applications = await this.dataSource.getRepository(Application).find({
      where: { id: In(ids) },
      select: { id: true, organisationLegalName: true, applicationRef: true, submittedByOrgId: true },
    });
    const users = await this.dataSource.getRepository(User).find({
      where: { id: In(applications.map((a) => a.submittedByOrgId)) },
      select: { id: true, email: true },
    });
    const links = await this.linkRepo.find({ where: { kind: ReferralKind.ESO, applicationId: In(ids) } });
    return applications
      .map((a) => ({
        applicationId: a.id,
        name: a.organisationLegalName || a.applicationRef,
        email: users.find((u) => u.id === a.submittedByOrgId)?.email ?? null,
        hasLink: links.some((l) => l.applicationId === a.id),
      }))
      .sort((x, y) => x.name.localeCompare(y.name));
  }

  async createEsoLinks(actor: JwtPayload, dto: CreateEsoReferralsDto) {
    const options = await this.esoOptions();
    const ids = Array.from(new Set(dto.applicationIds));
    const chosen = ids.map((id) => options.find((o) => o.applicationId === id));
    if (chosen.some((o) => !o)) {
      throw new BadRequestException('Only ESOs matched to a Centre of Excellence can be given a link.');
    }
    const already = chosen.filter((o) => o!.hasLink);
    if (already.length) {
      throw new ConflictException(`A link already exists for ${already.map((o) => o!.name).join(', ')}.`);
    }
    const missingEmail = chosen.filter((o) => !o!.email);
    if (missingEmail.length) {
      throw new BadRequestException(`No portal email found for ${missingEmail.map((o) => o!.name).join(', ')}.`);
    }
    const created: ReferralLink[] = [];
    for (const option of chosen) {
      created.push(
        await this.saveWithUniqueCode({
          kind: ReferralKind.ESO,
          name: option!.name,
          email: option!.email!,
          applicationId: option!.applicationId,
          createdById: actor.sub,
        }),
      );
    }
    await this.audit(actor, 'REFERRAL_LINKS_CREATED', created[0].id, { kind: ReferralKind.ESO, count: created.length });
    return created.map((link) => ({ ...this.toDto(link), applications: emptyCounts() }));
  }

  async update(actor: JwtPayload, id: string, dto: UpdateReferralLinkDto) {
    const link = await this.linkRepo.findOne({ where: { id } });
    if (!link) throw new NotFoundException('Referral link not found');
    if (dto.email && dto.email !== link.email && link.kind === ReferralKind.FOCAL_PERSON) {
      const clash = await this.linkRepo.findOne({ where: { kind: ReferralKind.FOCAL_PERSON, email: dto.email } });
      if (clash && clash.id !== link.id) {
        throw new ConflictException(`A focal person link already exists for ${dto.email}.`);
      }
    }
    const before = { name: link.name, email: link.email, isActive: link.isActive };
    if (dto.name !== undefined) link.name = dto.name;
    if (dto.email !== undefined) link.email = dto.email;
    if (dto.isActive !== undefined) link.isActive = dto.isActive;
    const saved = await this.linkRepo.save(link);
    await this.audit(actor, 'REFERRAL_LINK_UPDATED', saved.id, {
      before,
      after: { name: saved.name, email: saved.email, isActive: saved.isActive },
    });
    return this.toDto(saved);
  }

  async sendEmail(actor: JwtPayload, id: string) {
    const link = await this.linkRepo.findOne({ where: { id } });
    if (!link) throw new NotFoundException('Referral link not found');
    if (!link.isActive) throw new BadRequestException('Turn this link back on before emailing it.');
    const url = this.notificationsService.referralUrl(link.code);
    await this.notificationsService.sendReferralLink(link.email, link.name, url, link.kind === ReferralKind.ESO);
    link.lastEmailedAt = new Date();
    const saved = await this.linkRepo.save(link);
    await this.audit(actor, 'REFERRAL_LINK_EMAILED', saved.id, { email: saved.email });
    return this.toDto(saved);
  }

  private async saveWithUniqueCode(fields: Partial<ReferralLink>) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = generateReferralCode();
      const taken = await this.linkRepo.exists({ where: { code }, withDeleted: true });
      if (taken) continue;
      return this.linkRepo.save(this.linkRepo.create({ ...fields, code, isActive: true }));
    }
    throw new ConflictException('Could not create a unique link. Please try again.');
  }

  private toDto(link: ReferralLink) {
    return {
      id: link.id,
      kind: link.kind,
      name: link.name,
      email: link.email,
      code: link.code,
      url: this.notificationsService.referralUrl(link.code),
      applicationId: link.applicationId ?? null,
      isActive: link.isActive,
      createdAt: link.createdAt,
      lastEmailedAt: link.lastEmailedAt ?? null,
    };
  }

  private audit(actor: JwtPayload, action: string, entityId: string, metadata: Record<string, unknown>) {
    return this.auditLogService.record({
      actorId: actor.sub,
      actorRole: actor.role,
      action,
      entityType: 'ReferralLink',
      entityId,
      metadata,
    });
  }
}
