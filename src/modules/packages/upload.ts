import { createHash } from 'node:crypto';
import { env } from '../../config/env.js';
import { ApiError } from '../../lib/apiError.js';

/** Cloudinary folder for package images (§11 — URLs only, no local storage). */
export const UPLOAD_FOLDER = 'packages';

export interface UploadSignature {
  uploadUrl: string;
  apiKey: string;
  cloudName: string;
  folder: string;
  timestamp: number;
  signature: string;
}

/**
 * Signed-upload parameters for direct browser → Cloudinary uploads of
 * package images (§11: signed/direct upload, URL stored in the DB).
 *
 * The API secret is used only to compute the signature and never leaves
 * the server; the browser uploads with these params and returns the
 * `secure_url` in the package body.
 */
export function createPackageUploadSignature(): UploadSignature {
  const { cloudinaryCloudName, cloudinaryApiKey, cloudinaryApiSecret } = env;
  if (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret) {
    throw new ApiError(
      503,
      'Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET missing)',
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  // Cloudinary legacy signing: sorted params joined with &, then the secret.
  const toSign = `folder=${UPLOAD_FOLDER}&timestamp=${timestamp}`;
  const signature = createHash('sha1').update(toSign + cloudinaryApiSecret).digest('hex');

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudinaryCloudName}/image/upload`,
    apiKey: cloudinaryApiKey,
    cloudName: cloudinaryCloudName,
    folder: UPLOAD_FOLDER,
    timestamp,
    signature,
  };
}
