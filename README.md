## Deployment Guide (SST v2)

### Table of Contents
1. [Project Info](#project-info)
2. [Prerequisites](#prerequisites)
3. [AWS SSO & Profiles](#aws-sso--profiles)
4. [Secrets (Per Stage)](#secrets-per-stage)
5. [Deploy Dev Environment](#deploy-dev-environment)
6. [Deploy Production](#deploy-production)
7. [Cleanup Dev Environment](#cleanup-dev-environment)
8. [Quick Workflow Summary](#quick-workflow-summary)

---

## Project Info
| Key | Value |
|-----|------|
| App Name | `report-portal-ts` |
| Cloud | AWS |
| Region | `ap-southeast-1` |
| Framework | SST v2 |
| Protected Stage | `production` |
| Removal Policy | `production = retain`, others = removable |

---

## Prerequisites

The following must be installed on the machine:

### Required Software
| Tool | Version | Notes |
|------|--------|------|
| Node.js | 18+ | Required by SST |
| npm | Latest | Installed with Node.js |
| AWS CLI | v2 | Required for SSO |
| Git | Latest | Repository access |
| SST | Not required globally | Runs via `npx` |

Verify versions:

```bash
node -v
npm -v
aws --version
git --version
```

---

## AWS SSO & Profiles

### Development Profile
```bash
aws configure sso
aws sso login --profile sst-dev
export AWS_PROFILE=sst-dev
aws sts get-caller-identity --profile sst-dev
```

### Production Profile
```bash
aws configure sso
aws sso login --profile sst-prod
export AWS_PROFILE=sst-prod
aws sts get-caller-identity --profile sst-prod
```

---

## Secrets (Per Stage)

### Required Secrets
```
REDSHIFT_USERNAME
REDSHIFT_PASSWORD
REDSHIFT_HOST
REDSHIFT_PORT
REDSHIFT_DATABASE
JWT_SECRET
AWS_REGION
FROM_EMAIL
```

---

### Development Secrets
```bash
export AWS_PROFILE=sst-dev

npx sst secret set REDSHIFT_USERNAME <value> --stage dev
npx sst secret set REDSHIFT_PASSWORD <value> --stage dev
npx sst secret set REDSHIFT_HOST <value> --stage dev
npx sst secret set REDSHIFT_PORT 5439 --stage dev
npx sst secret set REDSHIFT_DATABASE <value> --stage dev
npx sst secret set JWT_SECRET <value> --stage dev
npx sst secret set AWS_REGION ap-southeast-1 --stage dev
npx sst secret set FROM_EMAIL reports@palawanpay.com --stage dev
```

---

### Production Secrets
```bash
export AWS_PROFILE=sst-prod

npx sst secret set REDSHIFT_USERNAME <value> --stage production
npx sst secret set REDSHIFT_PASSWORD <value> --stage production
npx sst secret set REDSHIFT_HOST <value> --stage production
npx sst secret set REDSHIFT_PORT 5439 --stage production
npx sst secret set REDSHIFT_DATABASE <value> --stage production
npx sst secret set JWT_SECRET <value> --stage production
npx sst secret set AWS_REGION ap-southeast-1 --stage production
npx sst secret set FROM_EMAIL reports@palawanpay.com --stage production
```

Note: Secrets are isolated per stage.

---

## Deploy Dev Environment

```bash
aws sso login --profile sst-dev
export AWS_PROFILE=sst-dev

npx sst deploy --stage dev
```

### Resources Created
- API Gateway (`GeneratingSheetsApi`)
- Lambda Authorizer (JWT)
- `ReportQueue` with DLQ
- `EmailQueue` with DLQ
- SNS topic (`EmailTopic`)
- S3 bucket (`DateRangeBucket`)
- Worker Lambdas
- API Lambda

### Verify Deployment
```bash
npx sst console --stage dev
npx sst logs --stage dev
```

---

## Deploy Production

```bash
aws sso login --profile sst-prod
export AWS_PROFILE=sst-prod

npx sst deploy --stage production
```

### Production Behavior
- Stack is protected from deletion
- Resources are retained
- Production secrets are used
- Workloads run in production VPC

### Verify Deployment
```bash
npx sst console --stage production
npx sst logs --stage production
```

---

## Cleanup Dev Environment

```bash
npx sst remove --stage dev
```

Note: Production removal is protected.

---

## Quick Workflow Summary

```bash
aws sso login --profile sst-dev
export AWS_PROFILE=sst-dev
npx sst deploy --stage dev
```

```bash
aws sso login --profile sst-prod
export AWS_PROFILE=sst-prod
npx sst deploy --stage production
```
