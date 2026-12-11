import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { AUTOMATION_TOOLS, type AutomationTool } from '@televault/shared';

export class CreateDeviceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  deviceIdentifier?: string;

  @IsOptional()
  @IsIn(AUTOMATION_TOOLS)
  automationTool?: AutomationTool;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  dailyUploadLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2048)
  maxFileSizeMb?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  watchedFolders?: string[];
}

export class UpdateDeviceDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(AUTOMATION_TOOLS)
  automationTool?: AutomationTool;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  dailyUploadLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2048)
  maxFileSizeMb?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  watchedFolders?: string[];
}
