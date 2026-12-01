import type { MenuExtractionResult } from '@restaurant-saas/shared';

export const MENU_VISION_PROVIDER = Symbol('MENU_VISION_PROVIDER');

export interface MenuVisionPageInput {
  restaurantId: string;
  mimeType: string;
  imageBytes: Buffer;
  pageIndex: number;
  rawTextHint?: string | null;
  translateMissing: boolean;
}

/**
 * Pluggable AI/OCR provider for menu page extraction.
 * Implementations must never invent missing prices, names, or descriptions.
 */
export interface MenuVisionProvider {
  readonly name: string;
  extractMenuPage(input: MenuVisionPageInput): Promise<MenuExtractionResult>;
}
