import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import { Hono } from "hono";
import { Resource } from "sst";
import { handle } from "hono/aws-lambda";
import { normalizeRequest } from "./normalizeRequest";
import { makeJobHash } from "./utils/constant/jobId";
const app = new Hono();
const sqs = new SQSClient({ region: process.env.REGION});

const queueUrl = Resource.ReportQueue.url;
app.post("/generating-sheets", async (c) => {
  const body = await c.req.json();
  const payload = normalizeRequest(body);

  if (!queueUrl) {
    console.error("REPORTQUEUE_URL is missing");
    return c.json({ error: "Queue not configured" }, 500);
  }

  const jobHash = makeJobHash(payload);

  await sqs.send(
    new SendMessageCommand({
      QueueUrl: queueUrl,
      MessageBody: JSON.stringify({ ...payload, jobHash }),
    })
  );

  console.log("SQS SEND RESULT");
  return c.json({
    status: "queued",
    message: "Report job queued successfully",
  });
});

export const handler = handle(app);
