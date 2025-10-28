import { Hono } from "hono";
import { handle } from "hono/aws-lambda";
import Excel from "exceljs";
import fs from "fs";

//@ts-ignore
import archiver from "archiver";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { SESClient, SendRawEmailCommand } from "@aws-sdk/client-ses";
import { getRedshiftClient } from "./database/db";
import dotenv from "dotenv";
import dayjs from "dayjs";
import path from "path";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";

dayjs.extend(utc);
dayjs.extend(timezone);
dotenv.config();

const app = new Hono();
const region = process.env.REGION || "ap-southeast-1";
const bucketName = process.env.BUCKET_NAME || "report-portal-ts-dev-daterangebucketbucket-exanmuue";
const s3 = new S3Client({ region });
const ses = new SESClient({ region });
archiver.registerFormat("zip-encrypted", require("archiver-zip-encrypted"));

app.get("/generating-sheets", async (c) => {
  try {
    const { name, date, partner_ids, group_ids, trxn_types, include_totals, field_definitions, file_type } = c.req.query();
    if (!date) return c.json({ message: "Missing date parameter", status: 400 });
    const parseDate = dayjs(date).tz("Asia/Manila").format("YYYY-MM-DD");

    const custFieldDefs = [
      "cust_field_value_1","cust_field_value_2","cust_field_value_3","cust_field_value_4","cust_field_value_5","cust_field_value_6","cust_field_value_7","cust_field_value_8","cust_field_value_9","cust_field_value_10","cust_field_value_11",
      "cust_field_label_1","cust_field_label_2","cust_field_label_3","cust_field_label_4","cust_field_label_5","cust_field_label_6","cust_field_label_7","cust_field_label_8","cust_field_label_9","cust_field_label_10","cust_field_label_11"
    ];
    const extFieldDefs = ["clientid", "providerid", "amount_accepted", "pass_on", "service_fee"];
    const enrichedTable = "target.megalink_transactions_enriched";
    const custFldTable = "target.vw_megalink_transaction_custom_fld";
    const extTable = "target.vw_megalink_transaction_ext";
    const parsedFieldDefs = field_definitions ? JSON.parse(field_definitions) : [];
    let useExtTable = parsedFieldDefs.some((f: any) => extFieldDefs.includes(f.title));

    const selectEnrichedColumns: string[] = [];
    const selectCustomColumns: string[] = [];
    const selectExtColumns: string[] = [];

    if (parsedFieldDefs.length === 0) {
      selectEnrichedColumns.push("enriched.*");
      selectCustomColumns.push("custom.*");
    } else {
      for (const field of parsedFieldDefs) {
        const fieldName = field.title;
        if (custFieldDefs.includes(fieldName)) selectCustomColumns.push(`custom.${fieldName} AS ${fieldName}`);
        else if (extFieldDefs.includes(fieldName)) selectExtColumns.push(`ext.${fieldName} AS ${fieldName}`);
        else selectEnrichedColumns.push(`enriched.${fieldName} AS ${fieldName}`);
      }
    }

    let sql = `
      SELECT ${[...selectEnrichedColumns, ...selectCustomColumns, ...selectExtColumns].join(", ")}
      FROM ${enrichedTable} AS enriched
      LEFT JOIN ${custFldTable} AS custom ON enriched.trxn_no = custom.trxn_no
    `;
    if (useExtTable) sql += `LEFT JOIN ${extTable} AS ext ON enriched.trxn_no = ext.trxn_no `;
    sql += `WHERE DATE(enriched.trxn_date) = '${parseDate}' AND (enriched.artificial_leg_flag IS NULL OR enriched.artificial_leg_flag = 'N')`;

    const partnerIds = partner_ids ? partner_ids.split(",") : [];
    const groupIds = group_ids ? group_ids.split(",") : [];
    const trxnTypes = trxn_types ? trxn_types.split(",") : [];

    if (partnerIds.length > 0 || groupIds.length > 0) {
      const conditions: string[] = [];
      if (partnerIds.length > 0) conditions.push(`enriched.partner_id IN (${partnerIds.map((x) => `'${x}'`).join(",")})`);
      if (groupIds.length > 0) conditions.push(`enriched.ho_merchant_branch_code IN (${groupIds.map((x) => `'${x}'`).join(",")})`);
      sql += ` AND (${conditions.join(" OR ")})`;
    }
    if (trxnTypes.length > 0) sql += ` AND enriched.trxn_type IN (${trxnTypes.map((x) => `'${x}'`).join(",")})`;
    sql += ` ORDER BY enriched.trxn_date`;

    const client = await getRedshiftClient();
    const rows: any[] = [];
    await client.query("BEGIN");
    await client.query(`DECLARE mycursor CURSOR FOR ${sql}`);
    while (true) {
      const batch = await client.query("FETCH 4000 FROM mycursor");
      if (batch.rows.length === 0) break;
      rows.push(...batch.rows);
    }
    await client.query("CLOSE mycursor");
    await client.query("COMMIT");
    await client.end();

    let outputPath = "";
    let outputName = "";

    if (file_type === "xlsx") {
      const workbook = new Excel.Workbook();
      workbook.creator = "System";
      workbook.created = new Date();
      const worksheet = workbook.addWorksheet(dayjs(date).format("MMMM D"), { views: [{ state: "frozen", ySplit: 1 }] });
      if (rows.length === 0) worksheet.addRow(["No transactions found for the given filters."]);
      else {
        const headings = Object.keys(rows[0]);
        worksheet.addRow(headings);
        rows.forEach((row) => worksheet.addRow(headings.map((key) => row[key])));
        if (include_totals === "true") {
          const totalAmount = rows.reduce((a, r) => a + parseFloat(r.trxn_amount || 0), 0);
          const totalCount = rows.length;
          worksheet.insertRow(1, ["Total Amount", totalAmount]);
          worksheet.insertRow(2, ["Total Count", totalCount]);
        }
        worksheet.columns.forEach((col) => {
          let maxLen = 10;
          col.eachCell({ includeEmpty: true }, (cell) => {
            maxLen = Math.max(maxLen, (cell.value?.toString()?.length || 0) + 2);
          });
          col.width = maxLen;
        });
      }
      outputName = `transactions_${parseDate}_${Date.now()}.xlsx`;
      outputPath = `/tmp/${outputName}`;
      await workbook.xlsx.writeFile(outputPath);
    }

    if (file_type === "txt") {
      outputName = `transactions_${parseDate}_${Date.now()}.txt`;
      outputPath = `/tmp/${outputName}`;
      const headings = rows.length > 0 ? Object.keys(rows[0]) : [];
      const content = [
        `Biller ID: ${name || "Unknown"} | Date: ${parseDate}`,
        `Count: ${rows.length} | Total: ${rows.reduce((a, r) => a + parseFloat(r.trxn_amount || 0), 0).toFixed(2)}`,
        "",
        headings.join("|"),
        ...rows.map((r) => headings.map((h) => r[h]).join("|"))
      ].join("\n");
      fs.writeFileSync(outputPath, content);
    }

    const zipFileName = `${path.basename(outputName, path.extname(outputName))}.zip`;
    const zipPath = `/tmp/${zipFileName}`;
    const output = fs.createWriteStream(zipPath);
    const archive = archiver.create("zip-encrypted", { zlib: { level: 9 }, encryptionMethod: "aes256", password: "PalawanPay1" });
    archive.pipe(output);
    archive.file(outputPath, { name: path.basename(outputPath) });
    await archive.finalize();
    await new Promise((resolve) => output.on("close", resolve));
    const zipBuffer = fs.readFileSync(zipPath);

    await s3.send(new PutObjectCommand({ Bucket: bucketName, Key: zipFileName, Body: zipBuffer, ContentType: "application/zip" }));

    const base64Zip = zipBuffer.toString("base64");
    const boundary = `----=_Part_${Date.now()}`;
    const subject = `Report Generated: ${dayjs(date).format("MMMM D, YYYY")}`;
    const rawEmail = [
      `From: ${process.env.FROM_EMAIL || "reports@palawanpay.com"}`,
      `To: adrian.a@palawanpay.com`,
      `Subject: ${subject}`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      `Content-Type: text/html; charset=UTF-8`,
      "",
      `<p>Hi Adrian,</p><p>Your requested report <b>${name || "Transaction Report"}</b> has been generated successfully.</p><p>The file is attached below. Password: <b>PalawanPay1</b></p><p>Regards,<br>Report Portal System</p>`,
      "",
      `--${boundary}`,
      `Content-Type: application/zip; name="${zipFileName}"`,
      `Content-Disposition: attachment; filename="${zipFileName}"`,
      `Content-Transfer-Encoding: base64`,
      "",
      base64Zip,
      "",
      `--${boundary}--`,
    ].join("\r\n");

    await ses.send(new SendRawEmailCommand({ RawMessage: { Data: Buffer.from(rawEmail) } }));

    return c.json({ message: "Report generated and emailed successfully", s3_key: zipFileName, email_sent: true, total_records: rows.length });
  } catch (error) {
    console.error("Error in /generating-sheets:", error);
    return c.json({ message: "Error", error: (error as Error).message }, 500);
  }
});

export const handler = handle(app);
