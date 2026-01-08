import { SQSHandler } from "aws-lambda";
import { sendingEmailV1 } from "../utils/email/sending-emailv1";
import { downloadZip } from "../utils/exports/downloadZip";

type EmailPayload = {
  s3Key?: string;
  zipFileName: string;
  downloadUrl?: string;
  date: string;
  name: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
};

const MAX_SES_ATTACHMENT_SIZE = 8 * 1024 * 1024;

export const handler: SQSHandler = async (event) => {
  for (const record of event.Records) {
    const snsEnvelope = JSON.parse(record.body);
    const payload: EmailPayload = JSON.parse(snsEnvelope.Message);

    console.log("body ", payload);

    let downloadUrl = payload.downloadUrl;
    let zipBuffer: Buffer | undefined;

    if (payload.s3Key) {
      const buffer = await downloadZip(payload.s3Key);

      if (buffer.length > MAX_SES_ATTACHMENT_SIZE) {
        console.log(
          `ZIP too large for SES attachment: ${buffer.length} bytes. Sending download link instead.`
        );
      
      } else {
        zipBuffer = buffer;
      }
    } else {
      console.log(
        "No s3Key in payload – sending email WITHOUT attachment (likely no transactions)."
      );
    }

    const safeName = payload.name || payload.zipFileName || "Report";

    console.log("name " + (payload.zipFileName || safeName));

    await sendingEmailV1({
      zipBuffer,
      zipFileName: payload.zipFileName,
      downloadUrl,
      date: payload.date,
      name: payload.zipFileName,
      to: payload.to,
      cc: payload.cc || [],
      bcc: payload.bcc || [],
    });
  }
};
