import { SQSHandler, SQSRecord } from "aws-lambda";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getRedshiftClient } from "../../utils/database/db";
import { buildTransactionSql } from "../../utils/exports/buildTransactionSql";

const s3 = new S3Client({});
const EXPORT_BUCKET = process.env.BUCKET_NAME!;

type WorkerMessage = {
  requestId: string;
  date: string; // "YYYY-MM-DD"
  report: any;
  partnerIds: string[];
  groupIds: string[];
  trxnTypes: string[];
  includeTotals: boolean;
  includeSoa: boolean;
  fieldDefinitions?: any[];
};

export const handler: SQSHandler = async (event) => {
  for (const record of event.Records) {
    await processRecord(record);
  }
};

async function processRecord(record: SQSRecord) {
  const payload = JSON.parse(record.body) as WorkerMessage;
  const {
    requestId,
    date,
    report,
    partnerIds,
    groupIds,
    trxnTypes,
    fieldDefinitions,
  } = payload;

  console.log("Daily worker processing", { requestId, date });

  const client = await getRedshiftClient();

  try {
    const context = {
      report,
      partnerIds,
      groupIds,
      trxnTypes,
      fieldDefinitions,
      dateFrom: date,
      dateTo: date,
      date, 
    };

    const sql = buildTransactionSql(context, date);

    await client.query("BEGIN");
    await client.query(`DECLARE cursor CURSOR FOR ${sql}`);

    const rows: any[] = [];
    let isFirst = true;
    let header: string[] = [];

    while (true) {
      const result = await client.query("FETCH 8000 FROM cursor");
      if (!result.rows.length) break;

      for (const r of result.rows) {
        if (isFirst) {
          header = Object.keys(r);
          rows.push(header);
          isFirst = false;
        }

        const line = header.map((k) => {
          const v = r[k];
          if (v === null || v === undefined) return "";

          const s = String(v).replace(/"/g, '""');
          return `"${s}"`;
        });
        rows.push(line);
      }
    }

    await client.query("CLOSE cursor");
    await client.query("COMMIT");

    if (rows.length <= 1) {
      console.log("No rows for date", date);
      return;
    }

    const csvContent = rows.map((cols) => cols.join(",")).join("\n");
    const key = `exports/${requestId}/raw/${date}.csv`;

    await s3.send(
      new PutObjectCommand({
        Bucket: EXPORT_BUCKET,
        Key: key,
        Body: csvContent,
        ContentType: "text/csv",
      })
    );

    console.log("Uploaded CSV for date", date, "to", key);
  } catch (err) {
    console.error("Error in worker for", date, err);
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw err;
  } finally {
    await client.end();
  }
}
