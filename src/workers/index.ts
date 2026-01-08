import { SQSHandler } from "aws-lambda";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { runTransactionExport } from "../transactionExport";
import zipAndUpload from "../utils/exports/zipAndUpload";
import { Resource } from "sst";
import { getDownloadUrl } from "../utils/exports/getDownloadUrl";

const sns = new SNSClient({ region: process.env.REGION });
export const handler: SQSHandler = async (event) => {
  const record = event.Records[0];
  const context = JSON.parse(record.body);

  const jobKey =
    context.jobHash ??
    `${context.report?.name}-${context.dateFrom}-${context.dateTo}`;

  try {
    console.log("Processing job:", jobKey);

    const { filePath, filename, hasTransactions } = await runTransactionExport(
      context
    );
    const reportDisplayName = `${context.report?.name} - ${context.dateFrom}.${context.fileType}.zip`;
    let zipBuffer: Buffer | undefined;
    
    let zipFileName = reportDisplayName;
    let s3Key: string | undefined;
    let downloadUrl;
    if (hasTransactions && filePath && filename) {
      const zipped = await zipAndUpload(
        filePath,
        filename,
        context.report?.file_password
      );
      zipBuffer = zipped.zipBuffer;
      zipFileName = zipped.zipFileName;
      s3Key = zipped.s3Key;

      if (!zipBuffer) {
        downloadUrl = await getDownloadUrl(s3Key);
      }
    }

    console.log("Export done, publishing email job...");

    await sns.send(
      new PublishCommand({
        TopicArn: Resource.EmailTopic.arn,
        Message: JSON.stringify({
          s3Key,
          zipFileName,
          downloadUrl,
          date: context.dateFrom,
          name: zipFileName || reportDisplayName,
          to: context.mailingLists,
          cc: context.ccLists || [],
          bcc: context.bccLists || [],
        }),
      })
    );

    // console.log("finnish zip and upload");
    // console.log("Sending email...");
    // await sendingEmailV1({
    //   zipBuffer,
    //   zipFileName,
    //   downloadUrl,
    //   date: context.dateFrom,
    //   name: zipFileName,
    //   to: context.mailingLists,
    //   cc: context.ccLists || [],
    //   bcc: context.bccLists || [],
    // });
    console.log("already sent email...");

    console.log("Job completed:", jobKey);
  } catch (error: any) {
    console.error("Job failed", {
      jobKey,
      message: error?.message,
      stack: error?.stack,
    });
    throw error;
  }
};
