require("dotenv").config();
const path = require("path");
const { spawn } = require("child_process");
const pool = require("./db");
// pool.query("SELECT current_database()", (err, result) => {
//   if (err) {
//     console.error("Database Error:", err.message);
//     return;
//   }

//   console.log("DATABASE :", result.rows[0].current_database);
// });
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// ── Coal Mines (static master data: identity, geography, risk classification) ──
const coalMines = [
  { id: 'M001', name: 'Jharia Coalfield', region: 'Dhanbad, Jharkhand', lat: 23.75, lng: 86.42, state: 'Jharkhand', methaneRisk: 'High' },
  { id: 'M002', name: 'Korba Coalfield', region: 'Korba, Chhattisgarh', lat: 22.35, lng: 82.68, state: 'Chhattisgarh', methaneRisk: 'Medium' },
  { id: 'M003', name: 'Singrauli Coalfield', region: 'Singrauli, MP', lat: 24.20, lng: 82.66, state: 'Madhya Pradesh', methaneRisk: 'Medium' },
  { id: 'M004', name: 'Raniganj Coalfield', region: 'Paschim Bardhaman, WB', lat: 23.62, lng: 87.12, state: 'West Bengal', methaneRisk: 'High' },
  { id: 'M005', name: 'Talcher Coalfield', region: 'Angul, Odisha', lat: 20.95, lng: 85.22, state: 'Odisha', methaneRisk: 'Low' },
  { id: 'M006', name: 'Singareni Collieries', region: 'Kothagudem, Telangana', lat: 17.50, lng: 79.60, state: 'Telangana', methaneRisk: 'Medium' },
  { id: 'M007', name: 'Neyveli Lignite Mine', region: 'Cuddalore, Tamil Nadu', lat: 11.60, lng: 79.48, state: 'Tamil Nadu', methaneRisk: 'Low' },
  { id: 'M008', name: 'Ib Valley Coalfield', region: 'Jharsuguda, Odisha', lat: 21.82, lng: 83.92, state: 'Odisha', methaneRisk: 'Medium' },
  { id: 'M009', name: 'Rajmahal Coalfield', region: 'Godda, Jharkhand', lat: 25.02, lng: 87.35, state: 'Jharkhand', methaneRisk: 'Low' },
  { id: 'M010', name: 'North Karanpura', region: 'Ranchi, Jharkhand', lat: 23.85, lng: 85.20, state: 'Jharkhand', methaneRisk: 'High' },
  { id: 'M011', name: 'Hasdeo Arand', region: 'Surguja, Chhattisgarh', lat: 22.80, lng: 82.80, state: 'Chhattisgarh', methaneRisk: 'High' },
  { id: 'M012', name: 'Godavari Valley', region: 'Adilabad, Telangana', lat: 18.80, lng: 79.45, state: 'Telangana', methaneRisk: 'Medium' },
];

// ── Carbon calculation ──
function roundTo(value, digits = 2) {
  return Number(value.toFixed(digits));
}

function parseEntryDate(dateString) {
  const parsed = new Date(`${dateString}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const VALID_FOOTPRINT_SQL = "NULLIF(calculated_footprint_tco2e, 'NaN'::double precision)";

function formatShortLabel(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTimelineDays(timeline = 'last_month') {
  return timeline === 'last_week' ? 7 : 30;
}

function getTimelineStart(timeline = 'last_month', anchorDate = new Date()) {
  const days = getTimelineDays(timeline);
  const end = new Date(anchorDate);
  end.setHours(23, 59, 59, 999);

  const start = new Date(end);
  start.setDate(end.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  return start;
}

/**
 * Resolve the effective [startDateSql, endDateSql] window for a timeline.
 * Falls back to anchoring at MAX(entry_date) when no entries exist in the
 * current calendar window (e.g. viewing historical datasets).
 */
async function resolveTimelineWindow(timeline = 'last_month') {
  const now = new Date();
  const todaySql = now.toISOString().slice(0, 10);

  if (timeline === 'all') {
    const rangeResult = await pool.query(
      'SELECT MIN(entry_date)::text AS min_date, MAX(entry_date)::text AS max_date FROM entries'
    );
    const { min_date: minDate, max_date: maxDate } = rangeResult.rows[0] || {};
    const startDate = minDate ? (parseEntryDate(minDate) || now) : now;
    const anchorDate = maxDate ? (parseEntryDate(maxDate) || now) : now;
    return {
      startDate,
      anchorDate,
      startDateSql: minDate || todaySql,
      endDateSql: maxDate || todaySql,
      label: 'All Time',
    };
  }

  const recentStartSql = getTimelineStart(timeline, now).toISOString().slice(0, 10);
  const checkResult = await pool.query(
    `SELECT
      MAX(entry_date)::text AS max_date,
      COUNT(*) FILTER (WHERE entry_date >= $1)::int AS recent_count
    FROM entries`,
    [recentStartSql]
  );

  const { max_date: maxDate, recent_count: recentCount } = checkResult.rows[0] || {};
  const anchorDate = (recentCount > 0 || !maxDate)
    ? now
    : (parseEntryDate(maxDate) || now);

  const startDate = getTimelineStart(timeline, anchorDate);
  const label = timeline === 'last_week' ? 'Last 7 Days' : 'Last 30 Days';

  return {
    startDate,
    anchorDate,
    startDateSql: startDate.toISOString().slice(0, 10),
    endDateSql: anchorDate.toISOString().slice(0, 10),
    label,
  };
}

function buildTimelineBuckets(dailyEntries = [], timeline = 'last_month', anchorDate = new Date(), windowStart = null) {
  const bucketCount = 7;
  const endAnchor = new Date(anchorDate);
  endAnchor.setHours(0, 0, 0, 0);

  let totalDays = getTimelineDays(timeline);
  if (timeline === 'all' && windowStart) {
    const startAnchor = new Date(windowStart);
    startAnchor.setHours(0, 0, 0, 0);
    totalDays = Math.max(7, Math.ceil((endAnchor - startAnchor) / 86_400_000) + 1);
  }

  const stepDays = timeline === 'last_week' ? 1 : Math.max(1, Math.ceil(totalDays / bucketCount));

  const buckets = Array.from({ length: bucketCount }, (_, idx) => {
    const daysBack = (bucketCount - 1 - idx) * stepDays;
    const start = new Date(endAnchor);
    start.setDate(endAnchor.getDate() - daysBack);

    const end = new Date(start);
    end.setDate(start.getDate() + stepDays - 1);
    end.setHours(23, 59, 59, 999);

    return {
      time: formatShortLabel(start),
      start,
      end,
      actualCO2: 0,
    };
  });

  dailyEntries.forEach(entry => {
    const entryDate = parseEntryDate(entry.date);
    if (!entryDate) return;

    const bucket = buckets.find(item => entryDate >= item.start && entryDate <= item.end);
    if (bucket) {
      bucket.actualCO2 += Number(entry.actualCO2 || 0);
    }
  });

  let previousPrediction = 0;
  return buckets.map((bucket, idx) => {
    const previousActuals = buckets
      .slice(Math.max(0, idx - 2), idx + 1)
      .map(item => item.actualCO2)
      .filter(value => value > 0);

    const baseline = previousActuals.length > 0
      ? previousActuals.reduce((sum, value) => sum + value, 0) / previousActuals.length
      : previousPrediction;

    const predictedCO2 = roundTo(baseline * 0.98, 2);
    previousPrediction = predictedCO2;

    return {
      time: bucket.time,
      actualCO2: roundTo(bucket.actualCO2, 2),
      predictedCO2,
    };
  });
}

function calculatePredictionFromTrend(trendData = []) {
  const recentActuals = trendData
    .map(item => Number(item.actualCO2 || 0))
    .filter(value => value > 0)
    .slice(-7);

  if (recentActuals.length === 0) {
    return 0;
  }

  const average = recentActuals.reduce((sum, value) => sum + value, 0) / recentActuals.length;
  return roundTo(average * 0.98, 2);
}

// ── Auth routes ──
app.post('/api/register', async (req, res) => {
  try {
    const profile = req.body;

    const workerCheck = await pool.query(
      "SELECT worker_id FROM workers WHERE email = $1",
      [profile.personalEmail]
    );

    const officialCheck = await pool.query(
      "SELECT official_id FROM officials WHERE email = $1",
      [profile.personalEmail]
    );

    if (workerCheck.rows.length || officialCheck.rows.length) {
      return res.status(409).json({
        error: "Email already registered",
      });
    }

    if (profile.role === "worker") {

      await pool.query(
        `INSERT INTO workers (
          employee_id,
          full_name,
          email,
          password,
          job_title,
          department,
          employment_type,
          mine_id,
          dob,
          gender,
          phone,
          home_address
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          profile.employeeId,
          profile.fullName,
          profile.personalEmail,
          profile.password,
          profile.jobTitle,
          profile.dept,
          profile.empType,
          profile.mineId,
          profile.dob,
          profile.gender,
          profile.phone,
          profile.homeAddress,
        ]
      );

    } else {

      await pool.query(
        `INSERT INTO officials (
          official_code,
          full_name,
          email,
          password,
          designation,
          ministry,
          phone,
          assigned_mine_id
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          profile.officialId,
          profile.fullName,
          profile.personalEmail,
          profile.password,
          profile.designation,
          profile.ministry,
          profile.phone,
          profile.assignedMineId,
        ]
      );

    }

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      error: err.message
    });

  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { personalEmail, password } = req.body;

    // Check officials first
    let result = await pool.query(
      "SELECT * FROM officials WHERE email = $1 AND password = $2",
      [personalEmail, password]
    );

    if (result.rows.length > 0) {
      const row = result.rows[0];
      const assignedMine = coalMines.find(mine => mine.id === row.assigned_mine_id);

      return res.json({
        success: true,
        role: "official",
        profile: {
          officialId: row.official_code,
          fullName: row.full_name,
          personalEmail: row.email,
          designation: row.designation,
          ministry: row.ministry,
          phone: row.phone,
          assignedMineId: row.assigned_mine_id,
          assignedMineName: assignedMine ? assignedMine.name : row.assigned_mine_id,
        }
      });
    }

    // Check workers
    result = await pool.query(
      "SELECT * FROM workers WHERE email = $1 AND password = $2",
      [personalEmail, password]
    );

    if (result.rows.length > 0) {
      const row = result.rows[0];

      return res.json({
        success: true,
        role: "worker",
        profile: {
          workerId: row.worker_id,
          employeeId: row.employee_id,
          fullName: row.full_name,
          email: row.email,
          jobTitle: row.job_title,
          department: row.department,
          empType: row.employment_type,
          mineId: row.mine_id,
          phone: row.phone,
          gender: row.gender,
          dob: row.dob,
          homeAddress: row.home_address
        }
      });
    }

    return res.status(401).json({
      error: "Invalid email or password",
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: err.message,
    });
  }
});

// ── Mine analytics ──
app.get('/api/mines', async (req, res) => {
  try {
    const timeline = req.query.timeline || 'last_month';
    const { startDate, anchorDate, startDateSql, endDateSql } = await resolveTimelineWindow(timeline);

    const [totalsResult, dailyResult] = await Promise.all([
      pool.query(
        `SELECT
          mine_id,
          COALESCE(SUM(coal_extracted_tons), 0) AS total_coal_tons,
          COALESCE(SUM(diesel_used_liters), 0) AS total_diesel_liters,
          COALESCE(SUM(electricity_kwh), 0) AS total_electricity_kwh,
          COALESCE(SUM(${VALID_FOOTPRINT_SQL}), 0) AS total_footprint_tco2e
        FROM entries
        WHERE entry_date >= $1 AND entry_date <= $2
        GROUP BY mine_id`,
        [startDateSql, endDateSql]
      ),
      pool.query(
        `SELECT
          mine_id,
          entry_date::text AS entry_date,
          COALESCE(SUM(${VALID_FOOTPRINT_SQL}), 0) AS actual_co2
        FROM entries
        WHERE entry_date >= $1 AND entry_date <= $2
        GROUP BY mine_id, entry_date
        ORDER BY entry_date ASC`,
        [startDateSql, endDateSql]
      )
    ]);

    const totalsByMine = new Map(
      totalsResult.rows.map(row => [
        row.mine_id,
        {
          totalCoalTons: Number(row.total_coal_tons || 0),
          totalDieselLiters: Number(row.total_diesel_liters || 0),
          totalElectricityKWh: Number(row.total_electricity_kwh || 0),
          totalFootprinttCO2e: Number(row.total_footprint_tco2e || 0),
        }
      ])
    );

    const dailyByMine = dailyResult.rows.reduce((acc, row) => {
      if (!acc[row.mine_id]) acc[row.mine_id] = [];
      acc[row.mine_id].push({
        date: row.entry_date,
        actualCO2: Number(row.actual_co2 || 0),
      });
      return acc;
    }, {});

    const mines = coalMines.map(mine => {
      const totals = totalsByMine.get(mine.id) || {
        totalCoalTons: 0,
        totalDieselLiters: 0,
        totalElectricityKWh: 0,
        totalFootprinttCO2e: 0,
      };

      const trendData = buildTimelineBuckets(dailyByMine[mine.id] || [], timeline, anchorDate, startDate);
      const predictedNextMonthtCO2e = calculatePredictionFromTrend(trendData);

      return {
        ...mine,
        actualProductionMT: roundTo(totals.totalCoalTons, 2),
        totalDieselLiters: roundTo(totals.totalDieselLiters, 2),
        totalElectricityKWh: roundTo(totals.totalElectricityKWh, 2),
        currentFootprinttCO2e: roundTo(totals.totalFootprinttCO2e, 2),
        predictedNextMonthtCO2e,
        trendData,
      };
    });

    const minesWithEntries = mines.filter(mine => mine.actualProductionMT > 0 || mine.currentFootprinttCO2e > 0);
    const summarySource = minesWithEntries.length > 0 ? minesWithEntries : mines;
    const totalFootprint = summarySource.reduce((acc, mine) => acc + mine.currentFootprinttCO2e, 0);
    const totalProduction = summarySource.reduce((acc, mine) => acc + mine.actualProductionMT, 0);

    // carbonIntensity = tCO2e per MT of coal — lower is better.
    // Target is a 12.5% reduction from the current intensity, expressed as a percentage string.
    // When there is no production data yet, fall back to the policy default of 12.5%.
    let carbonReductionTarget = '12.5%';
    if (totalProduction > 0 && totalFootprint > 0) {
      const currentIntensity = totalFootprint / totalProduction;
      const targetIntensity = currentIntensity * (1 - 0.125);
      carbonReductionTarget = `${roundTo(targetIntensity, 4)} tCO2e/MT`;
    }

    res.json({
      summary: {
        totalMines: minesWithEntries.length > 0 ? minesWithEntries.length : 0,
        totalProductionMT: roundTo(totalProduction, 2),
        totalFootprinttCO2e: roundTo(totalFootprint, 2),
        carbonReductionTarget,
      },
      mines,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── Mine list (for dropdowns) ──
app.get('/api/mines/list', (req, res) => {
  res.json({ mines: coalMines.map(m => ({ id: m.id, name: m.name })) });
});

// ── Dashboard summary ──
app.get('/api/dashboard/summary', async (req, res) => {
  try {
    const [summaryResult, mineWiseResult, dailyResult] = await Promise.all([
      pool.query(
        `SELECT
          COUNT(*)                                      AS total_entries,
          COALESCE(SUM(${VALID_FOOTPRINT_SQL}), 0)      AS total_carbon,
          COALESCE(AVG(${VALID_FOOTPRINT_SQL}), 0)      AS average_carbon,
          COALESCE(MAX(${VALID_FOOTPRINT_SQL}), 0)      AS highest_carbon,
          COALESCE(MIN(${VALID_FOOTPRINT_SQL}), 0)      AS lowest_carbon,
          COALESCE(SUM(coal_extracted_tons), 0)         AS total_coal_tons,
          COALESCE(SUM(diesel_used_liters), 0)          AS total_diesel_liters,
          COALESCE(SUM(electricity_kwh), 0)             AS total_electricity_kwh
        FROM entries`
      ),
      pool.query(
        `SELECT
          mine_id,
          COUNT(*)                                      AS entries,
          COALESCE(SUM(${VALID_FOOTPRINT_SQL}), 0)      AS total_carbon,
          COALESCE(AVG(${VALID_FOOTPRINT_SQL}), 0)      AS average_carbon
        FROM entries
        GROUP BY mine_id`
      ),
      pool.query(
        `SELECT
          entry_date::text                              AS date,
          COALESCE(SUM(${VALID_FOOTPRINT_SQL}), 0)      AS carbon
        FROM entries
        GROUP BY entry_date
        ORDER BY entry_date ASC`
      ),
    ]);

    const s = summaryResult.rows[0];

    const mineWiseTotals = mineWiseResult.rows.map(row => {
      const mine = coalMines.find(m => m.id === row.mine_id);
      return {
        mineId: row.mine_id,
        mineName: mine ? mine.name : row.mine_id,
        entries: Number(row.entries),
        totalCarbon: roundTo(Number(row.total_carbon || 0), 2),
        averageCarbon: roundTo(Number(row.average_carbon || 0), 2),
      };
    });

    res.json({
      summary: {
        totalEntries: Number(s.total_entries),
        totalCarbon: roundTo(Number(s.total_carbon || 0), 2),
        averageCarbon: roundTo(Number(s.average_carbon || 0), 2),
        highestCarbon: roundTo(Number(s.highest_carbon || 0), 2),
        lowestCarbon: roundTo(Number(s.lowest_carbon || 0), 2),
      },
      sourceTotals: {
        totalCoalTons: roundTo(Number(s.total_coal_tons || 0), 2),
        totalDieselLiters: roundTo(Number(s.total_diesel_liters || 0), 2),
        totalElectricityKWh: roundTo(Number(s.total_electricity_kwh || 0), 2),
      },
      mineWiseTotals,
      dailyTrend: dailyResult.rows.map(row => ({
        date: row.date,
        carbon: roundTo(Number(row.carbon || 0), 2),
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── Dashboard anomalies ──
app.get('/api/dashboard/anomalies', async (req, res) => {
  try {
    const [statsResult, latestResult] = await Promise.all([
      pool.query(
        `SELECT
          mine_id,
          AVG(${VALID_FOOTPRINT_SQL})         AS mean_footprint,
          STDDEV_POP(${VALID_FOOTPRINT_SQL})  AS stddev_footprint
        FROM entries
        GROUP BY mine_id`
      ),
      pool.query(
        `SELECT DISTINCT ON (mine_id)
          mine_id,
          ${VALID_FOOTPRINT_SQL} AS current_footprint
        FROM entries
        WHERE ${VALID_FOOTPRINT_SQL} IS NOT NULL
        ORDER BY mine_id, entry_date DESC, entry_id DESC`
      ),
    ]);

    const statsMap = new Map(
      statsResult.rows.map(row => [
        row.mine_id,
        {
          mean: Number(row.mean_footprint),
          stddev: Number(row.stddev_footprint),
        },
      ])
    );

    const anomalies = [];

    for (const row of latestResult.rows) {
      const stats = statsMap.get(row.mine_id);
      const current = Number(row.current_footprint);
      if (!stats || !Number.isFinite(stats.mean) || !Number.isFinite(stats.stddev) || stats.stddev === 0 || !Number.isFinite(current)) continue;
      const zScore = (current - stats.mean) / stats.stddev;
      const absZ = Math.abs(zScore);

      if (absZ < 2) continue;

      const severity = absZ > 3 ? 'High' : 'Medium';
      const mine = coalMines.find(m => m.id === row.mine_id);

      anomalies.push({
        mineId: row.mine_id,
        mineName: mine ? mine.name : row.mine_id,
        currentFootprint: roundTo(current, 4),
        averageFootprint: roundTo(stats.mean, 4),
        zScore: roundTo(zScore, 4),
        severity,
      });
    }

    res.json({ anomalies });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── Entries ──
app.get('/api/entries', async (req, res) => {
  try {
    const { mineId } = req.query;
    const params = [];
    let whereClause = '';

    if (mineId) {
      params.push(mineId);
      whereClause = 'WHERE e.mine_id = $1';
    }

    const result = await pool.query(
      `SELECT
        e.entry_id,
        e.mine_id,
        e.entry_date,
        e.coal_extracted_tons,
        e.diesel_used_liters,
        e.electricity_kwh,
        e.calculated_footprint_tco2e,
        w.employee_id,
        w.full_name
      FROM entries e
      LEFT JOIN workers w ON e.worker_id = w.worker_id
      ${whereClause}
      ORDER BY e.entry_date DESC, e.entry_id DESC`,
      params
    );

    const entries = result.rows.map(row => {
      const mine = coalMines.find(item => item.id === row.mine_id);

      return {
        id: row.entry_id,
        mineId: row.mine_id,
        mineName: mine ? mine.name : row.mine_id,
        coalExtractedTons: Number(row.coal_extracted_tons),
        dieselUsedLiters: Number(row.diesel_used_liters),
        electricityKWh: Number(row.electricity_kwh),
        calculatedFootprinttCO2e: Number(row.calculated_footprint_tco2e),
        date: row.entry_date,
        submittedBy: row.full_name || 'Worker',
        employeeId: row.employee_id || '',
      };
    });

    res.json({ entries });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── Validation helper ──
function validationError(res, field, message) {
  return res.status(400).json({ success: false, field, message });
}

function predictFootprint(coal, diesel, electricity) {
  return new Promise((resolve, reject) => {

    const pythonScript = path.join(__dirname, "ml", "predict.py");

    const python = spawn(
      "python",
      [
        pythonScript,
        String(coal),
        String(diesel),
        String(electricity),
      ]
    );

    let result = "";
    let error = "";

    python.stdout.on("data", (data) => {
      result += data.toString();
    });

    python.stderr.on("data", (data) => {
      error += data.toString();
    });

    python.on("close", (code) => {



      if (code !== 0) {
        return reject(error);
      }

      const prediction = Number(result.trim());


      resolve(prediction);
    });

  });
}


console.log("ENTRY ROUTE LOADED");
app.post('/api/entry', async (req, res) => {
  try {
    console.log("ENTRY API HIT");
    console.log(req.body);

    // ── 1. Extract & trim strings ──
    const mineId = typeof req.body.mineId === 'string' ? req.body.mineId.trim() : req.body.mineId;
    const employeeId = typeof req.body.employeeId === 'string' ? req.body.employeeId.trim() : req.body.employeeId;
    const date = typeof req.body.date === 'string' ? req.body.date.trim() : req.body.date;
    const coalExtractedTons = req.body.coalExtractedTons;
    const dieselUsedLiters = req.body.dieselUsedLiters;
    const electricityKWh = req.body.electricityKWh;

    // ── 2. Required field presence ──
    if (!mineId) return validationError(res, 'mineId', 'Mine ID is required.');
    if (!employeeId) return validationError(res, 'employeeId', 'Employee ID is required.');
    if (!date) return validationError(res, 'date', 'Entry date is required.');
    if (coalExtractedTons === undefined || coalExtractedTons === null || coalExtractedTons === '')
      return validationError(res, 'coalExtractedTons', 'Coal extracted is required.');
    if (dieselUsedLiters === undefined || dieselUsedLiters === null || dieselUsedLiters === '')
      return validationError(res, 'dieselUsedLiters', 'Diesel used is required.');
    if (electricityKWh === undefined || electricityKWh === null || electricityKWh === '')
      return validationError(res, 'electricityKWh', 'Electricity consumption is required.');

    // ── 3. Numeric checks ──
    const coal = Number(coalExtractedTons);
    const diesel = Number(dieselUsedLiters);
    const elec = Number(electricityKWh);

    if (isNaN(coal)) return validationError(res, 'coalExtractedTons', 'Coal extracted must be a number.');
    if (isNaN(diesel)) return validationError(res, 'dieselUsedLiters', 'Diesel used must be a number.');
    if (isNaN(elec)) return validationError(res, 'electricityKWh', 'Electricity consumption must be a number.');

    // ── 4. Non-negative checks ──
    if (coal < 0) return validationError(res, 'coalExtractedTons', 'Coal extracted cannot be negative.');
    if (diesel < 0) return validationError(res, 'dieselUsedLiters', 'Diesel consumption cannot be negative.');
    if (elec < 0) return validationError(res, 'electricityKWh', 'Electricity consumption cannot be negative.');

    // ── 5. Maximum realistic limits ──
    if (coal > 5_000_000) return validationError(res, 'coalExtractedTons', 'Coal extracted exceeds maximum allowed value (5,000,000 T/day).');
    if (diesel > 5_000_000) return validationError(res, 'dieselUsedLiters', 'Diesel used exceeds maximum allowed value (5,000,000 L/day).');
    if (elec > 100_000_000) return validationError(res, 'electricityKWh', 'Electricity consumption exceeds maximum allowed value (100,000,000 kWh/day).');

    // ── 6. Date validation ──
    const parsedDate = new Date(`${date}T00:00:00`);
    if (isNaN(parsedDate.getTime())) return validationError(res, 'date', 'Entry date is not a valid date.');
    const today = new Date(); today.setHours(23, 59, 59, 999);
    if (parsedDate > today) return validationError(res, 'date', 'Entry date cannot be in the future.');

    // ── 7. Mine ID must exist in master list ──
    const validMine = coalMines.find(m => m.id === mineId);
    if (!validMine) return validationError(res, 'mineId', `Mine ID '${mineId}' does not exist.`);

    // ── 8. Worker must exist ──
    const workerResult = await pool.query(
      'SELECT worker_id, mine_id FROM workers WHERE employee_id = $1',
      [employeeId]
    );
    if (workerResult.rows.length === 0)
      return validationError(res, 'employeeId', `No worker found with Employee ID '${employeeId}'.`);

    const worker = workerResult.rows[0];
    const workerId = worker.worker_id;

    // ── 9. Worker-Mine mapping ──
    if (worker.mine_id !== mineId)
      return validationError(res, 'mineId',
        `Worker '${employeeId}' is assigned to mine '${worker.mine_id}' and cannot submit entries for mine '${mineId}'.`);

    // ── 10. Duplicate daily entry check ──
    const dupCheck = await pool.query(
      'SELECT entry_id FROM entries WHERE worker_id = $1 AND mine_id = $2 AND entry_date = $3',
      [workerId, mineId, date]
    );
    if (dupCheck.rows.length > 0)
      return validationError(res, 'date',
        `An entry for mine '${mineId}' on '${date}' has already been submitted by this worker.`);

    // ── Predict footprint using ML model (with IPCC fallback if ML returns NaN/fails) ──
    let totalCalculatedFootprint;
    try {
      const mlPrediction = await predictFootprint(coal, diesel, elec);
      if (Number.isFinite(mlPrediction)) {
        totalCalculatedFootprint = mlPrediction;
      }
    } catch (mlErr) {
      console.warn("ML prediction unavailable, falling back to IPCC factors:", mlErr);
    }
    if (!Number.isFinite(totalCalculatedFootprint)) {
      const coalCO2 = (coal / 1_000_000) * 1.83;
      const dieselCO2 = (diesel * 2.68) / 1000;
      const elecCO2 = (elec * 0.82) / 1000;
      totalCalculatedFootprint = roundTo(coalCO2 + dieselCO2 + elecCO2, 2);
    }
    console.log("Predicted Carbon Footprint:", totalCalculatedFootprint);


    // ── Save to PostgreSQL ──
    await pool.query(
      `INSERT INTO entries
        (worker_id, mine_id, entry_date, coal_extracted_tons,
         diesel_used_liters, electricity_kwh, calculated_footprint_tco2e)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [workerId, mineId, date, coal, diesel, elec, totalCalculatedFootprint]
    );

    res.json({
      success: true,
      entryRecord: { calculatedFootprinttCO2e: totalCalculatedFootprint }
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, field: null, message: err.message });
  }
});

// ── Reporting helpers ──
const PDFDocument = require('pdfkit');

function safeParseNum(val) {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function recoverRowFootprint(row) {
  const coal = safeParseNum(row.coal_extracted_tons);
  const diesel = safeParseNum(row.diesel_used_liters);
  const elec = safeParseNum(row.electricity_kwh);
  const storedFootprint = safeParseNum(row.calculated_footprint_tco2e);

  if (storedFootprint !== null) {
    return { coal, diesel, elec, footprint: storedFootprint };
  }

  // If stored footprint is missing or NaN, attempt recovery using IPCC factors
  if (coal !== null || diesel !== null || elec !== null) {
    const coalCO2 = (coal || 0) / 1_000_000 * 1.83;
    const dieselCO2 = (diesel || 0) * 2.68 / 1000;
    const elecCO2 = (elec || 0) * 0.82 / 1000;
    const computed = roundTo(coalCO2 + dieselCO2 + elecCO2, 2);
    return { coal, diesel, elec, footprint: computed };
  }

  return { coal, diesel, elec, footprint: null };
}

function formatReportNum(val, decimals = 2, unit = '', fallback = 'N/A') {
  const n = safeParseNum(val);
  if (n === null) return fallback;
  const formatted = n.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return unit ? `${formatted} ${unit}` : formatted;
}

function formatReportInt(val, fallback = 'N/A') {
  const n = safeParseNum(val);
  if (n === null) return fallback;
  return n.toLocaleString('en-IN');
}

async function buildReportQuery(mineId, timeline, startDate, endDate) {
  const conditions = [];
  const params = [];

  if (mineId) {
    params.push(mineId);
    conditions.push(`e.mine_id = $${params.length}`);
  }

  let timeLabel;
  if (startDate && endDate) {
    params.push(startDate);
    conditions.push(`e.entry_date >= $${params.length}`);
    params.push(endDate);
    conditions.push(`e.entry_date <= $${params.length}`);
    timeLabel = `${startDate} to ${endDate}`;
  } else {
    const resolved = await resolveTimelineWindow(timeline || 'last_month');
    params.push(resolved.startDateSql);
    conditions.push(`e.entry_date >= $${params.length}`);
    params.push(resolved.endDateSql);
    conditions.push(`e.entry_date <= $${params.length}`);
    timeLabel = resolved.label;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      e.entry_id,
      e.mine_id,
      e.entry_date::text AS entry_date,
      e.coal_extracted_tons,
      e.diesel_used_liters,
      e.electricity_kwh,
      e.calculated_footprint_tco2e,
      w.full_name,
      w.employee_id
    FROM entries e
    LEFT JOIN workers w ON e.worker_id = w.worker_id
    ${where}
    ORDER BY e.entry_date DESC, e.entry_id DESC`;
  return { sql, params, timeLabel };
}

function csvEscape(val) {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// ── GET /api/reports/csv ──
app.get('/api/reports/csv', async (req, res) => {
  try {
    const { mineId, timeline, startDate, endDate } = req.query;
    const { sql, params } = await buildReportQuery(mineId, timeline, startDate, endDate);
    const result = await pool.query(sql, params);

    const mineName = mineId ? (coalMines.find(m => m.id === mineId)?.name || mineId) : 'All Mines';
    const filename = `SUDHAR_Report_${mineName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const headers = ['Mine Name', 'Date', 'Coal Extracted (T)', 'Diesel Used (L)',
      'Electricity (kWh)', 'Carbon Footprint (tCO2e)', 'Worker Name', 'Employee ID'];
    res.write(headers.map(csvEscape).join(',') + '\r\n');

    for (const row of result.rows) {
      const mine = coalMines.find(m => m.id === row.mine_id);
      const line = [
        mine ? mine.name : row.mine_id,
        row.entry_date,
        row.coal_extracted_tons,
        row.diesel_used_liters,
        row.electricity_kwh,
        row.calculated_footprint_tco2e,
        row.full_name || 'Unknown',
        row.employee_id || '',
      ].map(csvEscape).join(',');
      res.write(line + '\r\n');
    }

    res.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/reports/pdf ──
app.get('/api/reports/pdf', async (req, res) => {
  try {
    const { mineId, timeline, startDate, endDate } = req.query;
    const { sql, params, timeLabel } = await buildReportQuery(mineId, timeline, startDate, endDate);
    const result = await pool.query(sql, params);

    const mineName = mineId ? (coalMines.find(m => m.id === mineId)?.name || mineId) : 'All Mines';
    const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const filename = `SUDHAR_Report_${mineName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;

    // Process & normalize rows, recovering any NaN footprints
    const processedRows = result.rows.map(row => {
      const rec = recoverRowFootprint(row);
      const mine = coalMines.find(m => m.id === row.mine_id);
      return {
        mineId: row.mine_id,
        mineName: mine ? mine.name : row.mine_id,
        date: row.entry_date || 'N/A',
        coal: rec.coal,
        diesel: rec.diesel,
        elec: rec.elec,
        footprint: rec.footprint,
        workerName: row.full_name || 'Unknown',
        employeeId: row.employee_id || '',
      };
    });

    // Compute summary aggregates safely from valid numbers
    const validCoal = processedRows.map(r => r.coal).filter(v => v !== null);
    const totalCoal = validCoal.length > 0 ? validCoal.reduce((s, v) => s + v, 0) : null;

    const validDiesel = processedRows.map(r => r.diesel).filter(v => v !== null);
    const totalDiesel = validDiesel.length > 0 ? validDiesel.reduce((s, v) => s + v, 0) : null;

    const validFootprints = processedRows.map(r => r.footprint).filter(v => v !== null);
    const totalFootprint = validFootprints.length > 0 ? validFootprints.reduce((s, v) => s + v, 0) : null;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });
    doc.page.margins.bottom = 0;
    doc.pipe(res);

    const W = doc.page.width; // 595.28 pt
    const margin = 50;
    const printW = W - 2 * margin; // 495.28 pt

    // ── Header band ──
    doc.rect(0, 0, W, 90).fill('#0f172a');
    doc.fillColor('#10b981').fontSize(20).font('Helvetica-Bold')
      .text('SUDHAR', 50, 18, { width: printW });
    doc.fillColor('#94a3b8').fontSize(8.5).font('Helvetica')
      .text('Sustainable Utilization of Data for Holistic Assessment and Recommendations', 50, 44, { width: printW });
    doc.fillColor('#64748b').fontSize(7.5)
      .text('Government of India  ·  Ministry of Coal  ·  Carbon Monitoring System', 50, 58, { width: printW });
    doc.fillColor('#10b981').fontSize(7.5)
      .text(`Generated: ${generatedAt} (IST)`, 50, 72, { width: printW });

    doc.y = 108;

    // ── Report title ──
    doc.fillColor('#0f172a').fontSize(15).font('Helvetica-Bold')
      .text('Carbon Emissions Report', margin, doc.y, { width: printW, align: 'center' });
    doc.moveDown(0.3);
    doc.fillColor('#475569').fontSize(9.5).font('Helvetica')
      .text(`Mine: ${mineName}   |   Period: ${timeLabel}`, margin, doc.y, { width: printW, align: 'center' });

    doc.moveDown(1.0);

    // ── Summary cards row (4 cards across printW) ──
    const cardY = doc.y;
    const cardGap = 9;
    const cardW = (printW - (3 * cardGap)) / 4; // ~117pt
    const cardH = 50;

    const cards = [
      { label: 'Total Entries', value: formatReportInt(processedRows.length) },
      { label: 'Coal Extracted (T)', value: formatReportNum(totalCoal, 2) },
      { label: 'Carbon Footprint (tCO2e)', value: formatReportNum(totalFootprint, 2) },
      { label: 'Diesel Used (L)', value: formatReportNum(totalDiesel, 0) },
    ];

    cards.forEach((card, i) => {
      const x = margin + i * (cardW + cardGap);
      doc.roundedRect(x, cardY, cardW, cardH, 5).fillAndStroke('#f8fafc', '#e2e8f0');
      doc.fillColor('#10b981').fontSize(14).font('Helvetica-Bold')
        .text(card.value, x + 4, cardY + 9, { width: cardW - 8, align: 'center' });
      doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
        .text(card.label, x + 4, cardY + 30, { width: cardW - 8, align: 'center' });
    });

    doc.y = cardY + cardH + 18;
    doc.x = margin;

    // ── Table Configuration ──
    const colW = [85, 60, 75, 65, 75, 60, 75]; // Sum = 495pt
    const colAlign = ['left', 'left', 'right', 'right', 'right', 'right', 'left'];
    const headers = ['Mine', 'Date', 'Coal (T)', 'Diesel (L)', 'Elec (kWh)', 'CO2e (t)', 'Worker'];

    const getColX = (colIdx) => {
      let x = margin;
      for (let k = 0; k < colIdx; k++) x += colW[k];
      return x;
    };

    const drawTableHeader = () => {
      const headerY = doc.y;
      const headerH = 22;
      doc.rect(margin, headerY, printW, headerH).fill('#0f172a');

      headers.forEach((h, i) => {
        const x = getColX(i);
        doc.fillColor('#10b981').fontSize(7.5).font('Helvetica-Bold')
          .text(h, x + 4, headerY + 6, { width: colW[i] - 8, align: colAlign[i] });
      });

      doc.y = headerY + headerH + 3;
      doc.x = margin;
    };

    drawTableHeader();

    // ── Table Rows ──
    processedRows.forEach((row, idx) => {
      const cellValues = [
        row.mineName,
        row.date,
        formatReportNum(row.coal, 2, '', 'N/A'),
        formatReportNum(row.diesel, 0, '', 'N/A'),
        formatReportNum(row.elec, 0, '', 'N/A'),
        formatReportNum(row.footprint, 2, '', 'N/A'),
        row.workerName,
      ];

      // Determine required dynamic height for row using correct font state
      doc.font('Helvetica').fontSize(7);
      const hMine = doc.heightOfString(cellValues[0], { width: colW[0] - 8 });
      const hWorker = doc.heightOfString(cellValues[6], { width: colW[6] - 8 });
      const rowH = Math.max(18, hMine + 6, hWorker + 6);

      // Check for page overflow
      if (doc.y + rowH > doc.page.height - 60) {
        doc.addPage();
        drawTableHeader();
      }

      const rowY = doc.y;
      const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      doc.rect(margin, rowY, printW, rowH).fill(bg);

      cellValues.forEach((cellText, i) => {
        const x = getColX(i);
        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
          .text(cellText, x + 4, rowY + 5, {
            width: colW[i] - 8,
            align: colAlign[i],
            height: rowH - 4,
            ellipsis: true,
          });
      });

      doc.y = rowY + rowH + 1;
      doc.x = margin;
    });

    if (processedRows.length === 0) {
      doc.moveDown(1.5);
      doc.fillColor('#94a3b8').fontSize(9).font('Helvetica')
        .text('No entries found for the selected filters.', margin, doc.y, { width: printW, align: 'center' });
    }

    // ── Multi-page Footers ──
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;

      const footerY = doc.page.height - 40;
      doc.rect(0, footerY, W, 40).fill('#0f172a');
      doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
        .text(
          'Generated by SUDHAR Carbon Monitoring System  ·  Government of India',
          margin, footerY + 14, { align: 'left', width: printW - 100, lineBreak: false }
        );
      doc.fillColor('#94a3b8').fontSize(7.5).font('Helvetica')
        .text(
          `Page ${i + 1} of ${range.count}`,
          margin, footerY + 14, { align: 'right', width: printW, lineBreak: false }
        );
    }
    doc.switchToPage(range.start + range.count - 1);
    doc.flushPages();
    doc.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/reports/compliance (JSON — all 13 fields) ──
app.get('/api/reports/compliance', async (req, res) => {
  try {
    const { mineId, timeline, startDate, endDate } = req.query;

    if (!mineId) return res.status(400).json({ error: 'mineId is required for compliance report.' });
    const mine = coalMines.find(m => m.id === mineId);
    if (!mine) return res.status(400).json({ error: `Mine '${mineId}' not found.` });

    // ── Resolve date range ──
    let periodStart, periodEnd, periodLabel;
    if (startDate && endDate) {
      periodStart = startDate;
      periodEnd = endDate;
      periodLabel = `${startDate} to ${endDate}`;
    } else {
      const resolved = await resolveTimelineWindow(timeline || 'last_month');
      periodStart = resolved.startDateSql;
      periodEnd = resolved.endDateSql;
      periodLabel = resolved.label;
    }

    // ── Fetch entries for this mine ──
    const entriesResult = await pool.query(
      `SELECT entry_id,
              entry_date::text AS entry_date,
              coal_extracted_tons,
              diesel_used_liters,
              electricity_kwh,
              calculated_footprint_tco2e
       FROM entries
       WHERE mine_id = $1 AND entry_date >= $2 AND entry_date <= $3
       ORDER BY entry_date ASC`,
      [mineId, periodStart, periodEnd]
    );

    const dailyMap = new Map();
    entriesResult.rows.forEach(r => {
      const rec = recoverRowFootprint(r);
      const dateStr = r.entry_date;
      if (!dailyMap.has(dateStr)) {
        dailyMap.set(dateStr, { entry_date: dateStr, coal: 0, footprint: 0, hasFootprint: false });
      }
      const day = dailyMap.get(dateStr);
      if (rec.coal !== null) day.coal += rec.coal;
      if (rec.footprint !== null) {
        day.footprint += rec.footprint;
        day.hasFootprint = true;
      }
    });

    const daily = Array.from(dailyMap.values()).map(d => ({
      entry_date: d.entry_date,
      daily_coal: d.coal,
      daily_footprint: d.hasFootprint ? roundTo(d.footprint, 2) : null,
    }));

    const validCoal = daily.map(r => r.daily_coal).filter(v => v !== null);
    const totalCoal = validCoal.length > 0 ? validCoal.reduce((s, v) => s + v, 0) : 0;

    const validFootprints = daily.map(r => r.daily_footprint).filter(v => v !== null);
    const totalFootprint = validFootprints.length > 0 ? validFootprints.reduce((s, v) => s + v, 0) : null;

    const entryCount = daily.length;
    const avgDailyFootprint = (entryCount > 0 && totalFootprint !== null) ? totalFootprint / entryCount : null;

    let highestDay = null, lowestDay = null;
    const daysWithFootprint = daily.filter(d => d.daily_footprint !== null);
    if (daysWithFootprint.length > 0) {
      const sorted = [...daysWithFootprint].sort((a, b) => b.daily_footprint - a.daily_footprint);
      highestDay = { date: sorted[0].entry_date, value: roundTo(sorted[0].daily_footprint, 2) };
      lowestDay = { date: sorted[sorted.length - 1].entry_date, value: roundTo(sorted[sorted.length - 1].daily_footprint, 2) };
    }

    const submittedDates = new Set(daily.map(r => r.entry_date));
    const missingDays = [];
    const cursor = new Date(`${periodStart}T00:00:00`);
    const endD = new Date(`${periodEnd}T00:00:00`);
    while (cursor <= endD) {
      const iso = cursor.toISOString().slice(0, 10);
      if (!submittedDates.has(iso)) missingDays.push(iso);
      cursor.setDate(cursor.getDate() + 1);
    }

    let trend = 'Insufficient Data';
    if (validFootprints.length >= 4) {
      const mid = Math.floor(daily.length / 2);
      const firstHalf = daily.slice(0, mid).map(r => r.daily_footprint).filter(v => v !== null);
      const secondHalf = daily.slice(mid).map(r => r.daily_footprint).filter(v => v !== null);
      if (firstHalf.length > 0 && secondHalf.length > 0) {
        const firstAvg = firstHalf.reduce((s, v) => s + v, 0) / firstHalf.length;
        const secondAvg = secondHalf.reduce((s, v) => s + v, 0) / secondHalf.length;
        const delta = ((secondAvg - firstAvg) / (firstAvg || 1)) * 100;
        if (delta > 5) trend = 'Increasing'; else if (delta < -5) trend = 'Decreasing'; else trend = 'Stable';
      }
    }

    const methane = mine.methaneRisk;
    let riskCategory;
    if (methane === 'High' || trend === 'Increasing') riskCategory = 'High';
    else if (methane === 'Low' && trend === 'Decreasing') riskCategory = 'Low';
    else riskCategory = 'Medium';

    const recommendations = [];
    if (trend === 'Increasing') recommendations.push('Carbon emissions are trending upward. Conduct an immediate operational audit to identify high-emission activities.');
    if (missingDays.length > 3) recommendations.push(`${missingDays.length} submission days are missing in this period. Enforce daily data entry compliance for all assigned workers.`);
    if (methane === 'High') recommendations.push('This mine has a High methane risk classification. Ensure methane capture systems are operational and regularly inspected.');
    if (avgDailyFootprint !== null && avgDailyFootprint > 50) recommendations.push('Average daily carbon footprint exceeds 50 tCO2e. Evaluate switching to electric or hybrid heavy machinery to reduce diesel emissions.');
    if (totalCoal > 0 && totalFootprint !== null && (totalFootprint / totalCoal) > 0.001) recommendations.push('Carbon intensity (tCO2e per tonne of coal) is elevated. Consider optimising blasting schedules and conveyor efficiency.');
    if (trend === 'Stable' && riskCategory !== 'Low') recommendations.push('Emissions are stable but not declining. Set a measurable reduction target for the next reporting period.');
    if (trend === 'Decreasing') recommendations.push('Emissions are on a downward trend. Maintain current operational practices and document the contributing factors for replication.');
    if (recommendations.length === 0) recommendations.push('No critical issues detected. Continue current monitoring practices and maintain daily submission discipline.');

    const reportId = `RPT-${mineId}-${periodStart.replace(/-/g, '')}-${periodEnd.replace(/-/g, '')}`;

    res.json({
      reportId,
      mineName: mine.name,
      mineId: mine.id,
      region: mine.region,
      state: mine.state,
      methaneRisk: mine.methaneRisk,
      reportingPeriod: periodLabel,
      periodStart,
      periodEnd,
      generatedAt: new Date().toISOString(),
      totalCoalProductionT: roundTo(totalCoal, 2),
      totalCarbonFootprinttCO2e: totalFootprint !== null ? roundTo(totalFootprint, 2) : 'N/A',
      avgDailyFootprinttCO2e: avgDailyFootprint !== null ? roundTo(avgDailyFootprint, 2) : 'N/A',
      highestEmissionDay: highestDay,
      lowestEmissionDay: lowestDay,
      entriesSubmitted: entryCount,
      missingSubmissionDays: missingDays,
      trend,
      riskCategory,
      recommendations,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/reports/compliance/pdf ──
app.get('/api/reports/compliance/pdf', async (req, res) => {
  try {
    const { mineId, timeline, startDate, endDate } = req.query;
    if (!mineId) return res.status(400).json({ error: 'mineId is required.' });
    const mine = coalMines.find(m => m.id === mineId);
    if (!mine) return res.status(400).json({ error: `Mine '${mineId}' not found.` });

    let periodStart, periodEnd, periodLabel;
    if (startDate && endDate) {
      periodStart = startDate; periodEnd = endDate;
      periodLabel = `${startDate} to ${endDate}`;
    } else {
      const resolved = await resolveTimelineWindow(timeline || 'last_month');
      periodStart = resolved.startDateSql;
      periodEnd = resolved.endDateSql;
      periodLabel = resolved.label;
    }

    const entriesResult = await pool.query(
      `SELECT entry_id,
              entry_date::text AS entry_date,
              coal_extracted_tons,
              diesel_used_liters,
              electricity_kwh,
              calculated_footprint_tco2e
       FROM entries
       WHERE mine_id = $1 AND entry_date >= $2 AND entry_date <= $3
       ORDER BY entry_date ASC`,
      [mineId, periodStart, periodEnd]
    );

    const dailyMap = new Map();
    entriesResult.rows.forEach(r => {
      const rec = recoverRowFootprint(r);
      const dateStr = r.entry_date;
      if (!dailyMap.has(dateStr)) {
        dailyMap.set(dateStr, { entry_date: dateStr, coal: 0, footprint: 0, hasFootprint: false });
      }
      const day = dailyMap.get(dateStr);
      if (rec.coal !== null) day.coal += rec.coal;
      if (rec.footprint !== null) {
        day.footprint += rec.footprint;
        day.hasFootprint = true;
      }
    });

    const daily = Array.from(dailyMap.values()).map(d => ({
      entry_date: d.entry_date,
      daily_coal: d.coal,
      daily_footprint: d.hasFootprint ? roundTo(d.footprint, 2) : null,
    }));

    const validCoal = daily.map(r => r.daily_coal).filter(v => v !== null);
    const totalCoal = validCoal.length > 0 ? validCoal.reduce((s, v) => s + v, 0) : 0;

    const validFootprints = daily.map(r => r.daily_footprint).filter(v => v !== null);
    const totalFootprint = validFootprints.length > 0 ? validFootprints.reduce((s, v) => s + v, 0) : null;

    const entryCount = daily.length;
    const avgDailyFootprint = (entryCount > 0 && totalFootprint !== null) ? totalFootprint / entryCount : null;

    let highestDay = null, lowestDay = null;
    const daysWithFootprint = daily.filter(d => d.daily_footprint !== null);
    if (daysWithFootprint.length > 0) {
      const sorted = [...daysWithFootprint].sort((a, b) => b.daily_footprint - a.daily_footprint);
      highestDay = { date: sorted[0].entry_date, value: roundTo(sorted[0].daily_footprint, 2) };
      lowestDay = { date: sorted[sorted.length - 1].entry_date, value: roundTo(sorted[sorted.length - 1].daily_footprint, 2) };
    }

    const submittedDates = new Set(daily.map(r => r.entry_date));
    const missingDays = [];
    const cursor = new Date(`${periodStart}T00:00:00`);
    const endD = new Date(`${periodEnd}T00:00:00`);
    while (cursor <= endD) {
      const iso = cursor.toISOString().slice(0, 10);
      if (!submittedDates.has(iso)) missingDays.push(iso);
      cursor.setDate(cursor.getDate() + 1);
    }

    let trend = 'Insufficient Data';
    if (validFootprints.length >= 4) {
      const mid = Math.floor(daily.length / 2);
      const firstHalf = daily.slice(0, mid).map(r => r.daily_footprint).filter(v => v !== null);
      const secondHalf = daily.slice(mid).map(r => r.daily_footprint).filter(v => v !== null);
      if (firstHalf.length > 0 && secondHalf.length > 0) {
        const firstAvg = firstHalf.reduce((s, v) => s + v, 0) / firstHalf.length;
        const secondAvg = secondHalf.reduce((s, v) => s + v, 0) / secondHalf.length;
        const delta = ((secondAvg - firstAvg) / (firstAvg || 1)) * 100;
        if (delta > 5) trend = 'Increasing'; else if (delta < -5) trend = 'Decreasing'; else trend = 'Stable';
      }
    }

    const methane = mine.methaneRisk;
    let riskCategory;
    if (methane === 'High' || trend === 'Increasing') riskCategory = 'High';
    else if (methane === 'Low' && trend === 'Decreasing') riskCategory = 'Low';
    else riskCategory = 'Medium';

    const recommendations = [];
    if (trend === 'Increasing') recommendations.push('Carbon emissions are trending upward. Conduct an immediate operational audit to identify high-emission activities.');
    if (missingDays.length > 3) recommendations.push(`${missingDays.length} submission days are missing. Enforce daily data entry compliance for all assigned workers.`);
    if (methane === 'High') recommendations.push('High methane risk classification. Ensure methane capture systems are operational and regularly inspected.');
    if (avgDailyFootprint !== null && avgDailyFootprint > 50) recommendations.push('Average daily footprint exceeds 50 tCO2e. Evaluate switching to electric or hybrid heavy machinery.');
    if (totalCoal > 0 && totalFootprint !== null && (totalFootprint / totalCoal) > 0.001) recommendations.push('Carbon intensity is elevated. Optimise blasting schedules and conveyor efficiency.');
    if (trend === 'Stable' && riskCategory !== 'Low') recommendations.push('Emissions are stable but not declining. Set a measurable reduction target for the next period.');
    if (trend === 'Decreasing') recommendations.push('Emissions are on a downward trend. Document contributing factors for replication across other mines.');
    if (recommendations.length === 0) recommendations.push('No critical issues detected. Continue current monitoring practices and maintain daily submission discipline.');

    const reportId = `RPT-${mineId}-${periodStart.replace(/-/g, '')}-${periodEnd.replace(/-/g, '')}`;
    const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const filename = `SUDHAR_Compliance_${mineId}_${periodStart}_${periodEnd}.pdf`;

    const riskColor = riskCategory === 'High' ? '#ef4444' : riskCategory === 'Medium' ? '#f59e0b' : '#10b981';
    const trendColor = trend === 'Increasing' ? '#ef4444' : trend === 'Decreasing' ? '#10b981' : '#f59e0b';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });
    doc.page.margins.bottom = 0;
    doc.pipe(res);

    const W = doc.page.width; // 595.28 pt
    const margin = 50;
    const printW = W - 2 * margin; // 495.28 pt

    // ════════════════════════════════════════
    // HEADER BAND
    // ════════════════════════════════════════
    doc.rect(0, 0, W, 100).fill('#0f172a');

    // Left: branding
    doc.fillColor('#10b981').fontSize(22).font('Helvetica-Bold').text('SUDHAR', 50, 18, { width: printW });
    doc.fillColor('#94a3b8').fontSize(8).font('Helvetica')
      .text('Sustainable Utilization of Data for Holistic Assessment and Recommendations', 50, 44, { width: printW });
    doc.fillColor('#64748b').fontSize(7.5)
      .text('Government of India  ·  Ministry of Coal  ·  Carbon Monitoring System', 50, 57, { width: printW });

    // Right: report meta & risk badge (isolated state)
    doc.save();
    doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
      .text(`Report ID: ${reportId}`, W - 220, 18, { width: 170, align: 'right' });
    doc.fillColor('#94a3b8').fontSize(7.5)
      .text(`Generated: ${generatedAt} IST`, W - 220, 32, { width: 170, align: 'right' });

    doc.roundedRect(W - 110, 50, 80, 26, 4).fill(riskColor);
    doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold')
      .text(`${riskCategory} RISK`, W - 110, 58, { width: 80, align: 'center' });
    doc.restore();

    doc.x = margin;
    doc.y = 115;

    // ════════════════════════════════════════
    // TITLE BLOCK
    // ════════════════════════════════════════
    doc.fillColor('#0f172a').fontSize(16).font('Helvetica-Bold')
      .text('COMPLIANCE REPORT', margin, 115, { width: printW, align: 'center', lineBreak: false });
    doc.y = 136;
    doc.fillColor('#475569').fontSize(10).font('Helvetica')
      .text(`${mine.name}  ·  ${mine.region}, ${mine.state}`, margin, doc.y, { width: printW, align: 'center' });
    doc.y = 152;
    doc.fillColor('#64748b').fontSize(8.5)
      .text(`Reporting Period: ${periodLabel}`, margin, doc.y, { width: printW, align: 'center' });

    doc.y = 175;
    doc.x = margin;

    // ════════════════════════════════════════
    // SUMMARY CARDS (2 rows × 3 cols)
    // ════════════════════════════════════════
    const cGap = 10;
    const cW = (printW - (2 * cGap)) / 3; // ~158pt
    const cH = 52;
    const cStartX = margin;

    const cardDefs = [
      { label: 'Total Coal Production', value: formatReportNum(totalCoal, 2, 'T') },
      { label: 'Total Carbon Footprint', value: formatReportNum(totalFootprint, 2, 'tCO2e') },
      { label: 'Avg Daily Footprint', value: formatReportNum(avgDailyFootprint, 2, 'tCO2e') },
      { label: 'Entries Submitted', value: formatReportInt(entryCount) },
      { label: 'Missing Days', value: formatReportInt(missingDays.length) },
      { label: 'Emission Trend', value: trend },
    ];

    const row1Y = doc.y;
    const row2Y = row1Y + cH + cGap;

    cardDefs.forEach((card, i) => {
      const col = i % 3;
      const rowY = i < 3 ? row1Y : row2Y;
      const x = cStartX + col * (cW + cGap);
      const isAlert = (card.label === 'Missing Days' && missingDays.length > 0)
        || (card.label === 'Emission Trend' && trend === 'Increasing');
      const borderColor = isAlert ? '#ef4444' : '#e2e8f0';
      const valColor = isAlert ? '#ef4444' : '#0f172a';
      doc.roundedRect(x, rowY, cW, cH, 5).fillAndStroke('#f8fafc', borderColor);
      doc.fillColor(valColor).fontSize(13).font('Helvetica-Bold')
        .text(card.value, x + 6, rowY + 9, { width: cW - 12, align: 'center' });
      doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
        .text(card.label, x + 6, rowY + 32, { width: cW - 12, align: 'center' });
    });

    doc.y = row2Y + cH + 20;
    doc.x = margin;

    // ════════════════════════════════════════
    // DETAIL TABLES
    // ════════════════════════════════════════
    const drawSectionHeader = (label) => {
      if (doc.y > doc.page.height - 80) doc.addPage();
      const sY = doc.y;
      doc.rect(margin, sY, printW, 20).fill('#1e293b');
      doc.fillColor('#10b981').fontSize(8.5).font('Helvetica-Bold')
        .text(label, margin + 8, sY + 5, { width: printW - 16 });
      doc.y = sY + 24;
      doc.x = margin;
    };

    const drawRow = (label, value, valueColor = '#1e293b', bgColor = '#f8fafc') => {
      const valStr = String(value);
      const valW = printW - 220;
      
      // Measure dynamic height using exact font state
      doc.font('Helvetica-Bold').fontSize(8);
      const hVal = doc.heightOfString(valStr, { width: valW });
      doc.font('Helvetica').fontSize(8);
      const hLbl = doc.heightOfString(label, { width: 200 });
      const rowH = Math.max(20, hVal + 8, hLbl + 8);

      if (doc.y + rowH > doc.page.height - 60) doc.addPage();

      const rowY = doc.y;
      doc.rect(margin, rowY, printW, rowH).fill(bgColor);
      doc.fillColor('#475569').fontSize(8).font('Helvetica')
        .text(label, margin + 8, rowY + 5, { width: 200 });
      doc.fillColor(valueColor).fontSize(8).font('Helvetica-Bold')
        .text(valStr, margin + 210, rowY + 5, { width: valW, align: 'right' });
      doc.y = rowY + rowH + 2;
      doc.x = margin;
    };

    drawSectionHeader('MINE IDENTIFICATION');
    drawRow('Mine Name', mine.name, '#0f172a', '#f8fafc');
    drawRow('Mine ID', mine.id, '#0f172a', '#ffffff');
    drawRow('Region', mine.region, '#0f172a', '#f8fafc');
    drawRow('State', mine.state, '#0f172a', '#ffffff');
    drawRow('Methane Risk Class', mine.methaneRisk, methane === 'High' ? '#ef4444' : methane === 'Medium' ? '#f59e0b' : '#10b981', '#f8fafc');

    doc.y += 10;
    drawSectionHeader('OPERATIONAL METRICS');
    drawRow('Reporting Period', periodLabel, '#0f172a', '#f8fafc');
    drawRow('Total Coal Production', formatReportNum(totalCoal, 2, 'Tonnes'), '#0f172a', '#ffffff');
    drawRow('Total Carbon Footprint', formatReportNum(totalFootprint, 2, 'tCO2e'), '#0f172a', '#f8fafc');
    drawRow('Average Daily Footprint', formatReportNum(avgDailyFootprint, 2, 'tCO2e/day'), '#0f172a', '#ffffff');
    drawRow('Entries Submitted', `${entryCount} day(s)`, '#0f172a', '#f8fafc');
    drawRow('Highest Emission Day', highestDay ? `${highestDay.date}  (${formatReportNum(highestDay.value, 2, 'tCO2e')})` : 'N/A', '#ef4444', '#ffffff');
    drawRow('Lowest Emission Day', lowestDay ? `${lowestDay.date}  (${formatReportNum(lowestDay.value, 2, 'tCO2e')})` : 'N/A', '#10b981', '#f8fafc');

    doc.y += 10;
    drawSectionHeader('COMPLIANCE STATUS');
    drawRow('Missing Submission Days', missingDays.length === 0 ? 'None — Full Compliance ✓' : `${missingDays.length} day(s) missing`,
      missingDays.length === 0 ? '#10b981' : '#ef4444', '#f8fafc');
    
    if (missingDays.length > 0) {
      const missingStr = missingDays.length <= 15
        ? missingDays.join(', ')
        : missingDays.slice(0, 15).join(', ') + ` (+${missingDays.length - 15} more)`;
      drawRow('Missing Dates', missingStr, '#ef4444', '#ffffff');
    }

    drawRow('Emission Trend', trend, trendColor, '#f8fafc');
    drawRow('Risk Category', riskCategory, riskColor, '#ffffff');

    // ════════════════════════════════════════
    // RECOMMENDATIONS
    // ════════════════════════════════════════
    doc.y += 14;
    drawSectionHeader('RECOMMENDATIONS');

    recommendations.forEach((rec, i) => {
      const recW = printW - 32;
      doc.font('Helvetica').fontSize(8);
      const hText = doc.heightOfString(rec, { width: recW });
      const recH = Math.max(22, hText + 8);

      if (doc.y + recH > doc.page.height - 60) doc.addPage();

      const recY = doc.y;
      const bg = i % 2 === 0 ? '#f8fafc' : '#ffffff';
      doc.rect(margin, recY, printW, recH).fill(bg);
      doc.circle(margin + 12, recY + 11, 3).fill('#10b981');
      doc.fillColor('#1e293b').fontSize(8).font('Helvetica')
        .text(rec, margin + 22, recY + 5, { width: recW });
      doc.y = recY + recH + 2;
      doc.x = margin;
    });

    // ════════════════════════════════════════
    // MULTI-PAGE FOOTERS
    // ════════════════════════════════════════
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;

      const footerY = doc.page.height - 40;
      doc.rect(0, footerY, W, 40).fill('#0f172a');
      doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
        .text(
          `Generated by SUDHAR Carbon Monitoring System  ·  Government of India  ·  Report ID: ${reportId}`,
          margin, footerY + 14,
          { align: 'left', width: printW - 100, lineBreak: false }
        );
      doc.fillColor('#94a3b8').fontSize(7.5).font('Helvetica')
        .text(
          `Page ${i + 1} of ${range.count}`,
          margin, footerY + 14, { align: 'right', width: printW, lineBreak: false }
        );
    }
    doc.switchToPage(range.start + range.count - 1);
    doc.flushPages();
    doc.end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Sudhar Backend running on http://localhost:${PORT}`));
}
