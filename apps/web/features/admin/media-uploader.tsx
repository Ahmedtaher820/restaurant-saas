'use client';

import { MediaPurpose } from '@restaurant-saas/shared';
import { useTranslations } from 'next-intl';
import { useState, type ChangeEvent } from 'react';

import {
  attachRestaurantCover,
  attachRestaurantLogo,
  confirmMedia,
  presignMedia,
  uploadMediaBytes,
} from '@/lib/restaurant-api';
import { EmptyState } from '@/components/ui/empty-state';

interface MediaUploaderProps {
  purpose: typeof MediaPurpose.LOGO | typeof MediaPurpose.COVER;
  currentUrl: string | null;
  disabled?: boolean;
  onUploaded: () => void;
}

/**
 * Presign → upload → confirm → attach flow for restaurant logo/cover images.
 */
export function MediaUploader({
  purpose,
  currentUrl,
  disabled,
  onUploaded,
}: MediaUploaderProps) {
  const t = useTranslations('MediaUploader');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    setPending(true);
    setError(null);
    try {
      const presign = await presignMedia({
        purpose,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
        byteSize: file.size,
        fileName: file.name,
      });
      await uploadMediaBytes(presign, file);
      const asset = await confirmMedia({
        objectKey: presign.objectKey,
        purpose,
        mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif',
        byteSize: file.size,
      });
      if (purpose === MediaPurpose.LOGO) {
        await attachRestaurantLogo({ mediaAssetId: asset.id });
      } else {
        await attachRestaurantCover({ mediaAssetId: asset.id });
      }
      onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('unknownError'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="media-uploader stack">
      {currentUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={toBrowserMediaUrl(currentUrl)} alt="" className="media-preview" />
      ) : (
        <EmptyState title={t('emptyTitle')} description={t('emptyBody')} />
      )}

      <label className={`file-picker ${disabled || pending ? 'is-disabled' : ''}`}>
        <span>{pending ? t('uploading') : t('chooseFile')}</span>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={disabled || pending}
          onChange={(event) => void onFileChange(event)}
        />
      </label>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

function toBrowserMediaUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.pathname.includes('/public/media/')) {
      return `/backend${parsed.pathname.replace(/^\/api\/v1/, '')}${parsed.search}`;
    }
  } catch {
    // fall through
  }
  return url;
}
