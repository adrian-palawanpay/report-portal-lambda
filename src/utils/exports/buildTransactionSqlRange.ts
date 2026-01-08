export function buildTransactionSqlForRange(context: any): string {
  const {
    partnerIds = [],
    groupIds = [],
    trxnTypes = [],
    fieldDefinitions = [],
    dateFrom,
    dateTo,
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
    const defaultCols = [
      "trxn_no",
      "trxn_date",
      "trxn_currency_code",
      "trxn_amount",
      "drcr",
      "trxn_type",
      "service_type",
      "partner_id",
      "ho_merchant_branch_code",
      "cif_no",
      "ho_merchant_description",
      "account_no",
      "account_type",
      "memo",
      "reference",
      "response",
      "provider",
      "variant_code",
      "gate_variant_name",
      "biller_code",
      "biller_label",
      "biller_aggregator_id",
      "custom_ref_no",
      "external_reference_id",
      "account_name_1",
      "account_name_2",
      "account_name_3",
      "amount_1",
      "amount_2",
      "branch",
      "contact_number",
      "payment_type",
      "loan_type",
      "others_1",
      "others_2",
      "others_3",
      "ref_no_1",
      "ref_no_2",
    ];

    for (const col of defaultCols) {
      selectEnriched.push(`enriched.${col}`);
    }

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

  sql += `   
    WHERE enriched.trxn_date >= '${dateFrom} 00:00:00'
      AND enriched.trxn_date <  '${dateTo} 00:00:00'::timestamp + INTERVAL '1 day'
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
