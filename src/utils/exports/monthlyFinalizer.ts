import Excel from "exceljs";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { parse } from "csv-parse";

const s3 = new S3Client({});
const EXPORT_BUCKET = process.env.BUCKET_NAME!;

type FinalizerEvent = {
  requestId: string;
};

export const handler = async (event: FinalizerEvent) => {
  const { requestId } = event;
  console.log("Finalizing export for", requestId);

  // 1) Load meta.json written by orchestrator
  const metaKey = `exports/${requestId}/meta.json`;
  const metaRes = await s3.send(
    new GetObjectCommand({
      Bucket: EXPORT_BUCKET,
      Key: metaKey,
    })
  );

  const metaText = await metaRes.Body!.transformToString();
  const meta = JSON.parse(metaText) as {
    dates: string[];
    reportName: string;
  };

  const { dates, reportName } = meta;
  if (!dates.length) {
    console.log("No dates in meta.json, nothing to finalize");
    return;
  }

  const first = dates[0];
  const last = dates[dates.length - 1];
  const filename = `${reportName}-${first}_to_${last}.xlsx`;
  const filePath = `/tmp/${filename}`;

  const workbook = new Excel.stream.xlsx.WorkbookWriter({
    filename: filePath,
    useStyles: true,
    useSharedStrings: true,
  });

  // 2) For each date, load the CSV and make a sheet
  for (const date of dates) {
    const sheetName = date; // or pretty like "Nov 1"
    console.log("Building sheet from CSV for", date);

    const worksheet = workbook.addWorksheet(sheetName, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    const key = `exports/${requestId}/raw/${date}.csv`;

    const res = await s3.send(
      new GetObjectCommand({
        Bucket: EXPORT_BUCKET,
        Key: key,
      })
    );

    await new Promise<void>((resolve, reject) => {
      const parser = parse({ relax_column_count: true });

      let isHeader = true;
      parser.on("readable", () => {
        let record;
        while ((record = parser.read()) !== null) {
          if (isHeader) {
            worksheet.addRow(record).commit(); // header row
            isHeader = false;
          } else {
            worksheet.addRow(record).commit();
          }
        }
      });

      parser.on("end", () => resolve());
      parser.on("error", (err) => reject(err));

      res.Body!.pipe(parser);
    });

    worksheet.commit();
  }

  await workbook.commit();
  console.log("Finished workbook", filePath);

  const finalKey = `exports/${requestId}/final/${filename}`;
  const fileData = await (await import("fs/promises")).readFile(filePath);

  await s3.send(
    new PutObjectCommand({
      Bucket: EXPORT_BUCKET,
      Key: finalKey,
      Body: fileData,
      ContentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
  );

  console.log("Uploaded final XLSX:", finalKey);

  return {
    statusCode: 200,
    body: JSON.stringify({
      requestId,
      downloadKey: finalKey,
    }),
  };
};
