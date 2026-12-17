import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { Role } from '@/common/enums/role.enum';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { JwtPayload } from '@/common/interfaces/jwt-payload.interface';
import { ReferralsService } from './referrals.service';
import { CreateFocalPersonsDto, UpdateReferralLinkDto } from './dto/referral.dto';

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
    summary: 'Create links for one or more focal persons or ESOs',
    description:
      'Requires role: ROLE_SYSADMIN. Each focal person or ESO gets a unique link to the youth application form.',
  })
  @Post('focal-persons')
  createFocalPersons(@CurrentUser() actor: JwtPayload, @Body() dto: CreateFocalPersonsDto) {
    return this.referralsService.createFocalPersons(actor, dto);
  }

  @ApiOperation({ summary: 'Edit the type, name or email of a link, or turn it off or on', description: 'Requires role: ROLE_SYSADMIN.' })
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
