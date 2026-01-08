
import { getRedshiftClient } from "../database/db";
import { buildTransactionSql } from "./buildTransactionSql";


export async function getTransactionsForDate(context: any & { date: string }) {
  const { date } = context;

  const sql = buildTransactionSql(context, date);
  const client = await getRedshiftClient();

  try {
    const { rows } = await client.query(sql);
    return rows;
  } finally {
    await client.end();
  }
}
