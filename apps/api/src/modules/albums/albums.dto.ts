import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateAlbumDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  fileIds?: string[];
}

export class UpdateAlbumDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;
}

export class AlbumFilesDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  fileIds!: string[];
}

export class FaceBoxDto {
  @IsNumber()
  x!: number;

  @IsNumber()
  y!: number;

  @IsNumber()
  width!: number;

  @IsNumber()
  height!: number;
}

export class DetectedFaceItemDto {
  @IsArray()
  @IsNumber({}, { each: true })
  descriptor!: number[];

  @ValidateNested()
  @Type(() => FaceBoxDto)
  box!: FaceBoxDto;

  @IsNumber()
  confidence!: number;
}

export class IndexFacesDto {
  @IsUUID('4')
  fileId!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DetectedFaceItemDto)
  faces!: DetectedFaceItemDto[];
}
