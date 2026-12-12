import type { AppInstance } from '../../app.js';
import { detectImageMime } from '../../lib/cloudinary.js';
import { AppError } from '../../lib/errors.js';
import { requireAdmin } from '../auth/session.js';

const MAX_LOGO_BYTES = 1024 * 1024;

export function registerUploadRoutes(app: AppInstance): void {
  app.post('/api/uploads/logo', async (req, reply) => {
    requireAdmin(req);

    const part = await req.file();
    if (!part) {
      throw new AppError(400, 'FILE_REQUIRED', 'Multipart logo file is required');
    }

    const buffer = await part.toBuffer();
    if (part.file.truncated || buffer.length > MAX_LOGO_BYTES) {
      throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Logo file exceeds 1 MB limit');
    }

    const mimeType = detectImageMime(buffer);
    if (!mimeType) {
      throw new AppError(
        400,
        'INVALID_IMAGE_TYPE',
        'Logo must be a valid PNG, JPEG, or WebP image'
      );
    }

    const logoUrl = await app.uploadLogo({ buffer, mimeType });
    return reply.code(201).send({ logoUrl });
  });
}
