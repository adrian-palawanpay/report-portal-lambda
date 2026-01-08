import Excel from "exceljs";
import dayjs from "dayjs";
import { Client } from "pg";
import { buildTransactionSqlForRange } from "./utils/exports/buildTransactionSqlRange";
import { applyColumnFormats } from "./utils/exports/applyColumnFormats";

function formatAccountNoForPartner(value: any, partnerId: any) {
  const p = String(partnerId || "");
  if (!["0600922", "600922"].includes(p) || !value) return value;

  const clean = String(value).replace(/-/g, "");
  const chunks = clean.match(/.{1,4}/g);
  return chunks ? chunks.join("-") : value;
}

function applyCustomFieldFormatting(value: any, format?: string) {
  if (!value || !format) return value;

  const dt = dayjs(value);
  if (!dt.isValid()) return value;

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

function normalizeTrxnDate(value: any, format?: string) {
  if (!value) return null;

  const dt = dayjs(value);
  if (!dt.isValid()) return value;

  if (format) {
    return applyCustomFieldFormatting(value, format);
  }

  return dt.format("YYYY-MM-DD HH:mm:ss");
}

type ColumnDef = {
  key: string;
  label: string;
  format?: string;
};

type SheetInfo = {
  ws: Excel.Worksheet;
  totalAmount: number;
  totalCount: number;
};

export async function generateTransactionSheetsRange(
  workbook: Excel.stream.xlsx.WorkbookWriter,
  context: any,
  client: Client
) {
  const { fieldDefinitions, includeTotals } = context;

  const columns: ColumnDef[] =
    fieldDefinitions?.length > 0
      ? fieldDefinitions
          .sort(
            (a: any, b: any) =>
              (a.order_number ?? 9999) - (b.order_number ?? 9999)
          )
          .map((f: any) => ({
            key: f.title,
            label: f.field_name || f.title,
            format: f.field_format,
          }))
      : [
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
        ].map((c) => ({ key: c, label: c }));

  const sheets: Record<string, SheetInfo> = {};

  function getSheetForDate(dateKey: string): SheetInfo {
    if (!sheets[dateKey]) {
      const ws = workbook.addWorksheet(dayjs(dateKey).format("MMMM D"), {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      // header
      ws.addRow(columns.map((c) => c.label)).commit();
      applyColumnFormats(
        ws as any,
        columns.map((c) => c.key)
      );

      sheets[dateKey] = {
        ws,
        totalAmount: 0,
        totalCount: 0,
      };
    }
    return sheets[dateKey];
  }

  const sql = buildTransactionSqlForRange(context);
  console.log("Running RANGE SQL", context.dateFrom, "to", context.dateTo);

  await client.query("BEGIN");
  await client.query(`DECLARE cursor CURSOR FOR ${sql}`);

  let totalRows = 0;

  try {
    while (true) {
      const tFetch = Date.now();
      const { rows } = await client.query("FETCH 4000 FROM cursor");
      const elapsed = Date.now() - tFetch;

      if (!rows.length) break;

      console.log(
        "Fetched",
        rows.length,
        "rows for range",
        context.dateFrom,
        "to",
        context.dateTo,
        "in",
        elapsed,
        "ms"
      );

      for (const r of rows) {
        totalRows++;

        const trxnDate = r["trxn_date"];
        const dayKey = dayjs(trxnDate).format("YYYY-MM-DD");
        const sheetInfo = getSheetForDate(dayKey);

        const rowValues = columns.map((c) => {
          let value = r[c.key] ?? null;

          if (c.key === "trxn_date") {
            value = normalizeTrxnDate(value, c.format);
          } else if (c.format) {
            value = applyCustomFieldFormatting(value, c.format);
          }

          if (c.key === "account_no") {
            value = formatAccountNoForPartner(value, r["partner_id"]);
          }

          if (c.key === "trxn_amount" && value !== null) {
            const numeric = Number(value);
            sheetInfo.totalAmount += numeric;
            return numeric;
          }

          return value;
        });

        sheetInfo.totalCount++;
        sheetInfo.ws.addRow(rowValues).commit();
      }
    }

    await client.query("CLOSE cursor");
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }

  if (includeTotals) {
    Object.values(sheets).forEach((info) => {
      info.ws.addRow([]).commit();
      info.ws.addRow(["", "Total Amount:", info.totalAmount]).commit();
      info.ws.addRow(["", "Total Count:", info.totalCount]).commit();
    });
  }

  Object.values(sheets).forEach((info) => info.ws.commit());

  console.log(
    "Done generating sheets for range",
    context.dateFrom,
    "to",
    context.dateTo,
    "total rows:",
    totalRows
  );
}
