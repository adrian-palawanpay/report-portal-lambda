import { getRedshiftClient } from "../database/db";
import { buildTransactionSql } from "./buildTransactionSql";

export async function getTransactionTotals(
  context: any,
  date: string
): Promise<{ totalCount: number; totalAmount: number }> {
  const client = await getRedshiftClient();

  const baseSql = buildTransactionSql(context, date);

  const sql = `
    SELECT
      COUNT(*)::int AS total_count,
      COALESCE(SUM(trxn_amount), 0)::numeric(18,2) AS total_amount
    FROM (
      ${baseSql}
    ) q
  `;

  try {
    const res = await client.query(sql);
    return {
      totalCount: Number(res.rows[0].total_count),
      totalAmount: Number(res.rows[0].total_amount),
    };
  } finally {
    await client.end();
  }
}
