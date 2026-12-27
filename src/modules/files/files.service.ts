import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';

/**
 * Cloudflare R2 file storage (S3-compatible).
 *
 * Required env vars (set in Vercel, never committed):
 *   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *   R2_BUCKET, R2_PUBLIC_URL (public bucket / custom domain base URL)
 *
 * Until those exist the endpoints answer 503 with a clear Arabic message
 * instead of crashing.
 */
@Injectable()
export class FilesService {
  private client: S3Client | null = null;

  private config() {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const bucket = process.env.R2_BUCKET;
    const publicUrl = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
    if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
      throw new ServiceUnavailableException(
        'رفع الملفات لسه مش متفعل: إعدادات Cloudflare R2 ناقصة على السيرفر.',
      );
    }
    return { accountId, accessKeyId, secretAccessKey, bucket, publicUrl };
  }

  private s3() {
    const { accountId, accessKeyId, secretAccessKey } = this.config();
    if (!this.client) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: { accessKeyId, secretAccessKey },
      });
    }
    return this.client;
  }

  async upload(file: Express.Multer.File, folder = 'uploads') {
    if (!file) {
      throw new BadRequestException('مفيش ملف مرفوع.');
    }
    const maxBytes = 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException('الملف كبير، الحد الأقصى 15 ميجا.');
    }
    const { bucket, publicUrl } = this.config();
    const safeName = file.originalname.replace(/[^\w.\-]+/g, '_');
    const key = `${folder}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}-${safeName}`;
    await this.s3().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
      }),
    );
    return {
      key,
      url: publicUrl ? `${publicUrl}/${key}` : null,
      name: file.originalname,
      size: file.size,
      contentType: file.mimetype,
    };
  }

  async remove(key: string) {
    if (!key) {
      throw new BadRequestException('مفيش اسم ملف للحذف.');
    }
    const { bucket } = this.config();
    await this.s3().send(
      new DeleteObjectCommand({ Bucket: bucket, Key: key }),
    );
    return { deleted: true, key };
  }
}
