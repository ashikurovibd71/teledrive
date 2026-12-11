import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import type { AlbumDetailDto, AlbumDto, BackupFileDto } from '@televault/shared';
import JSZip from 'jszip';
import * as crypto from 'node:crypto';
import { ActivityService } from '../../common/activity/activity.module';
import { PrismaService } from '../../common/prisma/prisma.module';
import { UploadsService } from '../uploads/uploads.service';
import type {
  CreateAlbumDto,
  IndexFacesDto,
  UpdateAlbumDto,
} from './albums.dto';

const FACE_MATCH_THRESHOLD = 0.55;

export function euclideanDistance(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

@Injectable()
export class AlbumsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uploadsService: UploadsService,
    private readonly activityService: ActivityService,
  ) {}

  async listAlbums(userId: string): Promise<AlbumDto[]> {
    const albums = await this.prisma.album.findMany({
      where: { userId },
      orderBy: [{ isAutoFace: 'desc' }, { updatedAt: 'desc' }],
      include: {
        _count: { select: { albumFiles: true } },
        albumFiles: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: { backupFileId: true },
        },
      },
    });

    return albums.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      isAutoFace: a.isAutoFace,
      coverFileId: a.coverFileId ?? a.albumFiles[0]?.backupFileId ?? null,
      fileCount: a._count.albumFiles,
      createdAt: a.createdAt.toISOString(),
      updatedAt: a.updatedAt.toISOString(),
    }));
  }

  async getAlbum(userId: string, albumId: string): Promise<AlbumDetailDto> {
    const album = await this.prisma.album.findFirst({
      where: { id: albumId, userId },
      include: {
        albumFiles: {
          orderBy: { createdAt: 'desc' },
          include: {
            backupFile: {
              include: { device: { select: { name: true } } },
            },
          },
        },
      },
    });

    if (!album) {
      throw new NotFoundException('Album not found');
    }

    return {
      id: album.id,
      name: album.name,
      description: album.description,
      isAutoFace: album.isAutoFace,
      coverFileId:
        album.coverFileId ?? album.albumFiles[0]?.backupFileId ?? null,
      fileCount: album.albumFiles.length,
      createdAt: album.createdAt.toISOString(),
      updatedAt: album.updatedAt.toISOString(),
      files: album.albumFiles.map((af) =>
        this.uploadsService.toFileDto(af.backupFile, false),
      ),
    };
  }

  async createAlbum(userId: string, dto: CreateAlbumDto): Promise<AlbumDto> {
    const uniqueFileIds = Array.from(new Set(dto.fileIds ?? []));
    const validFiles =
      uniqueFileIds.length > 0
        ? await this.prisma.backupFile.findMany({
            where: { userId, id: { in: uniqueFileIds } },
            select: { id: true },
          })
        : [];

    const album = await this.prisma.album.create({
      data: {
        userId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        isAutoFace: false,
        coverFileId: validFiles[0]?.id ?? null,
        albumFiles: {
          create: validFiles.map((f) => ({ backupFileId: f.id })),
        },
      },
      include: { _count: { select: { albumFiles: true } } },
    });

    await this.activityService.log({
      userId,
      action: 'ALBUM_CREATED',
      message: `Created album "${album.name}" with ${validFiles.length} item(s)`,
    });

    return {
      id: album.id,
      name: album.name,
      description: album.description,
      isAutoFace: album.isAutoFace,
      coverFileId: album.coverFileId,
      fileCount: album._count.albumFiles,
      createdAt: album.createdAt.toISOString(),
      updatedAt: album.updatedAt.toISOString(),
    };
  }

  async updateAlbum(
    userId: string,
    albumId: string,
    dto: UpdateAlbumDto,
  ): Promise<AlbumDto> {
    const existing = await this.prisma.album.findFirst({
      where: { id: albumId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Album not found');
    }

    const updated = await this.prisma.album.update({
      where: { id: albumId },
      data: {
        name: dto.name.trim(),
        ...(dto.description !== undefined
          ? { description: dto.description.trim() || null }
          : {}),
      },
      include: { _count: { select: { albumFiles: true } } },
    });

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      isAutoFace: updated.isAutoFace,
      coverFileId: updated.coverFileId,
      fileCount: updated._count.albumFiles,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteAlbum(userId: string, albumId: string): Promise<void> {
    const existing = await this.prisma.album.findFirst({
      where: { id: albumId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Album not found');
    }
    await this.prisma.album.delete({ where: { id: albumId } });
  }

  async addFilesToAlbum(
    userId: string,
    albumId: string,
    fileIds: string[],
  ): Promise<{ added: number }> {
    const album = await this.prisma.album.findFirst({
      where: { id: albumId, userId },
    });
    if (!album) {
      throw new NotFoundException('Album not found');
    }

    const validFiles = await this.prisma.backupFile.findMany({
      where: { userId, id: { in: Array.from(new Set(fileIds)) } },
      select: { id: true },
    });

    if (validFiles.length === 0) {
      return { added: 0 };
    }

    const res = await this.prisma.albumFile.createMany({
      data: validFiles.map((f) => ({
        albumId,
        backupFileId: f.id,
      })),
      skipDuplicates: true,
    });

    if (!album.coverFileId && validFiles[0]) {
      await this.prisma.album.update({
        where: { id: albumId },
        data: { coverFileId: validFiles[0].id },
      });
    }

    return { added: res.count };
  }

  async removeFileFromAlbum(
    userId: string,
    albumId: string,
    fileId: string,
  ): Promise<void> {
    const album = await this.prisma.album.findFirst({
      where: { id: albumId, userId },
    });
    if (!album) {
      throw new NotFoundException('Album not found');
    }
    await this.prisma.albumFile.deleteMany({
      where: { albumId, backupFileId: fileId },
    });
  }

  async getUnscannedImages(
    userId: string,
    limit = 20,
  ): Promise<{ items: BackupFileDto[]; remaining: number }> {
    const where = {
      userId,
      status: 'COMPLETED' as const,
      faceScanned: false,
      mimeType: { startsWith: 'image/' },
    };

    const [remaining, files] = await Promise.all([
      this.prisma.backupFile.count({ where }),
      this.prisma.backupFile.findMany({
        where,
        take: Math.min(50, Math.max(1, limit)),
        orderBy: { createdAt: 'desc' },
        include: { device: { select: { name: true } } },
      }),
    ]);

    return {
      items: files.map((f) => this.uploadsService.toFileDto(f, false)),
      remaining,
    };
  }

  async indexFaces(
    userId: string,
    dto: IndexFacesDto,
  ): Promise<{ matchedAlbums: string[]; createdAlbums: number }> {
    const file = await this.prisma.backupFile.findFirst({
      where: { id: dto.fileId, userId },
    });
    if (!file) {
      throw new NotFoundException('Backup file not found');
    }

    const faceAlbums = await this.prisma.album.findMany({
      where: { userId, isAutoFace: true },
      orderBy: { createdAt: 'asc' },
    });

    const matchedAlbumIds = new Set<string>();
    let createdAlbums = 0;
    let personCounter = faceAlbums.length;

    for (const face of dto.faces) {
      if (face.descriptor.length === 0) continue;

      let bestAlbum: (typeof faceAlbums)[number] | null = null;
      let bestDist = FACE_MATCH_THRESHOLD;

      for (const album of faceAlbums) {
        if (album.faceCentroid.length === 0) continue;
        const dist = euclideanDistance(face.descriptor, album.faceCentroid);
        if (dist < bestDist) {
          bestDist = dist;
          bestAlbum = album;
        }
      }

      if (!bestAlbum) {
        personCounter += 1;
        bestAlbum = await this.prisma.album.create({
          data: {
            userId,
            name: `Person ${personCounter}`,
            isAutoFace: true,
            coverFileId: file.id,
            faceCentroid: face.descriptor,
          },
        });
        faceAlbums.push(bestAlbum);
        createdAlbums += 1;
      }

      matchedAlbumIds.add(bestAlbum.id);

      await this.prisma.detectedFace.create({
        data: {
          userId,
          backupFileId: file.id,
          albumId: bestAlbum.id,
          descriptor: face.descriptor,
          boxX: face.box.x,
          boxY: face.box.y,
          boxW: face.box.width,
          boxH: face.box.height,
          confidence: face.confidence,
        },
      });

      await this.prisma.albumFile.createMany({
        data: [{ albumId: bestAlbum.id, backupFileId: file.id }],
        skipDuplicates: true,
      });
    }

    await this.prisma.backupFile.update({
      where: { id: file.id },
      data: { faceScanned: true },
    });

    return {
      matchedAlbums: Array.from(matchedAlbumIds),
      createdAlbums,
    };
  }

  async downloadAlbumZip(
    userId: string,
    albumId: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const album = await this.getAlbum(userId, albumId);
    const zip = new JSZip();

    for (const file of album.files) {
      try {
        const { buffer } = await this.uploadsService.getPreviewStreamData(
          userId,
          file.id,
        );
        zip.file(file.sanitizedFilename || file.originalFilename, buffer);
      } catch {
        // Skip files whose preview/stream is unavailable
      }
    }

    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    const safeName =
      album.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'televault-album';
    return {
      buffer: zipBuffer,
      filename: `${safeName}.zip`,
    };
  }

  async createShareLink(
    userId: string,
    albumId: string,
  ): Promise<{ token: string; expiresAt: string }> {
    const album = await this.prisma.album.findFirst({
      where: { id: albumId, userId },
    });
    if (!album) {
      throw new NotFoundException('Album not found');
    }

    const token = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await this.prisma.albumShareLink.create({
      data: {
        albumId,
        token,
        expiresAt,
      },
    });

    return {
      token,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async getSharedAlbum(token: string) {
    const link = await this.prisma.albumShareLink.findUnique({
      where: { token },
      include: {
        album: {
          include: {
            albumFiles: {
              orderBy: { createdAt: 'desc' },
              include: { backupFile: true },
            },
          },
        },
      },
    });

    if (!link) {
      throw new NotFoundException('Shared diary link not found');
    }
    if (link.expiresAt.getTime() <= Date.now()) {
      throw new GoneException('This shared diary link has expired');
    }

    return {
      name: link.album.name,
      expiresAt: link.expiresAt.toISOString(),
      files: link.album.albumFiles.map((af) => ({
        id: af.backupFile.id,
        originalFilename: af.backupFile.originalFilename,
        mimeType: af.backupFile.mimeType,
        createdAt: af.backupFile.createdAt.toISOString(),
      })),
    };
  }

  async getSharedPreview(
    token: string,
    fileId: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    const link = await this.prisma.albumShareLink.findUnique({
      where: { token },
      include: {
        album: {
          include: {
            albumFiles: {
              where: { backupFileId: fileId },
              select: { backupFileId: true },
            },
          },
        },
      },
    });

    if (!link) {
      throw new NotFoundException('Shared diary link not found');
    }
    if (link.expiresAt.getTime() <= Date.now()) {
      throw new GoneException('This shared diary link has expired');
    }
    if (link.album.albumFiles.length === 0) {
      throw new NotFoundException('Photo not found in shared album');
    }

    return this.uploadsService.getPreviewStreamData(link.album.userId, fileId);
  }
}
