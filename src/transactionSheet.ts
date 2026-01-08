import Excel from "exceljs";
import dayjs from "dayjs";
import { buildTransactionSql } from "./utils/exports/buildTransactionSql";
import { getTransactionTotals } from "./utils/exports/getTransactionTotals";
import { applyColumnFormats } from "./utils/exports/applyColumnFormats";
import { Client } from "pg";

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
      console.log("24 month");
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

export async function generateTransactionSheet(
  workbook: Excel.stream.xlsx.WorkbookWriter,
  context: any,
  client: Client
) {
  const { date, fieldDefinitions, includeTotals } = context;

  const worksheet = workbook.addWorksheet(dayjs(date).format("MMMM D"), {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const columns =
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

  const totals = includeTotals
    ? await getTransactionTotals(context, date)
    : null;

  if (includeTotals && totals) {
    worksheet.addRow(["", "Total Amount:", totals.totalAmount]).commit();
    worksheet.addRow(["", "Total Count:", totals.totalCount]).commit();
    worksheet.addRow([]).commit();
  }

  worksheet.addRow(columns.map((c) => c.label)).commit();
  applyColumnFormats(
    worksheet as any,
    columns.map((c) => c.key)
  );

  const sql = buildTransactionSql(context, date);
  let totalRows = 0;
  console.log("Running SQL for date", date);
  const startedAt = Date.now();
  await client.query("BEGIN");
  await client.query(`DECLARE cursor CURSOR FOR ${sql}`);
  try {
    while (true) {
      const tFetch = Date.now();
      const { rows } = await client.query("FETCH 4000 FROM cursor");
      if (!rows.length) break;

      console.log(
        "Fetched",
        rows.length,
        "rows for date",
        date,
        "in",
        Date.now() - tFetch,
        "ms"
      );

      for (const r of rows) {
        totalRows++;
        const row = columns.map((c) => {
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
            return Number(value);
          }

          return value;
        });

        worksheet.addRow(row).commit();
      }
    }

    await client.query("CLOSE cursor");
    await client.query("COMMIT");

    const elapsed = Date.now() - startedAt;
    console.log(
      "Sheet for",
      date,
      "done. Total rows:",
      totalRows,
      "in",
      elapsed,
      "ms"
    );
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }

  worksheet.commit();
}
