import { Injectable } from '@nestjs/common';
import {
  menuExtractionResultSchema,
  type MenuExtractionResult,
} from '@restaurant-saas/shared';

import { loadEnv } from '../../../config/env';
import type { MenuVisionPageInput, MenuVisionProvider } from './menu-vision.provider';

/**
 * OpenAI GPT-4o vision provider.
 * Pricing (as of late 2025, subject to OpenAI changes): charged per input/output
 * tokens; image tiles billed as input tokens. Keep MENU_IMPORT_* quotas enabled.
 */
@Injectable()
export class OpenAiMenuVisionProvider implements MenuVisionProvider {
  readonly name = 'openai';
  private readonly env = loadEnv();

  async extractMenuPage(input: MenuVisionPageInput): Promise<MenuExtractionResult> {
    const apiKey = this.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY is not configured');
    }

    const base64 = input.imageBytes.toString('base64');
    const dataUrl = `data:${input.mimeType};base64,${base64}`;

    const system = [
      'You extract restaurant menu items from a page image.',
      'Return JSON only matching the schema.',
      'NEVER invent missing prices, names, or descriptions — use null when unclear.',
      'Support Arabic and English. If translateMissing is true, fill the other locale only when confident; otherwise null.',
      'For imageRegion.kind use product_photo only for clear single-item photos; decorative/collage/ambiguous otherwise.',
      'Bounding boxes are normalized 0..1 relative to the page image.',
    ].join(' ');

    const userText = JSON.stringify({
      pageIndex: input.pageIndex,
      translateMissing: input.translateMissing,
      rawTextHint: input.rawTextHint ?? null,
      schemaHint: {
        products: [
          {
            categoryName: { ar: null, en: null, confidence: 0 },
            name: { ar: null, en: null, confidence: 0 },
            description: { ar: null, en: null, confidence: 0 },
            priceMinor: null,
            currency: null,
            priceConfidence: null,
            sizeLabel: null,
            variants: null,
            addOns: null,
            extras: null,
            isCombo: false,
            imageRegion: null,
          },
        ],
        notes: [],
      },
    });

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: this.env.OPENAI_MENU_MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          {
            role: 'user',
            content: [
              { type: 'text', text: userText },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`OpenAI menu extraction failed (${response.status}): ${body.slice(0, 500)}`);
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('OpenAI returned an empty extraction payload');
    }

    const parsed = JSON.parse(content) as unknown;
    const result = menuExtractionResultSchema.parse({
      ...(parsed as object),
      provider: this.name,
      model: this.env.OPENAI_MENU_MODEL,
    });

    // Hard rule: drop invented-looking empty names.
    return {
      ...result,
      products: result.products.filter(
        (product) => Boolean(product.name.ar?.trim() || product.name.en?.trim()),
      ),
    };
  }
}
