export function buildTransactionSql(context: any, date: string): string {
  const {
    partnerIds = [],
    groupIds = [],
    trxnTypes = [],
    fieldDefinitions = [],
  } = context;

  const custFieldDefs = [
    "cust_field_value_1",
    "cust_field_value_2",
    "cust_field_value_3",
    "cust_field_value_4",
    "cust_field_value_5",
    "cust_field_value_6",
    "cust_field_value_7",
    "cust_field_value_8",
    "cust_field_value_9",
    "cust_field_value_10",
    "cust_field_value_11",
  ];

  const extFieldDefs = [
    "clientid",
    "providerid",
    "amount_accepted",
    "pass_on",
    "service_fee",
  ];

  const enrichedTable = "target.megalink_transactions_enriched";
  const custFldTable = "target.vw_megalink_transaction_custom_fld";
  const extTable = "target.vw_megalink_transaction_ext";
  const glHistTable = "target.megalink_transaction_gl_hist_fct";

  const selectEnriched: string[] = [];
  const selectCustom: string[] = [];
  const selectExt: string[] = [];

  const useExtTable = fieldDefinitions.some((fd: any) =>
    extFieldDefs.includes(fd.title)
  );

  if (!fieldDefinitions.length) {
    selectEnriched.push("enriched.*");
    for (let i = 1; i <= 10; i++) {
      selectCustom.push(`custom.cust_field_value_${i}`);
    }
  } else {
    for (const fd of fieldDefinitions) {
      const column = fd.title;

      if (custFieldDefs.includes(column)) {
        selectCustom.push(`custom.${column}`);
      } else if (extFieldDefs.includes(column)) {
        selectExt.push(`ext.${column}`);
      } else {
        selectEnriched.push(`enriched.${column}`);
      }
    }
  }

  let sql = `
    SELECT ${[...selectEnriched, ...selectCustom, ...selectExt].join(", ")}
    FROM ${enrichedTable} enriched
    LEFT JOIN (
      SELECT DISTINCT retr_ref_no, trxn_typ_description, custom_fld
      FROM ${glHistTable}
    ) gl
      ON gl.retr_ref_no = enriched.trxn_no
     AND gl.trxn_typ_description = enriched.trxn_type
    LEFT JOIN ${custFldTable} custom
      ON gl.retr_ref_no = custom.trxn_no
     AND gl.custom_fld = custom.custom_fld
  `;

  if (useExtTable) {
    sql += ` LEFT JOIN ${extTable} ext ON enriched.trxn_no = ext.trxn_no `;
  }
  // old code WHERE DATE(enriched.trxn_date) = '${date}' this is slow po due to full tabl scan pero mas acurate to

  //this one is more fast since it uses  zone maps and sort keys ni redshift
  //     WHERE enriched.trxn_date >= '${date} 00:00:00'AND enriched.trxn_date <  '${date} 00:00:00'::timestamp + INTERVAL '1 day'
  sql += `   
    WHERE enriched.trxn_date >= '${date} 00:00:00'
  AND enriched.trxn_date <  '${date} 00:00:00'::timestamp + INTERVAL '1 day'
      AND (enriched.artificial_leg_flag IS NULL
           OR enriched.artificial_leg_flag = 'N')
  `;

  if (trxnTypes.length) {
    sql += ` AND enriched.trxn_type IN (${trxnTypes
      .map((x: any) => `'${x}'`)
      .join(",")})`;
  }

  if (partnerIds.length || groupIds.length) {
    const clauses: string[] = [];

    if (partnerIds.length) {
      clauses.push(
        `enriched.partner_id IN (${partnerIds
          .map((x: any) => `'${x}'`)
          .join(",")})`
      );
    }

    if (groupIds.length) {
      clauses.push(
        `enriched.ho_merchant_branch_code IN (${groupIds
          .map((x: any) => `'${x}'`)
          .join(",")})`
      );
    }

    sql += ` AND (${clauses.join(" OR ")})`;
  }

  sql += ` ORDER BY enriched.trxn_date`;

  return sql;
}
