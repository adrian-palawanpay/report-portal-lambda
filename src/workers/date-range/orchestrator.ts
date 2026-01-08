import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";

const lambda = new LambdaClient({});

export async function triggerRangeOrchestrator(payload: any) {
  await lambda.send(
    new InvokeCommand({
      FunctionName: process.env.ORCHESTRATOR_FUNCTION_NAME!,
      InvocationType: "Event", // async fire-and-forget
      Payload: Buffer.from(JSON.stringify(payload)),
    })
  );
}
