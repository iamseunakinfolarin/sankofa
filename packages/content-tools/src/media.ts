import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, stat } from 'node:fs/promises';
import { dirname, extname, join } from 'node:path';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

/** Where media files end up. R2 in real use; a folder in tests and local previews. */
export interface MediaStore {
  has(key: string): Promise<boolean>;
  put(key: string, filePath: string, contentType: string): Promise<void>;
}

const CONTENT_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
};

export function contentTypeFor(filePath: string): string {
  const type = CONTENT_TYPES[extname(filePath).toLowerCase()];
  if (!type) throw new Error(`${filePath}: unsupported file type`);
  return type;
}

export async function hashFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/**
 * Builds the storage key for a file. The key contains a hash of the file, so the
 * same file always gets the same key (safe to run twice) and a changed file gets
 * a new one (the CDN can cache every key forever).
 *
 * visibility: "public" is open to anyone; "paid" is locked behind an access check in Phase 6.
 */
export async function mediaKey(
  visibility: 'public' | 'paid',
  folder: string,
  name: string,
  filePath: string,
): Promise<string> {
  const hash = (await hashFile(filePath)).slice(0, 12);
  return `${visibility}/${folder}/${name}.${hash}${extname(filePath).toLowerCase()}`;
}

/** Uploads a file unless that exact key is already stored. Returns true when it uploaded. */
export async function uploadOnce(store: MediaStore, key: string, filePath: string): Promise<boolean> {
  if (await store.has(key)) return false;
  await store.put(key, filePath, contentTypeFor(filePath));
  return true;
}

export class R2Store implements MediaStore {
  private readonly client: S3Client;
  constructor(
    private readonly bucket: string,
    opts: { accountId: string; accessKeyId: string; secretAccessKey: string },
  ) {
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${opts.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: opts.accessKeyId, secretAccessKey: opts.secretAccessKey },
    });
  }

  async has(key: string): Promise<boolean> {
    try {
      await this.client.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404) return false;
      throw error;
    }
  }

  async put(key: string, filePath: string, contentType: string): Promise<void> {
    const { size } = await stat(filePath);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: createReadStream(filePath),
        ContentLength: size,
        ContentType: contentType,
        // Keys contain a content hash, so a key's bytes never change.
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }
}

/** Stores media in a local folder. Used by tests and for previewing without R2. */
export class FolderStore implements MediaStore {
  constructor(private readonly root: string) {}

  async has(key: string): Promise<boolean> {
    return stat(join(this.root, key)).then(
      () => true,
      () => false,
    );
  }

  async put(key: string, filePath: string): Promise<void> {
    const target = join(this.root, key);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(filePath, target);
  }
}
