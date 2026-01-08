import Excel from "exceljs";

export function applyColumnFormats(
  worksheet: Excel.Worksheet,
  headings: string[]
) {
  headings.forEach((h, index) => {
    const col = worksheet.getColumn(index + 1);

    switch (h) {
      case "trxn_amount":
      case "amount_1":
      case "amount_2":
        col.numFmt = "#,##0.00";
        break;

      case "account_no":
      case "partner_id":
      case "reference":
      case "custom_ref_no":
        col.numFmt = "#0";
        break;

      default:
        col.numFmt = "@";
    }
  });
}
