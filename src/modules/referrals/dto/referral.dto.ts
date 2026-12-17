import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ReferralKind } from '../entities/referral-link.entity';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class FocalPersonInputDto {
  @ApiPropertyOptional({
    enum: ReferralKind,
    default: ReferralKind.FOCAL_PERSON,
    description: 'FOCAL_PERSON for a person, ESO for an organisation.',
  })
  @IsOptional()
  @IsEnum(ReferralKind)
  kind?: ReferralKind;

  @ApiProperty({ example: 'Amina Bello', description: 'Full name of the focal person, or the ESO company name.' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  fullName!: string;

  @ApiProperty({ example: 'amina.bello@example.com' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class CreateFocalPersonsDto {
  @ApiProperty({ type: [FocalPersonInputDto], description: 'One to 50 focal persons or ESOs to create in one go.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => FocalPersonInputDto)
  people!: FocalPersonInputDto[];
}

export class UpdateReferralLinkDto {
  @ApiPropertyOptional({ example: 'Amina Bello' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ example: 'amina.bello@example.com' })
  @IsOptional()
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({ enum: ReferralKind, description: 'Change between focal person and ESO.' })
  @IsOptional()
  @IsEnum(ReferralKind)
  kind?: ReferralKind;

  @ApiPropertyOptional({ description: 'Turn the link off (false) or back on (true).' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
