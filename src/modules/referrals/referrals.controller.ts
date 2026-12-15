import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@/common/enums/role.enum';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtPayload } from '@/common/interfaces/jwt-payload.interface';
import { ReferralsService } from './referrals.service';
import { CreateEsoReferralsDto, CreateFocalPersonsDto, UpdateReferralLinkDto } from './dto/referral.dto';

@ApiTags('Referral tracking (SYSADMIN)')
@ApiBearerAuth()
@Controller('internal/referrals')
@Roles(Role.SYSADMIN)
export class ReferralsController {
  constructor(private readonly referralsService: ReferralsService) {}

  @ApiOperation({
    summary: 'List referral links with the youth applications each has brought in',
    description: 'Requires role: ROLE_SYSADMIN.',
  })
  @Get()
  list() {
    return this.referralsService.list();
  }

  @ApiOperation({
    summary: 'Create links for one or more focal persons',
    description: 'Requires role: ROLE_SYSADMIN. Each person gets a unique link to the youth application form.',
  })
  @Post('focal-persons')
  createFocalPersons(@CurrentUser() actor: JwtPayload, @Body() dto: CreateFocalPersonsDto) {
    return this.referralsService.createFocalPersons(actor, dto);
  }

  @ApiOperation({
    summary: 'ESOs matched to a Centre of Excellence, and whether each already has a link',
    description: 'Requires role: ROLE_SYSADMIN.',
  })
  @Get('eso-options')
  esoOptions() {
    return this.referralsService.esoOptions();
  }

  @ApiOperation({
    summary: 'Create links for matched ESOs',
    description: 'Requires role: ROLE_SYSADMIN. The link email goes to the ESO portal login email.',
  })
  @Post('esos')
  createEsoLinks(@CurrentUser() actor: JwtPayload, @Body() dto: CreateEsoReferralsDto) {
    return this.referralsService.createEsoLinks(actor, dto);
  }

  @ApiOperation({ summary: 'Edit the name or email of a link, or turn it off or on', description: 'Requires role: ROLE_SYSADMIN.' })
  @Patch(':id')
  update(
    @CurrentUser() actor: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReferralLinkDto,
  ) {
    return this.referralsService.update(actor, id, dto);
  }

  @ApiOperation({ summary: 'Email the link to its focal person or ESO', description: 'Requires role: ROLE_SYSADMIN.' })
  @Post(':id/email')
  sendEmail(@CurrentUser() actor: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.referralsService.sendEmail(actor, id);
  }
}
