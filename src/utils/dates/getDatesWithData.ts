import { getRedshiftClient } from "../database/db";

export async function getDatesWithData(
  dateFrom: string,
  dateTo: string,
  partnerIds: string[] = [],
  groupIds: string[] = [],
  trxnTypes: string[] = []
): Promise<string[]> {
  const client = await getRedshiftClient();

  const conditions: string[] = [
    `(artificial_leg_flag IS NULL OR artificial_leg_flag = 'N')`,
  ];

  if (partnerIds.length) {
    conditions.push(
      `partner_id IN (${partnerIds.map((id) => `'${id}'`).join(",")})`
    );
  }

  if (groupIds.length) {
    conditions.push(
      `ho_merchant_branch_code IN (${groupIds
        .map((id) => `'${id}'`)
        .join(",")})`
    );
  }

  if (trxnTypes.length) {
    conditions.push(
      `trxn_type IN (${trxnTypes.map((t) => `'${t}'`).join(",")})`
    );
  }

  const whereClause = conditions.join(" AND ");

  const sql = `
    SELECT DISTINCT CAST(trxn_date AS DATE) AS date
    FROM target.megalink_transactions_enriched
    WHERE CAST(trxn_date AS DATE)
      BETWEEN '${dateFrom}' AND '${dateTo}'
      AND ${whereClause}
    ORDER BY date
  `;

  try {
    const result = await client.query(sql);

    return result.rows.map(
      (r: any) => r.date.toISOString().slice(0, 10)
    );
  } finally {
    await client.end();
  }
}
