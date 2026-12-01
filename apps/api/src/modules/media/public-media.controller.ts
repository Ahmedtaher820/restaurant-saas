import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { Public } from '../../common/decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';
import { MediaStorageService } from './media-storage.service';

/**
 * Public read path for confirmed local media objects.
 */
@ApiTags('public-media')
@Controller('public/media')
export class PublicMediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
  ) {}

  @Public()
  @Get('restaurants/:restaurantId/:purpose/:fileName')
  @ApiOperation({ summary: 'Serve a confirmed local media object' })
  async serve(
    @Param('restaurantId') restaurantId: string,
    @Param('purpose') purpose: string,
    @Param('fileName') fileName: string,
    @Res() res: Response,
  ): Promise<void> {
    const objectKey = `restaurants/${restaurantId}/${purpose}/${fileName}`;
    const asset = await this.prisma.mediaAsset.findUnique({
      where: { objectKey },
      select: { mimeType: true, objectKey: true },
    });
    if (!asset) {
      throw new NotFoundException({
        code: 'MEDIA_NOT_FOUND',
        message: 'Media asset not found',
      });
    }

    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const stream = this.storage.openLocalReadStream(asset.objectKey);
    stream.pipe(res);
  }
}
