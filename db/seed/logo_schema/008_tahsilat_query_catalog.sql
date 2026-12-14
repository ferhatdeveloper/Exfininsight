-- Mind TAHSİLAT RAPORU → Exfin query catalog (logo-109)
-- Placeholders: {FirmNo}/{Period}. Runtime: MSSQL pool only. TRY etiketi yok.
INSERT INTO logo_query_catalog (id, code, name, category, subcategory, table_name, description_tr, sql_template, parameters) VALUES
  ('logo-109', 'L_MIND_TAHSILAT', 'Tahsilat Raporu (Mind)', 'Finans', 'Mind Insight', 'LG_CLFLINE',
   'Mind TAHSİLAT RAPORU — müşteri / plasiyer+lokasyon / günlük; IQD+USD',
   $sql$-- see pool_tahsilat_raporu.yaml logo-109$sql$,
   '["firm_no","period","date_from","date_to"]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
  code = EXCLUDED.code,
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  subcategory = EXCLUDED.subcategory,
  table_name = EXCLUDED.table_name,
  description_tr = EXCLUDED.description_tr,
  sql_template = EXCLUDED.sql_template,
  parameters = EXCLUDED.parameters;
