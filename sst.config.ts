/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "report-portal-ts",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
      providers: {
        aws: {
          region: "ap-southeast-1",
          profile:
            input.stage === "autosending-prod"
              ? "autosending-prod"
              : "684538810129_AWSAdministratorAccess",
        },
      },
    };
  },

  async run() {
    // ✅ Define infra resources
    const api = new sst.aws.ApiGatewayV2("generating-sheets");
    const bucket = new sst.aws.Bucket("DateRangeBucket");
    const queue = new sst.aws.Queue("MyQueue");
    const sesPermission = sst.aws.permission({
      actions: ["ses:SendEmail", "ses:SendRawEmail"],
      resources: [
        "arn:aws:ses:ap-southeast-1:684538810129:identity/reports@palawanpay.com",
      ],
    });

    const packages = [
      "pg",
      "exceljs",
      "@aws-sdk/client-s3",
      "@aws-sdk/s3-request-presigner",
      "dayjs",
      "pg",
      "@aws-sdk/client-ses",
      "archiver-zip-encrypted",
      "archiver"
    ];

    const redshiftUsername = new sst.Secret("REDSHIFT_USERNAME");
    const redshiftPassword = new sst.Secret("REDSHIFT_PASSWORD");
    const redshiftHost = new sst.Secret("REDSHIFT_HOST");
    const redshiftPort = new sst.Secret("REDSHIFT_PORT");
    const redshiftDatabase = new sst.Secret("REDSHIFT_DATABASE");

    // authorizer

    // api.addAuthorizer({
    //   name: "generating-sheets-authorizer",
    //   lambda: {
    //     function: "src/authorizer/index.handler",
    //   },
    // });

    // API
    api.route("GET /generating-sheets", {
      handler: "src/index.handler",
      memory: "2048 MB",
      timeout: "10 minutes",
      permissions: [sesPermission],
      link: [bucket, queue],

      environment: {
        REGION: "ap-southeast-1",
        BUCKET_NAME: bucket.name,
        REDSHIFT_USERNAME: redshiftUsername.value,
        REDSHIFT_PASSWORD: redshiftPassword.value,
        REDSHIFT_HOST: redshiftHost.value,
        REDSHIFT_PORT: redshiftPort.value,
        REDSHIFT_DATABASE: redshiftDatabase.value,
      },
      nodejs: {
        install: packages,
      },
    });

    // Queue subscription
    queue.subscribe({
      handler: "src/index.handler",
    });
  },
});
