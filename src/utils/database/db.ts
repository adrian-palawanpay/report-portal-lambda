import { Client } from "pg";

import dotenv from 'dotenv';

dotenv.config();

export async function getRedshiftClient() {
  const client = new Client({
    host: process.env.REDSHIFT_HOST,
    port: Number(process.env.REDSHIFT_PORT),
    database: process.env.REDSHIFT_DATABASE,
    user: process.env.REDSHIFT_USERNAME,
    password: process.env.REDSHIFT_PASSWORD,
    // ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  return client;
}
