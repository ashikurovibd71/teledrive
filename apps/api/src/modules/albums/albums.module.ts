import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import {
  AlbumsController,
  SharedAlbumsController,
} from './albums.controller';
import { AlbumsService } from './albums.service';

@Module({
  imports: [UploadsModule],
  controllers: [AlbumsController, SharedAlbumsController],
  providers: [AlbumsService],
})
export class AlbumsModule {}
