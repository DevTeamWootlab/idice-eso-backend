import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class FocalPersonInputDto {
  @ApiProperty({ example: 'Amina Bello' })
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
  @ApiProperty({ type: [FocalPersonInputDto], description: 'One to 50 focal persons to create in one go.' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => FocalPersonInputDto)
  people!: FocalPersonInputDto[];
}

export class CreateEsoReferralsDto {
  @ApiProperty({ type: [String], description: 'Application IDs of matched ESOs (1 to 100).' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  applicationIds!: string[];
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

  @ApiPropertyOptional({ description: 'Turn the link off (false) or back on (true).' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
