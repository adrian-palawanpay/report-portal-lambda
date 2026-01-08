import { SESClient, SendRawEmailCommand } from "@aws-sdk/client-ses";
import dotenv from "dotenv";
import { PPAY_LOGO_BASE64 as base64Image } from "../constant/logo";

dotenv.config();

const region = process.env.REGION;
const ses = new SESClient({ region });

type SendingEmailType = {
  zipBuffer?: Buffer;
  downloadUrl?: string;
  date: string;
  name: string;
  zipFileName?: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
};

export async function sendingEmailV1({
  zipBuffer,
  downloadUrl,
  date,
  name,
  zipFileName,
  to,
  cc = [],
  bcc = [],
}: SendingEmailType) {
  const currentYear = new Date().getFullYear();

  const subject = `UAT PalawanPay Report | ${name.replace(
    /\.(xlsx|csv|txt)\.zip$/i,
    ""
  )}`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN"
  "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>PalawanPay</title>
</head>

<body style="margin:0;padding:0;background-color:#C8ECCE;color:#424242;">
  <table width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:25px 0;">
        <img src="${base64Image}" alt="PalawanPay" width="243" height="69" />
      </td>
    </tr>

    <tr>
      <td align="center">
        <table width="570" cellpadding="0" cellspacing="0"
               style="background:#ffffff;border-radius:8px;">
          <tr>
            <td style="padding:40px;padding-top:20px;
                       font-family:Arial,Helvetica,sans-serif;
                       font-size:16px;line-height:1.8;">
              <p>Dear Business Partner,</p>
              <p>Greetings from PalawanPay!</p>

              <p>
                ${
                  !downloadUrl
                    ? `Please see attached EOD report (${name}).`
                    : `Please see download link EOD report (${name}).`
                }
              </p>

              ${
                downloadUrl
                  ? `
                  <p style="margin:24px 0;text-align:center;">
                    <a href="${downloadUrl}"
                       style="display:inline-block;
                              padding:14px 22px;
                              background:#0f6b3f;
                              color:#ffffff;
                              text-decoration:none;
                              border-radius:6px;
                              font-weight:bold;">
                      Download Secure Report
                    </a>
                  </p>
                `
                  : ""
              }
              <p>
              <strong>
              If this email does not include a file attachment, it means there were no report entries for the specified day or period.
              </strong>
              </p>
              <p>
                To ensure the security of the information contained in the document,
                your EOD report has been encrypted.
                Please use the password previously provided.
              </p>

              <p>
                Should you have concerns or clarifications, please feel free to send us an email at
                <a href="mailto:reports@palawanpay.com">
                  reports@palawanpay.com
                </a>.
              </p>

              <p>Note: This is a system-generated email.</p>

              <p>
                Here is a guide on how to extract our password-protected ZIP file:
                <a target="_blank"
                   href="https://palawanpay.sharepoint.com/sites/TechTeam/SitePages/EOD-Extraction-Guide.aspx">
                  How To Extract Password Protected Zip File Guide
                </a>
              </p>

              <p style="margin-top:30px;">
                Best regards,<br/>
                <strong>PalawanPay Operations Team</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <tr>
      <td align="center"
          style="padding:25px 0;font-size:13px;color:#2e6b2e;">
        © ${currentYear} PalawanPay. All rights reserved.
      </td>
    </tr>
  </table>
</body>
</html>
`;

  const boundary = `----=_Part_${Date.now()}`;

  const headers: string[] = [
    `From: PalawanPay Report <${process.env.FROM_EMAIL}>`,
    `To: ${to.join(", ")}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
  ];

  if (cc.length) headers.splice(2, 0, `Cc: ${cc.join(", ")}`);
  if (bcc.length) headers.splice(2, 0, `Bcc: ${bcc.join(", ")}`);

  const body: string[] = [
    "",
    `--${boundary}`,
    `Content-Type: text/html; charset=UTF-8`,
    `Content-Transfer-Encoding: 7bit`,
    "",
    htmlContent,
  ];

  if (zipBuffer && zipFileName) {
    body.push(
      "",
      `--${boundary}`,
      `Content-Type: application/zip; name="${zipFileName}"`,
      `Content-Disposition: attachment; filename="${zipFileName}"`,
      `Content-Transfer-Encoding: base64`,
      "",
      zipBuffer.toString("base64")
    );
  }

  body.push("", `--${boundary}--`);

  const rawEmail = [...headers, ...body].join("\r\n");

  await ses.send(
    new SendRawEmailCommand({
      RawMessage: {
        Data: Buffer.from(rawEmail),
      },
    })
  );
}
