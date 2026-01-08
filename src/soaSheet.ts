import Excel from "exceljs";
import dayjs from "dayjs";

type MonthSumRow = {
  trxn_date: string | Date;
  trxn_count?: number | string | null;
  principal?: number | string | null;
  service_fee?: number | string | null;
  pre_funding?: number | string | null;
  running_balance?: number | string | null;
};

const toNumber = (value: any) => {
  if (value === null || value === undefined || value === "") return 0;
  const cleaned = String(value).replace(/,/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
};

export function generateSoaSheet(
  workbook: Excel.Workbook,
  monthSum: MonthSumRow[]
) {
  const sheet = workbook.addWorksheet("SOA Summary");

  // If walang data
  if (!monthSum || monthSum.length === 0) {
    return;
  }

  const headers = [
    "DATE",
    "TRANX Count",
    "PRINCIPAL (Cash Loan Disbursement)",
    "SERVICE FEE",
    "AMOUNT OF PRE-FUNDING",
    "RUNNING BALANCE (Prefunding-Cash loan)",
  ];

  // headings row (row 1)
  sheet.addRow(headers);

  // rows 2..N – detail rows
  for (const data of monthSum) {
    sheet.addRow([
      dayjs(data.trxn_date).format("DD-MMM"),
      toNumber(data.trxn_count),
      toNumber(data.principal),
      toNumber(data.service_fee),
      toNumber(data.pre_funding),
      toNumber(data.running_balance),
    ]);
  }

  const dataEndRow = 1 + monthSum.length; 


  const totals = {
    count: monthSum.reduce((s, r) => s + toNumber(r.trxn_count), 0),
    principal: monthSum.reduce((s, r) => s + toNumber(r.principal), 0),
    service_fee: monthSum.reduce((s, r) => s + toNumber(r.service_fee), 0),
    pre_funding: monthSum.reduce((s, r) => s + toNumber(r.pre_funding), 0),
    running_balance: toNumber(monthSum[monthSum.length - 1]?.running_balance),
  };

  // blank row after data
  sheet.addRow([]);

  // footer header row
  const footerHeaderRowIndex = dataEndRow + 2;
  const footerHeaderRow = sheet.addRow([
    null,
    "Total Count",
    "Total Principal",
    "Total Service Fee",
    "Total Prefunding",
    "Running Balance",
  ]);

  // footer values row
  const footerValuesRowIndex = footerHeaderRowIndex + 1;
  const footerValuesRow = sheet.addRow([
    null,
    totals.count,
    totals.principal,
    totals.service_fee,
    totals.pre_funding,
    totals.running_balance,
  ]);

  const lastRow = footerValuesRowIndex;


  for (const col of ["C", "D", "E", "F"]) {
    sheet.getColumn(col).numFmt = "#,##0.00";
  }


  for (let row = 2; row <= lastRow; row++) {
    sheet.getCell(`A${row}`).alignment = { horizontal: "center" };
    sheet.getCell(`B${row}`).alignment = { horizontal: "center" };
  }


  footerHeaderRow.font = { bold: true };
  footerValuesRow.font = { bold: true };

  // autosize A–F
  sheet.columns.forEach((column, index) => {
    if (!column) return;
    let max = 10;
    column.eachCell({ includeEmpty: true }, (cell) => {
      const len = String(cell.value ?? "").length;
      if (len > max) max = len;
    });
    column.width = max + 2;
  });
}
