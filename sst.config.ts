/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "report-portal-ts",
      home: "aws",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      providers: {
        aws: { region: "ap-southeast-1" },
      },
    };
  },

  async run() {
    const api = new sst.aws.ApiGatewayV2("GeneratingSheetsApi");
    const bucket = new sst.aws.Bucket("DateRangeBucket");
    const emailDLQ = new sst.aws.Queue("EmailDLQ");
    const dlq = new sst.aws.Queue("ReportDLQ");

    // const router = new sst.aws.Router("ReportsRouter", {
    //   edge: {
    //     viewerResponse: {
    //       injection: `
    //     response.headers["x-frame-options"] = { value: "DENY" };
    //     response.headers["x-content-type-options"] = { value: "nosniff" };
    //   `,
    //     },
    //   },
    // });
    const queue = new sst.aws.Queue("ReportQueue", {
      dlq: {
        queue: dlq.arn,
        retry: 3,
      },
      visibilityTimeout: "15 minutes",
    });

    const emailQueue = new sst.aws.Queue("EmailQueue", {
      dlq: {
        queue: emailDLQ.arn,
        retry: 3,
      },
      visibilityTimeout: "15 minutes",
    });

    const emailTopic = new sst.aws.SnsTopic("EmailTopic");

    emailTopic.subscribeQueue(emailQueue.arn);
    const sesPermission = sst.aws.permission({
      actions: ["ses:SendEmail", "ses:SendRawEmail"],
      resources: [
        "arn:aws:ses:ap-southeast-1:684538810129:identity/reports@palawanpay.com",
      ],
    });

    const redshiftUsername = new sst.Secret("REDSHIFT_USERNAME");
    const redshiftPassword = new sst.Secret("REDSHIFT_PASSWORD");
    const redshiftHost = new sst.Secret("REDSHIFT_HOST");
    const redshiftPort = new sst.Secret("REDSHIFT_PORT");
    const redshiftDatabase = new sst.Secret("REDSHIFT_DATABASE");
    const JWT_SECRET = new sst.Secret("JWT_SECRET");
    const region = new sst.Secret("AWS_REGION");
    const email = new sst.Secret("FROM_EMAIL");
    // router.routeBucket("/files", bucket);

    const env = {
      REGION: region.value,
      BUCKET_NAME: bucket.name,
      REDSHIFT_USERNAME: redshiftUsername.value,
      REDSHIFT_PASSWORD: redshiftPassword.value,
      REDSHIFT_HOST: redshiftHost.value,
      REDSHIFT_PORT: redshiftPort.value,
      REDSHIFT_DATABASE: redshiftDatabase.value,
      FROM_EMAIL: email.value,
      // ROUTER_DOMAIN: router.url,
    };

    const authorizer = api.addAuthorizer({
      name: "jwtAuthorizer",
      lambda: {
        payload: "2.0",
        response: "simple",
        identitySources: ["$request.header.authorization"],
        function: {
          handler: "src/authorizer/index.handler",
          environment: {
            JWT_SECRET: JWT_SECRET.value,
          },
        },
      },
    });

    api.route(
      "POST /generating-sheets",
      {
        handler: "src/index.handler",
        timeout: "30 seconds",
        memory: "512 MB",
        link: [queue],
        vpc: {
          privateSubnets: ["subnet-052873f79431c0356"],
          securityGroups: ["sg-02db02296dc0724ce"],
        },
        environment: env,
        nodejs: {
          install: ["@aws-sdk/client-sqs"],
        },
      },
      {
        auth: {
          lambda: authorizer.id,
        },
      }
    );

    queue.subscribe({
      handler: "src/workers/index.handler",
      timeout: "15 minutes",
      memory: "2048 MB",
      vpc: {
        privateSubnets: ["subnet-052873f79431c0356"],
        securityGroups: ["sg-02db02296dc0724ce"],
      },
      permissions: [sesPermission],
      link: [bucket, emailTopic],
      environment: env,
      nodejs: {
        install: [
          "pg",
          "exceljs",
          "dayjs",
          "@aws-sdk/client-s3",
          "@aws-sdk/s3-request-presigner",
          "@aws-sdk/client-ses",
          "archiver",
          "archiver-zip-encrypted",
          "@aws-sdk/client-sns",
        ],
      },
    });

    emailQueue.subscribe({
      handler: "src/workers/email.handler",
      timeout: "2 minutes",
      memory: "1024 MB",
      link: [bucket],
      permissions: [sesPermission],
      environment: env,
    });
  },
});
