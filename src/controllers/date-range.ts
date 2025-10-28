import { Context } from "hono";
import { Pool } from "pg";
import dayjs from "dayjs";

const pool = new Pool({
  user: process.env.REDSHIFT_USERNAME,
  host: process.env.REDSHIFT_HOST,
  database: process.env.REDSHIFT_DATABASE,
  password: process.env.REDSHIFT_PASSWORD,
  port: Number(process.env.REDSHIFT_PORT),
});

type ReportType = {
  name: string;
  trxn_types?: { trxn_type: string }[];
};

type ExportRequestBodyType = {
  report: Report;
  partner_ids: number[];
  group_ids: number[];
  date_from: string;
  date_to: string;
  file_type?: "xlsx" | "csv" | "txt" | "txt-cagelco";
  include_totals?: boolean;
  include_soa?: boolean;
  monthSum?: any[];
  forceDateForOctober?: boolean;
};

export async function DateRange(c: Context) {
  try {
    const body = (await c.req.json()) as ExportRequestBodyType;
  } catch (error) {}
}
