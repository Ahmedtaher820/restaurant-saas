import { Module } from '@nestjs/common';

import { loadEnv } from '../../config/env';
import { MediaModule } from '../media/media.module';
import { MenuModule } from '../menu/menu.module';
import { AdminMenuImportController } from './admin-menu-import.controller';
import { MenuImportService } from './menu-import.service';
import { MenuImportWorkerService } from './menu-import.worker';
import { PdfRasterizerService } from './pdf-rasterizer.service';
import { MENU_VISION_PROVIDER } from './providers/menu-vision.provider';
import { OpenAiMenuVisionProvider } from './providers/openai-menu-vision.provider';
import { StubMenuVisionProvider } from './providers/stub-menu-vision.provider';

@Module({
  imports: [MediaModule, MenuModule],
  controllers: [AdminMenuImportController],
  providers: [
    MenuImportService,
    MenuImportWorkerService,
    PdfRasterizerService,
    StubMenuVisionProvider,
    OpenAiMenuVisionProvider,
    {
      provide: MENU_VISION_PROVIDER,
      useFactory: (
        stub: StubMenuVisionProvider,
        openai: OpenAiMenuVisionProvider,
      ) => {
        const env = loadEnv();
        return env.MENU_IMPORT_PROVIDER === 'openai' ? openai : stub;
      },
      inject: [StubMenuVisionProvider, OpenAiMenuVisionProvider],
    },
  ],
  exports: [MenuImportService, MenuImportWorkerService],
})
export class MenuImportModule {}
