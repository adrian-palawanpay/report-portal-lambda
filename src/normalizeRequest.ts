function normalizeCsv(value?: any): string[] {
  if (!value) return [];

  if (Array.isArray(value)) {
    return value.map(String).map(v => v.trim()).filter(Boolean);
  }

  return String(value)
    .split(",")
    .map(v => v.trim())
    .filter(Boolean);
}

function normalizeEmails(value?: any): string[] {
  return normalizeCsv(value);
}

export function normalizeRequest(input: any) {
  let dateFrom = input.date_from || input.date;
  let dateTo = input.date_to || input.date_from || input.date;

  const forceDateForOctober =
    input.forceDateForOctober === true ||
    input.forceDateForOctober === "true" ||
    input.forceDateForOctober === "1";

  if (forceDateForOctober) {
    dateFrom = "2024-10-25";
    dateTo = "2024-10-25";
    console.info(`Forced export date applied: ${dateFrom} to ${dateTo}`);
  }

  const report =
    typeof input.report === "string"
      ? JSON.parse(input.report)
      : input.report || {};

  console.info(`dates: ${dateFrom} to ${dateTo}`);

  return {
    report,

    dateFrom,
    dateTo,

    fileType: input.file_type || "xlsx",
    includeTotals: input.include_totals === true || input.include_totals === "true",
    includeSoa: input.include_soa === true || input.include_soa === "true",

    partnerIds: normalizeCsv(input.partner_ids),
    groupIds: normalizeCsv(input.group_ids),
    trxnTypes: normalizeCsv(input.trxn_types),

    fieldDefinitions: report.field_definitions || [],

    mailingLists: normalizeEmails(input.to),
    ccLists: normalizeEmails(input.cc),
    bccLists: normalizeEmails(input.bcc),

    forceDateForOctober,
  };
}
