import dayjs from "dayjs";

/**
 * Node equivalent of TransactionExport::getFilename()
 */
export function buildFilename(
  reportName: string,
  dateFrom: string,
  dateTo: string,
  fileType: string
): string {
  const cleanReportName = reportName.replace(
    /[^A-Za-z0-9\-_. ]/g,
    ""
  );

  const from = dayjs(dateFrom).format("YYYY-MM-DD");
  const to = dayjs(dateTo).format("YYYY-MM-DD");

  const extension = fileType === "txt-cagelco" ? "txt" : fileType;

  if (from === to) {
    return `${cleanReportName} - ${from}.${extension}`;
  }

  return `${cleanReportName} - ${from}_to_${to}.${extension}`;
}
