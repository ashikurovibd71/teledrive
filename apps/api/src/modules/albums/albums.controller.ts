import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import {
  AlbumFilesDto,
  CreateAlbumDto,
  IndexFacesDto,
  UpdateAlbumDto,
} from './albums.dto';
import { AlbumsService } from './albums.service';

@Controller('albums')
@UseGuards(SessionGuard, CsrfGuard)
export class AlbumsController {
  constructor(private readonly albumsService: AlbumsService) {}

  @Get()
  listAlbums(@CurrentUser() user: User) {
    return this.albumsService.listAlbums(user.id);
  }

  @Get('faces/unscanned')
  getUnscannedImages(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
  ) {
    return this.albumsService.getUnscannedImages(
      user.id,
      limit ? Number(limit) : 20,
    );
  }

  @Post('faces/index')
  indexFaces(@CurrentUser() user: User, @Body() dto: IndexFacesDto) {
    return this.albumsService.indexFaces(user.id, dto);
  }

  @Get(':id')
  getAlbum(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.albumsService.getAlbum(user.id, id);
  }

  @Post()
  createAlbum(@CurrentUser() user: User, @Body() dto: CreateAlbumDto) {
    return this.albumsService.createAlbum(user.id, dto);
  }

  @Patch(':id')
  updateAlbum(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlbumDto,
  ) {
    return this.albumsService.updateAlbum(user.id, id, dto);
  }

  @Delete(':id')
  async deleteAlbum(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.albumsService.deleteAlbum(user.id, id);
    return { success: true };
  }

  @Post(':id/files')
  addFiles(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AlbumFilesDto,
  ) {
    return this.albumsService.addFilesToAlbum(user.id, id, dto.fileIds);
  }

  @Delete(':id/files/:fileId')
  async removeFile(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    await this.albumsService.removeFileFromAlbum(user.id, id, fileId);
    return { success: true };
  }

  @Get(':id/download')
  async downloadZip(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.albumsService.downloadAlbumZip(
      user.id,
      id,
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${filename}"`,
    );
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Post(':id/share')
  createShareLink(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.albumsService.createShareLink(user.id, id);
  }
}

@Controller('shared-albums')
export class SharedAlbumsController {
  constructor(private readonly albumsService: AlbumsService) {}

  @Get(':token')
  getSharedAlbum(@Param('token') token: string) {
    return this.albumsService.getSharedAlbum(token);
  }

  @Get(':token/preview/:fileId')
  async getSharedPreview(
    @Param('token') token: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Res() res: Response,
  ) {
    const { buffer, mimeType } = await this.albumsService.getSharedPreview(
      token,
      fileId,
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  }
}
