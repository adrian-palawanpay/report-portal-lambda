import Excel from "exceljs";
import { getDatesWithData } from "./utils/dates/getDatesWithData";
import { generateTransactionSheet } from "./transactionSheet";
import { generateTransactionSheetsRange } from "./transactionSheetRange"; // 👈 new
import { generateSoaSheet } from "./soaSheet";
import { buildFilename } from "./utils/exports/filname";
import { getSoaResults } from "./utils/exports/getSoaResults";
import { buildTxtReport } from "./utils/exports/buildTxtReport";
import { getRedshiftClient } from "./utils/database/db";

export async function runTransactionExport(context: any) {
  const {
    report,
    partnerIds,
    groupIds,
    trxnTypes,
    dateFrom,
    dateTo,
    fileType,
    includeTotals,
    includeSoa,
  } = context;

  console.log("Dates", dateFrom + " " + dateTo);
  const datesWithData = await getDatesWithData(
    dateFrom,
    dateTo,
    partnerIds,
    groupIds,
    trxnTypes
  );
  console.log("done first process");
  if (!datesWithData.length) {
    console.log(
      "No transactions found for given filters. Skipping file generation."
    );
    return {
      filePath: null,
      filename: null,
      hasTransactions: false,
    };
  }

  const finalExt = fileType === "txt-cagelco" ? "txt" : fileType;
  const filename = buildFilename(report.name, dateFrom, dateTo, finalExt);

  console.log("building the file name");
  const filePath = `/tmp/${filename}`;

  if (fileType === "txt") {
    await buildTxtReport(
      {
        report,
        partnerIds,
        groupIds,
        trxnTypes,
        dateFrom,
        dateTo,
        includeTotals,
        datesWithData,
      },
      filePath
    );

    return { filePath, filename, hasTransactions: true };
  }

  const workbook = new Excel.stream.xlsx.WorkbookWriter({
    filename: filePath,
    useStyles: false,
    useSharedStrings: false,
  });

  console.log("generating the sheets, total dates:", datesWithData.length);
  const client = await getRedshiftClient();

  console.log("Warming up Redshift...");
  const tWarm = Date.now();
  await client.query("SELECT 1;");
  console.log("Warmup done in", Date.now() - tWarm, "ms");

  try {
    if (datesWithData.length === 1) {
      for (const date of datesWithData.sort()) {
        await generateTransactionSheet(
          workbook,
          {
            ...context,
            date,
          },
          client
        );

        console.log("done sheet for date:", date);
      }
    } else {
      await generateTransactionSheetsRange(
        workbook,
        {
          ...context,
        },
        client
      );
    }
  } finally {
    await client.end();
  }

  if (fileType === "xlsx" && includeSoa) {
    const monthSum = await getSoaResults(partnerIds, dateFrom, dateTo);
    generateSoaSheet(workbook, monthSum); // streaming-safe
  }

  await workbook.commit();
  console.log("done generating sheets");
  return { filePath, filename, hasTransactions: true };
}
