'use strict';

/**
 * generateHistoricalData.js
 *
 * Generates realistic historical mining entries for the last 30 days.
 * Purpose: seed training data for future ML models.
 *
 * Worker strategy
 * ───────────────
 * entries.worker_id is a FK → workers.worker_id (RESTRICT), so only real
 * worker_id integers can be stored.  For mines that have no registered
 * workers the script builds 2–5 "virtual slots" by cycling through ALL
 * real worker_ids in the database.  The mine_id on every entry is always
 * the correct mine — only the worker_id acts as a FK placeholder.
 * Real workers, authentication, and the dashboard are untouched.
 *
 * Safe to run multiple times — duplicate (mine_id, worker_id, entry_date)
 * rows are skipped.
 *
 * Usage:
 *   node backend/scripts/generateHistoricalData.js
 */

const { Pool } = require('pg');

// ── DB connection (mirrors backend/db.js) ────────────────────────────────────
const pool = new Pool({
  user:     'postgres',
  host:     'localhost',
  database: 'sudhar',
  password: 'sudhar123',
  port:     5432,
});

// ── Mine size classification → daily coal baseline (tons) ────────────────────
const MINE_SIZE_BASELINES = {
  'M001': { size: 'VeryLarge', min: 15000, max: 22000 }, // Jharia
  'M002': { size: 'Large',     min: 10000, max: 15000 }, // Korba
  'M003': { size: 'Large',     min: 10000, max: 15000 }, // Singrauli
  'M004': { size: 'VeryLarge', min: 15000, max: 22000 }, // Raniganj
  'M005': { size: 'Medium',    min:  5000, max: 10000 }, // Talcher
  'M006': { size: 'Medium',    min:  5000, max: 10000 }, // Singareni
  'M007': { size: 'Small',     min:  2000, max:  5000 }, // Neyveli
  'M008': { size: 'Medium',    min:  5000, max: 10000 }, // Ib Valley
  'M009': { size: 'Small',     min:  2000, max:  5000 }, // Rajmahal
  'M010': { size: 'Large',     min: 10000, max: 15000 }, // North Karanpura
  'M011': { size: 'Large',     min: 10000, max: 15000 }, // Hasdeo Arand
  'M012': { size: 'Medium',    min:  5000, max: 10000 }, // Godavari Valley
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Uniform random float in [min, max] */
function rand(min, max) {
  return min + Math.random() * (max - min);
}

/** Round to N decimal places */
function roundTo(value, digits = 2) {
  return Number(value.toFixed(digits));
}

/**
 * Carbon footprint formula — EXACT copy from backend/server.js
 *   coalCO2   = (coal   / 1_000_000) * 1.83
 *   dieselCO2 = (diesel * 2.68)      / 1000
 *   elecCO2   = (elec   * 0.82)      / 1000
 */
function calcFootprint(coal, diesel, elec) {
  const coalCO2   = (coal   / 1_000_000) * 1.83;
  const dieselCO2 = (diesel * 2.68) / 1000;
  const elecCO2   = (elec   * 0.82) / 1000;
  return Math.round((coalCO2 + dieselCO2 + elecCO2) * 100) / 100;
}

/** Build an array of ISO date strings for the last N days (oldest → newest) */
function buildDateRange(days) {
  const dates = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

/** Pick a random element from an array */
function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Build the worker-id pool for one mine.
 *
 * Priority:
 *   1. Real workers registered to this mine  → use them directly.
 *   2. No real workers for this mine         → synthesise 2–5 virtual slots
 *      by cycling through ALL real worker_ids in the DB.  The FK is always
 *      satisfied; mine_id on the entry row is still the correct mine.
 *
 * "Virtual slots" are deterministic: mine number (1-based index) seeds
 * which real worker_ids are picked, so re-runs produce the same mapping.
 */
function resolveWorkerPool(mineId, workersByMine, allWorkerIds, mineIndex) {
  const real = workersByMine[mineId];
  if (real && real.length > 0) return { pool: real, isVirtual: false };

  // 2–5 virtual slots, count is deterministic per mine
  const slotCount = 2 + (mineIndex % 4);          // gives 2, 3, 4, or 5
  const slots = [];
  for (let i = 0; i < slotCount; i++) {
    slots.push(allWorkerIds[(mineIndex * slotCount + i) % allWorkerIds.length]);
  }
  return { pool: slots, isVirtual: true };
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const startTime = Date.now();

  // 1. Load all mines from DB
  const minesResult = await pool.query(
    'SELECT mine_id FROM mines ORDER BY mine_id'
  );
  const mineIds = minesResult.rows.map(r => r.mine_id);

  if (mineIds.length === 0) {
    console.log('No mines found in the database. Exiting.');
    await pool.end();
    return;
  }

  // 2. Load ALL real worker_ids (needed as FK-safe placeholders)
  const workersResult = await pool.query(
    'SELECT worker_id, mine_id FROM workers ORDER BY mine_id, worker_id'
  );

  if (workersResult.rows.length === 0) {
    console.error('No workers exist in the database at all.');
    console.error('Run seedWorkers.js first, then re-run this script.');
    await pool.end();
    process.exit(1);
  }

  // Group by mine for real-worker lookup
  const workersByMine = {};
  for (const row of workersResult.rows) {
    if (!workersByMine[row.mine_id]) workersByMine[row.mine_id] = [];
    workersByMine[row.mine_id].push(row.worker_id);
  }

  // Flat list of every real worker_id — used as FK placeholders for mines
  // that have no registered workers
  const allWorkerIds = workersResult.rows.map(r => r.worker_id);

  // 3. Build date range: last 30 days
  const dates = buildDateRange(30);

  let generated = 0;
  let skipped   = 0;
  let inserted  = 0;

  // 4. For each mine × each day → generate one entry
  for (let mineIndex = 0; mineIndex < mineIds.length; mineIndex++) {
    const mineId = mineIds[mineIndex];
    const { pool: workerPool, isVirtual } = resolveWorkerPool(
      mineId, workersByMine, allWorkerIds, mineIndex
    );

    if (isVirtual) {
      console.log(
        `  Mine ${mineId}: no real workers — using ${workerPool.length} virtual FK slots ` +
        `[worker_ids: ${workerPool.join(', ')}]`
      );
    }

    // Determine baseline for this mine (fall back to Medium if not in map)
    const baseline = MINE_SIZE_BASELINES[mineId] || { min: 5000, max: 10000 };

    // Fixed per-mine baseline, ±8% variation applied per day
    const mineBaseline = rand(baseline.min, baseline.max);

    for (const date of dates) {
      generated++;

      // 2% skip to simulate missing days
      if (Math.random() < 0.02) {
        skipped++;
        continue;
      }

      const workerId = pickRandom(workerPool);

      // Duplicate check: (mine_id, worker_id, entry_date)
      const dupCheck = await pool.query(
        'SELECT 1 FROM entries WHERE mine_id = $1 AND worker_id = $2 AND entry_date = $3',
        [mineId, workerId, date]
      );
      if (dupCheck.rows.length > 0) {
        skipped++;
        continue;
      }

      // Daily ±8% variation on the mine baseline
      const variation = rand(0.92, 1.08);
      const coal      = roundTo(mineBaseline * variation, 2);

      // Diesel: 0.25–0.40 L per ton of coal
      const diesel    = roundTo(coal * rand(0.25, 0.40), 2);

      // Electricity: 0.7–1.2 kWh per ton of coal
      const elec      = roundTo(coal * rand(0.7, 1.2), 2);

      const footprint = calcFootprint(coal, diesel, elec);

      await pool.query(
        `INSERT INTO entries
           (worker_id, mine_id, entry_date,
            coal_extracted_tons, diesel_used_liters,
            electricity_kwh, calculated_footprint_tco2e)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [workerId, mineId, date, coal, diesel, elec, footprint]
      );

      inserted++;

      // Print first inserted row as example
      if (inserted === 1) {
        console.log('\n── Example generated row ──────────────────────────────');
        console.log({
          mine_id:                    mineId,
          worker_id:                  workerId,
          entry_date:                 date,
          coal_extracted_tons:        coal,
          diesel_used_liters:         diesel,
          electricity_kwh:            elec,
          calculated_footprint_tco2e: footprint,
        });
        console.log('───────────────────────────────────────────────────────\n');
      }
    }
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);

  console.log('═══════════════════════════════════════════════════════');
  console.log('  SUDHAR — Historical Data Generator (30-day seed)');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`  Generated Records : ${generated}`);
  console.log(`  Skipped Records   : ${skipped}`);
  console.log(`  Inserted Records  : ${inserted}`);
  console.log(`  Execution Time    : ${elapsed}s`);
  console.log('═══════════════════════════════════════════════════════');

  await pool.end();
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  pool.end();
  process.exit(1);
});
