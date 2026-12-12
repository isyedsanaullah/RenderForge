import { v2 as cloudinary } from 'cloudinary';
import type { AppEnv } from '../env.js';
import { AppError } from './errors.js';

export type AllowedLogoMime = 'image/png' | 'image/jpeg' | 'image/webp';

export function detectImageMime(buf: Buffer): AllowedLogoMime | null {
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export type LogoUploader = (input: {
  buffer: Buffer;
  mimeType: AllowedLogoMime;
}) => Promise<string>;

export async function uploadShopLogoToCloudinary(input: {
  buffer: Buffer;
  mimeType: AllowedLogoMime;
  env: Pick<
    AppEnv,
    'RF_CLOUDINARY_CLOUD_NAME' | 'RF_CLOUDINARY_API_KEY' | 'RF_CLOUDINARY_API_SECRET'
  >;
}): Promise<string> {
  const { RF_CLOUDINARY_CLOUD_NAME, RF_CLOUDINARY_API_KEY, RF_CLOUDINARY_API_SECRET } = input.env;

  if (!RF_CLOUDINARY_CLOUD_NAME || !RF_CLOUDINARY_API_KEY || !RF_CLOUDINARY_API_SECRET) {
    throw new AppError(
      503,
      'CLOUDINARY_NOT_CONFIGURED',
      'RenderForge Cloudinary credentials are not configured'
    );
  }

  cloudinary.config({
    cloud_name: RF_CLOUDINARY_CLOUD_NAME,
    api_key: RF_CLOUDINARY_API_KEY,
    api_secret: RF_CLOUDINARY_API_SECRET,
    secure: true,
  });

  return new Promise<string>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'renderforge/shop-logos',
        resource_type: 'image',
      },
      (err, result) => {
        if (err || !result?.secure_url) {
          reject(
            new AppError(
              502,
              'CLOUDINARY_UPLOAD_FAILED',
              err?.message ?? 'Failed to upload shop logo'
            )
          );
          return;
        }
        resolve(result.secure_url);
      }
    );
    stream.end(input.buffer);
  });
}
