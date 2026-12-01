import { Module } from '@nestjs/common';

import { AdminMediaController } from './admin-media.controller';
import { LocalUploadController } from './local-upload.controller';
import { MediaStorageService } from './media-storage.service';
import { MediaService } from './media.service';
import { PublicMediaController } from './public-media.controller';

@Module({
  controllers: [AdminMediaController, LocalUploadController, PublicMediaController],
  providers: [MediaStorageService, MediaService],
  exports: [MediaService, MediaStorageService],
})
export class MediaModule {}
