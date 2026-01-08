
import fs from "fs/promises";
import dayjs from "dayjs";
import { getTransactionsForDate } from "./getTransactionsForDate"; 


type Context = {
  report: any;
  partnerIds: string[];
  groupIds: string[];
  trxnTypes: string[];
  dateFrom: string;
  dateTo: string;
  includeTotals?: boolean;
};

const DEFAULT_COLUMNS = [
  "trxn_no",
  "trxn_date",
  "trxn_currency_code",
  "trxn_amount",
  "drcr",
  "trxn_type",
  "service_type",
  "partner_id",
  "ho_merchant_branch_code",
  "cif_no",
  "ho_merchant_description",
  "account_no",
  "account_type",
  "memo",
  "reference",
  "response",
  "provider",
  "variant_code",
  "gate_variant_name",
  "biller_code",
  "biller_label",
  "biller_aggregator_id",
  "custom_ref_no",
  "external_reference_id",
  "account_name_1",
  "account_name_2",
  "account_name_3",
  "amount_1",
  "amount_2",
  "branch",
  "contact_number",
  "payment_type",
  "loan_type",
  "others_1",
  "others_2",
  "others_3",
  "ref_no_1",
  "ref_no_2",
  "cust_field_value_1",
  "cust_field_value_2",
  "cust_field_value_3",
  "cust_field_value_4",
  "cust_field_value_5",
  "cust_field_value_6",
  "cust_field_value_7",
  "cust_field_value_8",
  "cust_field_value_9",
  "cust_field_value_10",
  "cust_field_value_11",
];

function sortNullLast(fieldDefinitions: any[] = []) {
  return [...fieldDefinitions].sort(
    (a, b) => (a.order_number ?? Number.MAX_SAFE_INTEGER) - (b.order_number ?? Number.MAX_SAFE_INTEGER)
  );
}

function applyCustomFieldFormatting(value: any, format?: string | null) {
  if (!value || !format) return value;

  let dt: dayjs.Dayjs;
  try {
    dt = dayjs(value);
    if (!dt.isValid()) return value;
  } catch {
    return value;
  }

  switch (format) {
    case "MonthYear (MMYYYY)":
      return dt.format("MMYYYY");
    case "YearMonth (YYYYMM)":
      return dt.format("YYYYMM");
    case "Date (MM-DD-YYYY)":
      return dt.format("MM-DD-YYYY");
    case "24Time (HH:SS)":
      return dt.format("HH:mm");
    default:
      return value;
  }
}

const toNumber = (v: any) => {
  if (v === null || v === undefined || v === "") return 0;
  const num = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(num) ? num : 0;
};

function formatAccountNoIfNeeded(row: any, partnerIds: string[]) {
  const set = new Set(partnerIds);
  if (
    (set.has("0600922") || set.has("600922")) &&
    row.trxn_no != null &&
    row.account_no != null
  ) {
    const cleaned = String(row.account_no).replace(/-/g, "");
    const chunks = cleaned.match(/.{1,4}/g) ?? [];
    row.account_no = chunks.join("-");
  }
}

function mapRow(
  raw: any,
  report: any,
  partnerIds: string[]
): (string | number | null)[] {
  const row = { ...raw };

  formatAccountNoIfNeeded(row, partnerIds);

  const fieldDefinitions = report.field_definitions;

  // With field_definitions
  if (fieldDefinitions && Array.isArray(fieldDefinitions) && fieldDefinitions.length) {
    const sorted = sortNullLast(fieldDefinitions);

    return sorted.map((fd: any) => {
      const key = fd.field_name ?? fd.title;

      let value: any = null;
      if (key && row[key] !== undefined) value = row[key];
      else if (fd.title && row[fd.title] !== undefined) value = row[fd.title];
      else if (fd.field_name && row[fd.field_name] !== undefined)
        value = row[fd.field_name];

      if (fd.field_format) {
        value = applyCustomFieldFormatting(value, fd.field_format);
      }

      if (String(key).toLowerCase() === "trxn_amount") {
        return value != null
          ? Number(toNumber(value)).toFixed(2)
          : null;
      }

      return value ?? null;
    });
  }

  // Fallback to fixed mapping
  const a = row;
  return [
    a.trxn_no ?? null,
    a.trxn_date ?? null,
    a.trxn_currency_code ?? null,
    a.trxn_amount != null ? Number(a.trxn_amount).toFixed(2) : null,
    a.drcr ?? null,
    a.trxn_type ?? null,
    a.service_type ?? null,
    a.partner_id ?? null,
    a.ho_merchant_branch_code ?? a.group_id ?? null,
    a.cif_no ?? a.name ?? null,
    a.ho_merchant_description ?? a.description ?? null,
    a.account_no ?? null,
    a.account_type ?? null,
    a.memo ?? null,
    a.reference ?? null,
    a.response ?? null,
    a.provider ?? null,
    a.variant_code ?? null,
    a.gate_variant_name ?? null,
    a.biller_code ?? null,
    a.biller_label ?? null,
    a.biller_aggregator_id ?? null,
    a.custom_ref_no ?? null,
    a.external_reference_id ?? null,
    a.account_name_1 ?? null,
    a.account_name_2 ?? null,
    a.account_name_3 ?? null,
    a.amount_1 ?? null,
    a.amount_2 ?? null,
    a.branch ?? null,
    a.contact_number ?? null,
    a.payment_type ?? null,
    a.loan_type ?? null,
    a.others_1 ?? null,
    a.others_2 ?? null,
    a.others_3 ?? null,
    a.ref_no_1 ?? null,
    a.ref_no_2 ?? null,
    a.cust_field_value_1 ?? null,
    a.cust_field_value_2 ?? null,
    a.cust_field_value_3 ?? null,
    a.cust_field_value_4 ?? null,
    a.cust_field_value_5 ?? null,
    a.cust_field_value_6 ?? null,
    a.cust_field_value_7 ?? null,
    a.cust_field_value_8 ?? null,
    a.cust_field_value_9 ?? null,
    a.cust_field_value_10 ?? null,
    a.cust_field_value_11 ?? null,
  ];
}

export async function buildTxtReport(
  context: Context & { datesWithData: string[] },
  filePath: string
) {
  const {
    report,
    partnerIds,
    datesWithData,
    includeTotals = false,
  } = context;

  const fieldDefinitions = report.field_definitions;
  const headers = fieldDefinitions && fieldDefinitions.length
    ? sortNullLast(fieldDefinitions).map(
        (fd: any) => fd.field_name ?? fd.title
      )
    : DEFAULT_COLUMNS;

  const lines: string[] = [];

  let totalCount = 0;
  let totalAmount = 0;


  for (const date of datesWithData.sort()) {

    const rowsForDate = await getTransactionsForDate({
      ...context,
      date,
    });

    for (const raw of rowsForDate) {
      totalCount += 1;
      totalAmount += toNumber((raw as any).trxn_amount);

      const mapped = mapRow(raw, report, partnerIds);
      const line = mapped
        .map((v) => (v === null || v === undefined ? "" : String(v)))
        .join(",");

      lines.push(line);
    }
  }

  // Build header
  const headerLine = headers.join(",");

  const dataLines = [headerLine, ...lines];

  // if includeTotals === true
  let finalLines: string[];
  if (includeTotals) {
    const totalAmountFormatted = totalAmount.toFixed(2);
    const totalsLine = `Total Amount,${totalAmountFormatted},Total Count,${totalCount}`;
    finalLines = [totalsLine, "", ...dataLines];
  } else {
    finalLines = dataLines;
  }

  const content = finalLines.join("\r\n");
  await fs.writeFile(filePath, content, "utf8");
}
