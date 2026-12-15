import fs from "node:fs/promises";
import path from "node:path";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const localRoot = path.join(process.cwd(), "data", "uploads");

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export function r2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

let cachedClient: S3Client | null = null;

function clientFor(config: R2Config) {
  if (!cachedClient) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return cachedClient;
}

function safeLocalPath(key: string) {
  const resolved = path.resolve(localRoot, key);
  if (!resolved.startsWith(path.resolve(localRoot) + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return resolved;
}

export async function storageKind(): Promise<"r2" | "local"> {
  return r2Config() ? "r2" : "local";
}

export async function putObject(key: string, body: Uint8Array, contentType: string) {
  const config = r2Config();
  if (config) {
    await clientFor(config).send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    );
    return;
  }
  const filePath = safeLocalPath(key);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, body);
}

export async function presignPut(key: string, contentType: string, expiresIn = 600) {
  const config = r2Config();
  if (!config) return null;
  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(clientFor(config), command, { expiresIn });
}

export async function getObject(key: string): Promise<Buffer> {
  const config = r2Config();
  if (config) {
    const res = await clientFor(config).send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key })
    );
    const bytes = await res.Body!.transformToByteArray();
    return Buffer.from(bytes);
  }
  return fs.readFile(safeLocalPath(key));
}

export async function deleteObject(key: string) {
  const config = r2Config();
  if (config) {
    await clientFor(config).send(
      new DeleteObjectCommand({ Bucket: config.bucket, Key: key })
    );
    return;
  }
  await fs.unlink(safeLocalPath(key)).catch(() => undefined);
}

export async function ensureBucket() {
  const config = r2Config();
  if (!config) throw new Error("R2 is not configured (missing R2_* environment variables).");
  const client = clientFor(config);
  try {
    await client.send(new HeadBucketCommand({ Bucket: config.bucket }));
    return "exists" as const;
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
    return "created" as const;
  }
}
