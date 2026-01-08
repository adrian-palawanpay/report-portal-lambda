import { S3Client, GetObjectCommand } from "@aws-sdk/client-s3";
import { Readable } from "stream";

const s3 = new S3Client({ region: process.env.REGION });

function streamToBuffer(stream: Readable): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

export async function downloadZip(s3Key: string): Promise<Buffer> {
  const res = await s3.send(
    new GetObjectCommand({
      Bucket: process.env.BUCKET_NAME!,
      Key: s3Key,
    })
  );

  return streamToBuffer(res.Body as Readable);
}
