import { Injectable, NotFoundException } from '@nestjs/common';
import type { AutomationDevice } from '@prisma/client';
import type {
  AutomationDeviceDto,
  CreatedDeviceResponse,
} from '@televault/shared';
import { ActivityService } from '../../common/activity/activity.module';
import { CryptoService } from '../../common/crypto/crypto.service';
import { PrismaService } from '../../common/prisma/prisma.module';
import type { CreateDeviceDto, UpdateDeviceDto } from './devices.dto';

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: CryptoService,
    private readonly activityService: ActivityService,
  ) {}

  private async toDto(device: AutomationDevice): Promise<AutomationDeviceDto> {
    const startOfDay = new Date();
    startOfDay.setUTCHours(0, 0, 0, 0);

    const [uploadsToday, totalUploads] = await Promise.all([
      this.prisma.backupFile.count({
        where: {
          deviceId: device.id,
          createdAt: { gte: startOfDay },
          status: { notIn: ['CANCELLED', 'DUPLICATE'] },
        },
      }),
      this.prisma.backupFile.count({
        where: {
          deviceId: device.id,
          status: 'COMPLETED',
        },
      }),
    ]);

    return {
      id: device.id,
      name: device.name,
      deviceIdentifier: device.deviceIdentifier,
      platform: 'ANDROID',
      automationTool: device.automationTool,
      apiKeyPrefix: device.apiKeyPrefix,
      isActive: device.isActive,
      dailyUploadLimit: device.dailyUploadLimit,
      maxFileSizeMb: device.maxFileSizeMb,
      watchedFolders: device.watchedFolders,
      uploadsToday,
      totalUploads,
      lastSeenAt: device.lastSeenAt?.toISOString() ?? null,
      lastSyncAt: device.lastSyncAt?.toISOString() ?? null,
      revokedAt: device.revokedAt?.toISOString() ?? null,
      createdAt: device.createdAt.toISOString(),
    };
  }

  async listDevices(userId: string): Promise<AutomationDeviceDto[]> {
    const devices = await this.prisma.automationDevice.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(devices.map((d) => this.toDto(d)));
  }

  async createDevice(
    userId: string,
    dto: CreateDeviceDto,
  ): Promise<CreatedDeviceResponse> {
    const { rawKey, prefix, hash } = this.cryptoService.generateDeviceApiKey();

    const device = await this.prisma.automationDevice.create({
      data: {
        userId,
        name: dto.name.trim(),
        deviceIdentifier: dto.deviceIdentifier?.trim() || null,
        automationTool: dto.automationTool ?? 'MACRODROID',
        apiKeyHash: hash,
        apiKeyPrefix: prefix,
        dailyUploadLimit: dto.dailyUploadLimit ?? 0,
        maxFileSizeMb: dto.maxFileSizeMb ?? 0,
        watchedFolders: dto.watchedFolders ?? [
          '/DCIM/Camera',
          '/Pictures/Screenshots',
        ],
      },
    });

    await this.activityService.log({
      userId,
      deviceId: device.id,
      action: 'DEVICE_REGISTERED',
      message: `Registered Android automation device "${device.name}" (${device.automationTool})`,
    });

    return {
      device: await this.toDto(device),
      apiKey: rawKey,
    };
  }

  async updateDevice(
    userId: string,
    deviceId: string,
    dto: UpdateDeviceDto,
  ): Promise<AutomationDeviceDto> {
    const existing = await this.prisma.automationDevice.findFirst({
      where: { id: deviceId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Automation device not found');
    }

    const updated = await this.prisma.automationDevice.update({
      where: { id: deviceId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.automationTool !== undefined
          ? { automationTool: dto.automationTool }
          : {}),
        ...(dto.isActive !== undefined
          ? {
              isActive: dto.isActive,
              revokedAt: dto.isActive ? null : existing.revokedAt,
            }
          : {}),
        ...(dto.dailyUploadLimit !== undefined
          ? { dailyUploadLimit: dto.dailyUploadLimit }
          : {}),
        ...(dto.maxFileSizeMb !== undefined
          ? { maxFileSizeMb: dto.maxFileSizeMb }
          : {}),
        ...(dto.watchedFolders !== undefined
          ? { watchedFolders: dto.watchedFolders }
          : {}),
      },
    });

    await this.activityService.log({
      userId,
      deviceId: updated.id,
      action: 'DEVICE_UPDATED',
      message: `Updated settings for device "${updated.name}"`,
    });

    return this.toDto(updated);
  }

  async rotateKey(
    userId: string,
    deviceId: string,
  ): Promise<CreatedDeviceResponse> {
    const existing = await this.prisma.automationDevice.findFirst({
      where: { id: deviceId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Automation device not found');
    }

    const { rawKey, prefix, hash } = this.cryptoService.generateDeviceApiKey();

    const updated = await this.prisma.automationDevice.update({
      where: { id: deviceId },
      data: {
        apiKeyHash: hash,
        apiKeyPrefix: prefix,
        isActive: true,
        revokedAt: null,
      },
    });

    await this.activityService.log({
      userId,
      deviceId: updated.id,
      action: 'DEVICE_KEY_ROTATED',
      message: `Rotated API key for device "${updated.name}"`,
    });

    return {
      device: await this.toDto(updated),
      apiKey: rawKey,
    };
  }

  async revokeDevice(
    userId: string,
    deviceId: string,
  ): Promise<AutomationDeviceDto> {
    const existing = await this.prisma.automationDevice.findFirst({
      where: { id: deviceId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Automation device not found');
    }

    const updated = await this.prisma.automationDevice.update({
      where: { id: deviceId },
      data: {
        isActive: false,
        revokedAt: new Date(),
      },
    });

    await this.activityService.log({
      userId,
      deviceId: updated.id,
      action: 'DEVICE_REVOKED',
      level: 'WARN',
      message: `Revoked API access for device "${updated.name}"`,
    });

    return this.toDto(updated);
  }

  async deleteDevice(userId: string, deviceId: string): Promise<void> {
    const existing = await this.prisma.automationDevice.findFirst({
      where: { id: deviceId, userId },
    });
    if (!existing) {
      throw new NotFoundException('Automation device not found');
    }

    await this.prisma.automationDevice.delete({ where: { id: deviceId } });

    await this.activityService.log({
      userId,
      action: 'DEVICE_DELETED',
      message: `Deleted automation device "${existing.name}"`,
    });
  }
}
