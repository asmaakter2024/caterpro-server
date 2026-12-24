import { createHash } from 'node:crypto';
import { env } from '../config/env.js';
import { ApiError } from './apiError.js';

/**
 * Signed direct-upload parameters for Cloudinary images (A15: signed/direct
 * upload, URL stored in the DB). The API secret is only used to compute the
 * signature and never leaves the server; the browser uploads with these
 * params and returns the `secure_url` in the request body.
 */
export interface UploadSignature {
  uploadUrl: string;
  apiKey: string;
  cloudName: string;
  folder: string;
  timestamp: number;
  signature: string;
}

/** Cloudinary legacy signing: alphabetically sorted params, then the secret. */
export function createUploadSignature(folder: string): UploadSignature {
  const { cloudinaryCloudName, cloudinaryApiKey, cloudinaryApiSecret } = env;
  if (!cloudinaryCloudName || !cloudinaryApiKey || !cloudinaryApiSecret) {
    throw new ApiError(
      503,
      'Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET missing)',
    );
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const params = { folder, timestamp };
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key as keyof typeof params]}`)
    .join('&');
  const signature = createHash('sha1').update(toSign + cloudinaryApiSecret).digest('hex');

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudinaryCloudName}/image/upload`,
    apiKey: cloudinaryApiKey,
    cloudName: cloudinaryCloudName,
    folder,
    timestamp,
    signature,
  };
}
