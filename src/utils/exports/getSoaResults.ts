import { getRedshiftClient } from "../database/db";
import dayjs from "dayjs";

export async function getSoaResults(
  partnerIds: string[],
  dateFrom: string,
  dateTo: string
): Promise<any[]> {
  if (!partnerIds.length) return [];

  const startOfMonth = dayjs(dateFrom).startOf("month").format("YYYY-MM-DD");
  const endDate = dayjs(dateTo).format("YYYY-MM-DD");

  const client = await getRedshiftClient();

  const sql = `
    SELECT
      partner_id,
      trxn_date,
      trxn_count,
      principal,
      service_fee,
      pre_funding,
      running_balance
    FROM report_portal.vw_soa_report
    WHERE partner_id IN (${partnerIds.map((p) => `'${p}'`).join(",")})
      AND trxn_date BETWEEN '${startOfMonth}' AND '${endDate}'
    ORDER BY trxn_date ASC
  `;

  try {
    const result = await client.query(sql);
    return result.rows;
  } finally {
    await client.end();
  }
}
