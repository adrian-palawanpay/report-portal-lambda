import fs from "fs";
import path from "path";
import crypto from "crypto";
import archiver from "archiver";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const region = process.env.REGION || "ap-southeast-1";
const bucketName = process.env.BUCKET_NAME!;
const s3 = new S3Client({ region });

const MAX_ATTACHMENT_SIZE = 8 * 1024 * 1024;

archiver.registerFormat("zip-encrypted", require("archiver-zip-encrypted"));

export default async function zipAndUpload(
  filePath: string,
  filename: string,
  password?: string
): Promise<{
  zipFileName: string;
  s3Key: string;
  zipBuffer?: Buffer;
}> {
  // const zipFileName = `${path.basename(filename, path.extname(filename))}.zip`;
  const zipFileName = `${filename}.zip`
  const zipPath = `/tmp/${zipFileName}`;

  const zipPassword = password || process.env.ZIP_PASSWORD || "PalawanPay1";

  const output = fs.createWriteStream(zipPath);

  const archive = archiver.create("zip-encrypted", {
    zlib: { level: 6 },
    encryptionMethod: "aes256",
    password: zipPassword,
  } as any);

  archive.pipe(output);
  archive.file(filePath, { name: filename });
  await archive.finalize();

  await new Promise<void>((resolve, reject) => {
    output.on("close", resolve);
    output.on("error", reject);
  });

  const s3Key = `exports/${crypto.randomUUID()}-${zipFileName}`;

  await s3.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: s3Key,
      Body: fs.createReadStream(zipPath),
      ContentType: "application/zip",
    })
  );

  const { size } = fs.statSync(zipPath);

  if (size <= MAX_ATTACHMENT_SIZE) {
    return {
      zipFileName,
      s3Key,
      zipBuffer: fs.readFileSync(zipPath),
    };
  }

  return { zipFileName, s3Key };
}
