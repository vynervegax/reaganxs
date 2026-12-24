// backend/src/services/modelSyncService.ts
import fs from 'fs';
import path from 'path';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { MODEL_FILES, MODELS_DIR } from '../config/constants';

const s3Client = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

const BUCKET_NAME = process.env.R2_BUCKET_NAME!;

export async function ensureModelsDownloaded(): Promise<void> {
  if (!fs.existsSync(MODELS_DIR)) {
    fs.mkdirSync(MODELS_DIR, { recursive: true });
  }

  console.log('[model-sync] Checking for required ONNX models...');
  
  for (const [key, filename] of Object.entries(MODEL_FILES)) {
    const localPath = path.join(MODELS_DIR, filename);
    
    // Skip if already downloaded
    if (fs.existsSync(localPath)) {
      console.log(`[model-sync] ✅ Found: ${filename}`);
      continue;
    }

    console.log(`[model-sync] ⬇️ Downloading from R2: ${filename}...`);
    try {
      const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: `models/${filename}`,
      });
      
      const response = await s3Client.send(command);
      const fileStream = response.Body as NodeJS.ReadableStream;
      const fileBuffer = await streamToBuffer(fileStream);
      
      fs.writeFileSync(localPath, fileBuffer);
      console.log(`[model-sync] ✅ Successfully downloaded: ${filename}`);
    } catch (error) {
      console.error(`[model-sync] ❌ Failed to download ${filename}:`, error);
      throw new Error(`Critical: Could not download model ${filename} from R2.`);
    }
  }
  
  console.log('[model-sync] All models ready.');
}

// Helper to convert R2 stream to buffer
async function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    console.log(`[model-sync] Downloaded chunk: ${chunks.reduce((acc, c) => acc + c.length, 0)} bytes`);
  }
  return Buffer.concat(chunks);
}