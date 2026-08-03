'use strict';

/**
 * exportDataset.js
 *
 * Exports historical mining entries from PostgreSQL into a CSV file
 * ready for machine learning training.
 *
 * Output: backend/ml/dataset.csv
 *
 * Usage:
 *   node backend/scripts/exportDataset.js
 */

const { Pool } = require('pg');
const fs   = require('fs');
const path = require('path');

const pool = new Pool({
  user:     'postgres',
  host:     'localhost',
  database: 'sudhar',
  password: 'sudhar123',
  port:     5432,
});

const OUTPUT_DIR  = path.join(__dirname, '..', 'ml');
const OUTPUT_FILE = path.join(OUTPUT_DIR, 'dataset.csv');

const CSV_HEADER = 'entry_date,mine_id,coal_extracted_tons,diesel_used_liters,electricity_kwh,calculated_footprint_tco2e';

async function main() {
  // Ensure output directory exists
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const { rows } = await pool.query(`
    SELECT
      entry_date::date::text          AS entry_date,
      mine_id,
      coal_extracted_tons::float      AS coal_extracted_tons,
      diesel_used_liters::float       AS diesel_used_liters,
      electricity_kwh::float          AS electricity_kwh,
      calculated_footprint_tco2e::float AS calculated_footprint_tco2e
    FROM entries
    ORDER BY mine_id ASC, entry_date ASC
  `);

  const lines = [CSV_HEADER];
  for (const row of rows) {
    lines.push(
      [
        row.entry_date,
        row.mine_id,
        row.coal_extracted_tons,
        row.diesel_used_liters,
        row.electricity_kwh,
        row.calculated_footprint_tco2e,
      ].join(',')
    );
  }

  fs.writeFileSync(OUTPUT_FILE, lines.join('\n') + '\n', 'utf8');

  console.log('Dataset exported successfully.');
  console.log(`Rows exported: ${rows.length}`);
  console.log(`Location: backend/ml/dataset.csv`);

  await pool.end();
}

main().catch(err => {
  console.error('Export failed:', err.message);
  pool.end();
  process.exit(1);
});
