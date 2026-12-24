import { createUploadSignature, type UploadSignature } from '../../lib/cloudinary.js';

/** Cloudinary folder for package images (A15 — URLs only, no local storage). */
export const UPLOAD_FOLDER = 'packages';

export type { UploadSignature };

/** Signed-upload params for direct browser uploads of package images. */
export function createPackageUploadSignature(): UploadSignature {
  return createUploadSignature(UPLOAD_FOLDER);
}
