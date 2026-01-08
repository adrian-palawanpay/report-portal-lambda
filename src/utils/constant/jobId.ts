// utils/jobId.ts
import crypto from "crypto";

export function makePartnerKey(partnerIds: string[]): string {
  return partnerIds?.length ? partnerIds.sort().join(",") : "no-partner";
}

export function makeJobHash(context: any): string {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        report: context.report?.name,
        dateFrom: context.dateFrom,
        dateTo: context.dateTo,
        partnerIds: context.partnerIds?.sort(),
        groupIds: context.groupIds?.sort(),
        trxnTypes: context.trxnTypes?.sort(),
        fileType: context.fileType,
        includeTotals: context.includeTotals,
        includeSoa: context.includeSoa,
      })
    )
    .digest("hex");
}
