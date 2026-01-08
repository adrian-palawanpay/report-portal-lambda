import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export async function getDownloadUrl(s3Key: string) {
  return getSignedUrl(
    new S3Client({ region: process.env.REGION! }),
    new GetObjectCommand({
      Bucket: process.env.BUCKET_NAME!,
      Key: s3Key,
    }),
    { expiresIn: 60 * 60 * 24 }
  );
}
