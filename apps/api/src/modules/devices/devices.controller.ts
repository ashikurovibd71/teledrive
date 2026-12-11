import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { CsrfGuard } from '../../common/guards/csrf.guard';
import { SessionGuard } from '../../common/guards/session.guard';
import { CreateDeviceDto, UpdateDeviceDto } from './devices.dto';
import { DevicesService } from './devices.service';

@Controller('devices')
@UseGuards(SessionGuard, CsrfGuard)
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get()
  listDevices(@CurrentUser() user: User) {
    return this.devicesService.listDevices(user.id);
  }

  @Post()
  createDevice(@CurrentUser() user: User, @Body() dto: CreateDeviceDto) {
    return this.devicesService.createDevice(user.id, dto);
  }

  @Patch(':id')
  updateDevice(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDeviceDto,
  ) {
    return this.devicesService.updateDevice(user.id, id, dto);
  }

  @Post(':id/rotate-key')
  rotateKey(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.devicesService.rotateKey(user.id, id);
  }

  @Post(':id/revoke')
  revokeDevice(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.devicesService.revokeDevice(user.id, id);
  }

  @Delete(':id')
  async deleteDevice(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.devicesService.deleteDevice(user.id, id);
    return { success: true };
  }
}
