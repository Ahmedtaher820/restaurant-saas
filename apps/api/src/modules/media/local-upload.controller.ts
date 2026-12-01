import {
  Controller,
  Headers,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { Public } from '../../common/decorators/public.decorator';
import { SkipCsrf } from '../../common/decorators/skip-csrf.decorator';
import { MediaStorageService } from './media-storage.service';

/**
 * Signed local upload endpoint (R2 stand-in for development / CI).
 */
@ApiTags('media-upload')
@Controller('media')
export class LocalUploadController {
  constructor(private readonly storage: MediaStorageService) {}

  @Public()
  @SkipCsrf()
  @Put('local-upload')
  @ApiOperation({ summary: 'Upload bytes using a short-lived signed token' })
  async upload(
    @Query('token') token: string,
    @Headers('content-type') contentType: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks);
    const saved = await this.storage.saveLocalUpload(token, body, contentType);
    res.status(200).json(saved);
  }
}
