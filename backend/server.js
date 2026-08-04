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

function formatShortLabel(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTimelineDays(timeline = 'last_month') {
  return timeline === 'last_week' ? 7 : 30;
}

function getTimelineStart(timeline = 'last_month') {
  const days = getTimelineDays(timeline);
  const now = new Date();
  now.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setDate(now.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  return start;
}

function buildTimelineBuckets(dailyEntries = [], timeline = 'last_month') {
  const bucketCount = 7;
  const totalDays = getTimelineDays(timeline);
  const stepDays = timeline === 'last_week' ? 1 : Math.ceil(totalDays / bucketCount);
  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const buckets = Array.from({ length: bucketCount }, (_, idx) => {
    const daysBack = (bucketCount - 1 - idx) * stepDays;
    const start = new Date(now);
    start.setDate(now.getDate() - daysBack);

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
    const startDate = getTimelineStart(timeline);
    const startDateSql = startDate.toISOString().slice(0, 10);

    const [totalsResult, dailyResult] = await Promise.all([
      pool.query(
        `SELECT
          mine_id,
          COALESCE(SUM(coal_extracted_tons), 0) AS total_coal_tons,
          COALESCE(SUM(diesel_used_liters), 0) AS total_diesel_liters,
          COALESCE(SUM(electricity_kwh), 0) AS total_electricity_kwh,
          COALESCE(SUM(calculated_footprint_tco2e), 0) AS total_footprint_tco2e
        FROM entries
        WHERE entry_date >= $1
        GROUP BY mine_id`,
        [startDateSql]
      ),
      pool.query(
        `SELECT
          mine_id,
          entry_date::text AS entry_date,
          COALESCE(SUM(calculated_footprint_tco2e), 0) AS actual_co2
        FROM entries
        WHERE entry_date >= $1
        GROUP BY mine_id, entry_date
        ORDER BY entry_date ASC`,
        [startDateSql]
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

      const trendData = buildTimelineBuckets(dailyByMine[mine.id] || [], timeline);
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
          COALESCE(SUM(calculated_footprint_tco2e), 0)  AS total_carbon,
          COALESCE(AVG(calculated_footprint_tco2e), 0)  AS average_carbon,
          COALESCE(MAX(calculated_footprint_tco2e), 0)  AS highest_carbon,
          COALESCE(MIN(calculated_footprint_tco2e), 0)  AS lowest_carbon
        FROM entries`
      ),
      pool.query(
        `SELECT
          mine_id,
          COUNT(*)                                      AS entries,
          COALESCE(SUM(calculated_footprint_tco2e), 0)  AS total_carbon,
          COALESCE(AVG(calculated_footprint_tco2e), 0)  AS average_carbon
        FROM entries
        GROUP BY mine_id`
      ),
      pool.query(
        `SELECT
          entry_date::text                              AS date,
          COALESCE(SUM(calculated_footprint_tco2e), 0)  AS carbon
        FROM entries
        GROUP BY entry_date
        ORDER BY entry_date ASC`
      ),
    ]);

    const s = summaryResult.rows[0];

    const mineWiseTotals = mineWiseResult.rows.map(row => {
      const mine = coalMines.find(m => m.id === row.mine_id);
      return {
        mineId:        row.mine_id,
        mineName:      mine ? mine.name : row.mine_id,
        entries:       Number(row.entries),
        totalCarbon:   roundTo(Number(row.total_carbon), 2),
        averageCarbon: roundTo(Number(row.average_carbon), 2),
      };
    });

    res.json({
      summary: {
        totalEntries:  Number(s.total_entries),
        totalCarbon:   roundTo(Number(s.total_carbon), 2),
        averageCarbon: roundTo(Number(s.average_carbon), 2),
        highestCarbon: roundTo(Number(s.highest_carbon), 2),
        lowestCarbon:  roundTo(Number(s.lowest_carbon), 2),
      },
      mineWiseTotals,
      dailyTrend: dailyResult.rows.map(row => ({
        date:   row.date,
        carbon: roundTo(Number(row.carbon), 2),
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
          AVG(calculated_footprint_tco2e)      AS mean_footprint,
          STDDEV_POP(calculated_footprint_tco2e) AS stddev_footprint
        FROM entries
        GROUP BY mine_id`
      ),
      pool.query(
        `SELECT DISTINCT ON (mine_id)
          mine_id,
          calculated_footprint_tco2e AS current_footprint
        FROM entries
        ORDER BY mine_id, entry_date DESC, entry_id DESC`
      ),
    ]);

    const statsMap = new Map(
      statsResult.rows.map(row => [
        row.mine_id,
        {
          mean:   Number(row.mean_footprint),
          stddev: Number(row.stddev_footprint),
        },
      ])
    );

    const anomalies = [];

    for (const row of latestResult.rows) {
      const stats = statsMap.get(row.mine_id);
      if (!stats || stats.stddev === 0) continue;

      const current  = Number(row.current_footprint);
      const zScore   = (current - stats.mean) / stats.stddev;
      const absZ     = Math.abs(zScore);

      if (absZ < 2) continue;

      const severity = absZ > 3 ? 'High' : 'Medium';
      const mine     = coalMines.find(m => m.id === row.mine_id);

      anomalies.push({
        mineId:           row.mine_id,
        mineName:         mine ? mine.name : row.mine_id,
        currentFootprint: roundTo(current, 4),
        averageFootprint: roundTo(stats.mean, 4),
        zScore:           roundTo(zScore, 4),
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
      "/home/khushi/Videos/sudhar/Sudhar/backend/.venv/bin/python",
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
    const mineId       = typeof req.body.mineId === 'string' ? req.body.mineId.trim() : req.body.mineId;
    const employeeId   = typeof req.body.employeeId === 'string' ? req.body.employeeId.trim() : req.body.employeeId;
    const date         = typeof req.body.date === 'string' ? req.body.date.trim() : req.body.date;
    const coalExtractedTons = req.body.coalExtractedTons;
    const dieselUsedLiters  = req.body.dieselUsedLiters;
    const electricityKWh    = req.body.electricityKWh;

    // ── 2. Required field presence ──
    if (!mineId)     return validationError(res, 'mineId', 'Mine ID is required.');
    if (!employeeId) return validationError(res, 'employeeId', 'Employee ID is required.');
    if (!date)       return validationError(res, 'date', 'Entry date is required.');
    if (coalExtractedTons === undefined || coalExtractedTons === null || coalExtractedTons === '')
      return validationError(res, 'coalExtractedTons', 'Coal extracted is required.');
    if (dieselUsedLiters === undefined || dieselUsedLiters === null || dieselUsedLiters === '')
      return validationError(res, 'dieselUsedLiters', 'Diesel used is required.');
    if (electricityKWh === undefined || electricityKWh === null || electricityKWh === '')
      return validationError(res, 'electricityKWh', 'Electricity consumption is required.');

    // ── 3. Numeric checks ──
    const coal    = Number(coalExtractedTons);
    const diesel  = Number(dieselUsedLiters);
    const elec    = Number(electricityKWh);

    if (isNaN(coal))   return validationError(res, 'coalExtractedTons', 'Coal extracted must be a number.');
    if (isNaN(diesel)) return validationError(res, 'dieselUsedLiters',  'Diesel used must be a number.');
    if (isNaN(elec))   return validationError(res, 'electricityKWh',    'Electricity consumption must be a number.');

    // ── 4. Non-negative checks ──
    if (coal   < 0) return validationError(res, 'coalExtractedTons', 'Coal extracted cannot be negative.');
    if (diesel < 0) return validationError(res, 'dieselUsedLiters',  'Diesel consumption cannot be negative.');
    if (elec   < 0) return validationError(res, 'electricityKWh',    'Electricity consumption cannot be negative.');

    // ── 5. Maximum realistic limits ──
    if (coal   > 5_000_000)   return validationError(res, 'coalExtractedTons', 'Coal extracted exceeds maximum allowed value (5,000,000 T/day).');
    if (diesel > 5_000_000)   return validationError(res, 'dieselUsedLiters',  'Diesel used exceeds maximum allowed value (5,000,000 L/day).');
    if (elec   > 100_000_000) return validationError(res, 'electricityKWh',    'Electricity consumption exceeds maximum allowed value (100,000,000 kWh/day).');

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

    // // ── Calculate footprint ──
    // const coalCO2 = (coal   / 1_000_000) * 1.83;
    // const dieselCO2 = (diesel * 2.68) / 1000;
    // const elecCO2   = (elec   * 0.82) / 1000;
    // const totalCalculatedFootprint = Math.round((coalCO2 + dieselCO2 + elecCO2) * 100) / 100;

    // ── Predict footprint using ML model ──
    const totalCalculatedFootprint =
      await predictFootprint(coal, diesel, elec);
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

function buildReportQuery(mineId, timeline, startDate, endDate) {
  const conditions = [];
  const params = [];

  if (mineId) {
    params.push(mineId);
    conditions.push(`e.mine_id = $${params.length}`);
  }

  if (startDate && endDate) {
    params.push(startDate);
    conditions.push(`e.entry_date >= $${params.length}`);
    params.push(endDate);
    conditions.push(`e.entry_date <= $${params.length}`);
  } else {
    const start = getTimelineStart(timeline || 'last_month');
    params.push(start.toISOString().slice(0, 10));
    conditions.push(`e.entry_date >= $${params.length}`);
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
  return { sql, params };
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
    const { sql, params } = buildReportQuery(mineId, timeline, startDate, endDate);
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
    const { sql, params } = buildReportQuery(mineId, timeline, startDate, endDate);
    const result = await pool.query(sql, params);
    const rows = result.rows;

    const mineName  = mineId ? (coalMines.find(m => m.id === mineId)?.name || mineId) : 'All Mines';
    const timeLabel = startDate && endDate
      ? `${startDate} to ${endDate}`
      : (timeline === 'last_week' ? 'Last 7 Days' : 'Last 30 Days');
    const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const filename = `SUDHAR_Report_${mineName.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;

    // Summary aggregates
    const totalCoal      = rows.reduce((s, r) => s + Number(r.coal_extracted_tons  || 0), 0);
    const totalDiesel    = rows.reduce((s, r) => s + Number(r.diesel_used_liters   || 0), 0);
    const totalElec      = rows.reduce((s, r) => s + Number(r.electricity_kwh      || 0), 0);
    const totalFootprint = rows.reduce((s, r) => s + Number(r.calculated_footprint_tco2e || 0), 0);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    doc.pipe(res);

    // ── Header band ──
    doc.rect(0, 0, doc.page.width, 90).fill('#0f172a');
    doc.fillColor('#10b981').fontSize(20).font('Helvetica-Bold')
       .text('SUDHAR', 50, 22);
    doc.fillColor('#94a3b8').fontSize(9).font('Helvetica')
       .text('Sustainable Utilization of Data for Holistic Assessment and Recommendations', 50, 46);
    doc.fillColor('#64748b').fontSize(8)
       .text('Government of India  |  Ministry of Coal  |  Carbon Monitoring System', 50, 60);
    doc.fillColor('#10b981').fontSize(8)
       .text(`Generated: ${generatedAt}  (IST)`, 50, 74);

    doc.moveDown(3);

    // ── Report title ──
    doc.fillColor('#1e293b').fontSize(14).font('Helvetica-Bold')
       .text('Carbon Emissions Report', { align: 'center' });
    doc.fillColor('#475569').fontSize(10).font('Helvetica')
       .text(`Mine: ${mineName}   |   Period: ${timeLabel}`, { align: 'center' });

    doc.moveDown(1.2);

    // ── Summary cards row ──
    const cardY = doc.y;
    const cardW = 115;
    const cardH = 52;
    const cardGap = 8;
    const startX = 50;
    const cards = [
      { label: 'Total Entries',          value: String(rows.length) },
      { label: 'Coal Extracted (T)',      value: totalCoal.toLocaleString('en-IN', { maximumFractionDigits: 2 }) },
      { label: 'Carbon Footprint (tCO2e)', value: totalFootprint.toFixed(2) },
      { label: 'Diesel Used (L)',         value: totalDiesel.toLocaleString('en-IN', { maximumFractionDigits: 0 }) },
    ];
    cards.forEach((card, i) => {
      const x = startX + i * (cardW + cardGap);
      doc.roundedRect(x, cardY, cardW, cardH, 6).fillAndStroke('#f8fafc', '#e2e8f0');
      doc.fillColor('#10b981').fontSize(16).font('Helvetica-Bold')
         .text(card.value, x + 8, cardY + 8, { width: cardW - 16, align: 'center' });
      doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
         .text(card.label, x + 8, cardY + 32, { width: cardW - 16, align: 'center' });
    });

    doc.y = cardY + cardH + 20;
    doc.moveDown(0.5);

    // ── Table ──
    const colX   = [50, 130, 210, 285, 355, 425, 490];
    const colW   = [75,  75,  70,  65,  65,  60,  65];
    const headers = ['Mine', 'Date', 'Coal (T)', 'Diesel (L)', 'Elec (kWh)', 'CO2e (t)', 'Worker'];

    // Table header row
    doc.rect(50, doc.y, doc.page.width - 100, 18).fill('#0f172a');
    headers.forEach((h, i) => {
      doc.fillColor('#10b981').fontSize(7.5).font('Helvetica-Bold')
         .text(h, colX[i] + 3, doc.y - 14, { width: colW[i], align: i >= 2 ? 'right' : 'left' });
    });
    doc.moveDown(0.3);

    // Table rows
    rows.forEach((row, idx) => {
      if (doc.y > doc.page.height - 80) {
        doc.addPage();
        // repeat header on new page
        doc.rect(50, doc.y, doc.page.width - 100, 18).fill('#0f172a');
        headers.forEach((h, i) => {
          doc.fillColor('#10b981').fontSize(7.5).font('Helvetica-Bold')
             .text(h, colX[i] + 3, doc.y - 14, { width: colW[i], align: i >= 2 ? 'right' : 'left' });
        });
        doc.moveDown(0.3);
      }

      const rowY = doc.y;
      const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      doc.rect(50, rowY, doc.page.width - 100, 16).fill(bg);

      const mine = coalMines.find(m => m.id === row.mine_id);
      const cells = [
        mine ? mine.name : row.mine_id,
        row.entry_date,
        Number(row.coal_extracted_tons).toLocaleString('en-IN'),
        Number(row.diesel_used_liters).toLocaleString('en-IN'),
        Number(row.electricity_kwh).toLocaleString('en-IN'),
        Number(row.calculated_footprint_tco2e).toFixed(2),
        row.full_name || 'Unknown',
      ];
      cells.forEach((cell, i) => {
        doc.fillColor('#1e293b').fontSize(7).font('Helvetica')
           .text(String(cell), colX[i] + 3, rowY + 3,
                 { width: colW[i] - 4, align: i >= 2 ? 'right' : 'left', ellipsis: true });
      });
      doc.y = rowY + 17;
    });

    if (rows.length === 0) {
      doc.moveDown(1);
      doc.fillColor('#94a3b8').fontSize(10).font('Helvetica')
         .text('No entries found for the selected filters.', { align: 'center' });
    }

    // ── Footer ──
    const footerY = doc.page.height - 40;
    doc.rect(0, footerY, doc.page.width, 40).fill('#0f172a');
    doc.fillColor('#64748b').fontSize(8).font('Helvetica')
       .text('Generated by SUDHAR Carbon Monitoring System  |  Government of India',
             50, footerY + 14, { align: 'center', width: doc.page.width - 100 });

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
      periodEnd   = endDate;
      periodLabel = `${startDate} to ${endDate}`;
    } else {
      const days = (timeline === 'last_week') ? 7 : 30;
      const now  = new Date();
      const start = new Date(now);
      start.setDate(now.getDate() - (days - 1));
      periodStart = start.toISOString().slice(0, 10);
      periodEnd   = now.toISOString().slice(0, 10);
      periodLabel = timeline === 'last_week' ? 'Last 7 Days' : 'Last 30 Days';
    }

    // ── Fetch daily aggregates for this mine ──
    const dailyResult = await pool.query(
      `SELECT
         entry_date::text AS entry_date,
         SUM(calculated_footprint_tco2e)::float AS daily_footprint,
         SUM(coal_extracted_tons)::float        AS daily_coal
       FROM entries
       WHERE mine_id = $1 AND entry_date >= $2 AND entry_date <= $3
       GROUP BY entry_date
       ORDER BY entry_date ASC`,
      [mineId, periodStart, periodEnd]
    );
    const daily = dailyResult.rows;

    // ── Core aggregates ──
    const totalFootprint  = daily.reduce((s, r) => s + Number(r.daily_footprint), 0);
    const totalCoal       = daily.reduce((s, r) => s + Number(r.daily_coal), 0);
    const entryCount      = daily.length;
    const avgDailyFootprint = entryCount > 0 ? totalFootprint / entryCount : 0;

    // ── Highest / Lowest emission day ──
    let highestDay = null, lowestDay = null;
    if (daily.length > 0) {
      const sorted = [...daily].sort((a, b) => Number(b.daily_footprint) - Number(a.daily_footprint));
      highestDay = { date: sorted[0].entry_date,       value: roundTo(Number(sorted[0].daily_footprint), 2) };
      lowestDay  = { date: sorted[sorted.length - 1].entry_date, value: roundTo(Number(sorted[sorted.length - 1].daily_footprint), 2) };
    }

    // ── Missing submission days ──
    const submittedDates = new Set(daily.map(r => r.entry_date));
    const missingDays = [];
    const cursor = new Date(`${periodStart}T00:00:00`);
    const endD   = new Date(`${periodEnd}T00:00:00`);
    while (cursor <= endD) {
      const iso = cursor.toISOString().slice(0, 10);
      if (!submittedDates.has(iso)) missingDays.push(iso);
      cursor.setDate(cursor.getDate() + 1);
    }

    // ── Trend: compare first-half avg vs second-half avg ──
    let trend = 'Insufficient Data';
    if (daily.length >= 4) {
      const mid   = Math.floor(daily.length / 2);
      const first = daily.slice(0, mid).reduce((s, r) => s + Number(r.daily_footprint), 0) / mid;
      const last  = daily.slice(mid).reduce((s, r) => s + Number(r.daily_footprint), 0) / (daily.length - mid);
      const delta = ((last - first) / (first || 1)) * 100;
      if (delta > 5)       trend = 'Increasing';
      else if (delta < -5) trend = 'Decreasing';
      else                 trend = 'Stable';
    }

    // ── Risk Category ──
    // Based on methane risk (static) + emission trend
    const methane = mine.methaneRisk; // High / Medium / Low
    let riskCategory;
    if (methane === 'High' || trend === 'Increasing') {
      riskCategory = 'High';
    } else if (methane === 'Low' && trend === 'Decreasing') {
      riskCategory = 'Low';
    } else {
      riskCategory = 'Medium';
    }

    // ── Recommendations (rule-based, derived from data) ──
    const recommendations = [];
    if (trend === 'Increasing')
      recommendations.push('Carbon emissions are trending upward. Conduct an immediate operational audit to identify high-emission activities.');
    if (missingDays.length > 3)
      recommendations.push(`${missingDays.length} submission days are missing in this period. Enforce daily data entry compliance for all assigned workers.`);
    if (methane === 'High')
      recommendations.push('This mine has a High methane risk classification. Ensure methane capture systems are operational and regularly inspected.');
    if (avgDailyFootprint > 50)
      recommendations.push('Average daily carbon footprint exceeds 50 tCO2e. Evaluate switching to electric or hybrid heavy machinery to reduce diesel emissions.');
    if (totalCoal > 0 && (totalFootprint / totalCoal) > 0.001)
      recommendations.push('Carbon intensity (tCO2e per tonne of coal) is elevated. Consider optimising blasting schedules and conveyor efficiency.');
    if (trend === 'Stable' && riskCategory !== 'Low')
      recommendations.push('Emissions are stable but not declining. Set a measurable reduction target for the next reporting period.');
    if (trend === 'Decreasing')
      recommendations.push('Emissions are on a downward trend. Maintain current operational practices and document the contributing factors for replication.');
    if (recommendations.length === 0)
      recommendations.push('No critical issues detected. Continue current monitoring practices and maintain daily submission discipline.');

    // ── Report ID ──
    const reportId = `RPT-${mineId}-${periodStart.replace(/-/g, '')}-${periodEnd.replace(/-/g, '')}`;

    res.json({
      reportId,
      mineName:            mine.name,
      mineId:              mine.id,
      region:              mine.region,
      state:               mine.state,
      methaneRisk:         mine.methaneRisk,
      reportingPeriod:     periodLabel,
      periodStart,
      periodEnd,
      generatedAt:         new Date().toISOString(),
      totalCoalProductionT:    roundTo(totalCoal, 2),
      totalCarbonFootprinttCO2e: roundTo(totalFootprint, 2),
      avgDailyFootprinttCO2e:  roundTo(avgDailyFootprint, 2),
      highestEmissionDay:  highestDay,
      lowestEmissionDay:   lowestDay,
      entriesSubmitted:    entryCount,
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
    // Reuse the JSON logic by making an internal call via the same pool
    const { mineId, timeline, startDate, endDate } = req.query;
    if (!mineId) return res.status(400).json({ error: 'mineId is required.' });
    const mine = coalMines.find(m => m.id === mineId);
    if (!mine) return res.status(400).json({ error: `Mine '${mineId}' not found.` });

    let periodStart, periodEnd, periodLabel;
    if (startDate && endDate) {
      periodStart = startDate; periodEnd = endDate;
      periodLabel = `${startDate} to ${endDate}`;
    } else {
      const days = (timeline === 'last_week') ? 7 : 30;
      const now  = new Date();
      const start = new Date(now);
      start.setDate(now.getDate() - (days - 1));
      periodStart = start.toISOString().slice(0, 10);
      periodEnd   = now.toISOString().slice(0, 10);
      periodLabel = timeline === 'last_week' ? 'Last 7 Days' : 'Last 30 Days';
    }

    const dailyResult = await pool.query(
      `SELECT entry_date::text AS entry_date,
              SUM(calculated_footprint_tco2e)::float AS daily_footprint,
              SUM(coal_extracted_tons)::float AS daily_coal
       FROM entries
       WHERE mine_id = $1 AND entry_date >= $2 AND entry_date <= $3
       GROUP BY entry_date ORDER BY entry_date ASC`,
      [mineId, periodStart, periodEnd]
    );
    const daily = dailyResult.rows;

    const totalFootprint     = daily.reduce((s, r) => s + Number(r.daily_footprint), 0);
    const totalCoal          = daily.reduce((s, r) => s + Number(r.daily_coal), 0);
    const entryCount         = daily.length;
    const avgDailyFootprint  = entryCount > 0 ? totalFootprint / entryCount : 0;

    let highestDay = null, lowestDay = null;
    if (daily.length > 0) {
      const sorted = [...daily].sort((a, b) => Number(b.daily_footprint) - Number(a.daily_footprint));
      highestDay = { date: sorted[0].entry_date, value: roundTo(Number(sorted[0].daily_footprint), 2) };
      lowestDay  = { date: sorted[sorted.length - 1].entry_date, value: roundTo(Number(sorted[sorted.length - 1].daily_footprint), 2) };
    }

    const submittedDates = new Set(daily.map(r => r.entry_date));
    const missingDays = [];
    const cursor = new Date(`${periodStart}T00:00:00`);
    const endD   = new Date(`${periodEnd}T00:00:00`);
    while (cursor <= endD) {
      const iso = cursor.toISOString().slice(0, 10);
      if (!submittedDates.has(iso)) missingDays.push(iso);
      cursor.setDate(cursor.getDate() + 1);
    }

    let trend = 'Insufficient Data';
    if (daily.length >= 4) {
      const mid   = Math.floor(daily.length / 2);
      const first = daily.slice(0, mid).reduce((s, r) => s + Number(r.daily_footprint), 0) / mid;
      const last  = daily.slice(mid).reduce((s, r) => s + Number(r.daily_footprint), 0) / (daily.length - mid);
      const delta = ((last - first) / (first || 1)) * 100;
      if (delta > 5) trend = 'Increasing'; else if (delta < -5) trend = 'Decreasing'; else trend = 'Stable';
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
    if (avgDailyFootprint > 50) recommendations.push('Average daily footprint exceeds 50 tCO2e. Evaluate switching to electric or hybrid heavy machinery.');
    if (totalCoal > 0 && (totalFootprint / totalCoal) > 0.001) recommendations.push('Carbon intensity is elevated. Optimise blasting schedules and conveyor efficiency.');
    if (trend === 'Stable' && riskCategory !== 'Low') recommendations.push('Emissions are stable but not declining. Set a measurable reduction target for the next period.');
    if (trend === 'Decreasing') recommendations.push('Emissions are on a downward trend. Document contributing factors for replication across other mines.');
    if (recommendations.length === 0) recommendations.push('No critical issues detected. Continue current monitoring practices and maintain daily submission discipline.');

    const reportId    = `RPT-${mineId}-${periodStart.replace(/-/g, '')}-${periodEnd.replace(/-/g, '')}`;
    const generatedAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
    const filename    = `SUDHAR_Compliance_${mineId}_${periodStart}_${periodEnd}.pdf`;

    const riskColor = riskCategory === 'High' ? '#ef4444' : riskCategory === 'Medium' ? '#f59e0b' : '#10b981';
    const trendColor = trend === 'Increasing' ? '#ef4444' : trend === 'Decreasing' ? '#10b981' : '#f59e0b';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    doc.pipe(res);

    const W = doc.page.width;

    // ════════════════════════════════════════
    // HEADER BAND
    // ════════════════════════════════════════
    doc.rect(0, 0, W, 100).fill('#0f172a');
    

    // Left: branding
    doc.fillColor('#10b981').fontSize(22).font('Helvetica-Bold').text('SUDHAR', 50, 18);
    doc.fillColor('#94a3b8').fontSize(8).font('Helvetica')
       .text('Sustainable Utilization of Data for Holistic Assessment and Recommendations', 50, 44);
    doc.fillColor('#64748b').fontSize(7.5)
       .text('Government of India  ·  Ministry of Coal  ·  Carbon Monitoring System', 50, 57);

    // Right: report meta
    doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
       .text(`Report ID: ${reportId}`, W - 220, 18, { width: 170, align: 'right' });
    doc.fillColor('#94a3b8').fontSize(7.5)
       .text(`Generated: ${generatedAt} IST`, W - 220, 32, { width: 170, align: 'right' });

    // Risk badge (top-right)
    doc.roundedRect(W - 110, 50, 80, 26, 4).fill(riskColor);
    doc.fillColor('#ffffff').fontSize(9).font('Helvetica-Bold')
       .text(`${riskCategory} RISK`, W - 110, 58, { width: 80, align: 'center' });

    doc.y = 118;

    // ════════════════════════════════════════
    // TITLE BLOCK
    // ════════════════════════════════════════
    doc.fillColor('#0f172a').fontSize(15).font('Helvetica-Bold')
       .text('COMPLIANCE REPORT', { align: 'center' });
    doc.fillColor('#475569').fontSize(10).font('Helvetica')
       .text(`${mine.name}  ·  ${mine.region}`, { align: 'center' });
    doc.fillColor('#64748b').fontSize(9)
       .text(`Reporting Period: ${periodLabel}`, { align: 'center' });

    doc.moveDown(1);

    // ════════════════════════════════════════
    // SUMMARY CARDS (2 rows × 3 cols)
    // ════════════════════════════════════════
    const cW = 155, cH = 54, cGap = 10, cStartX = 50;
    const cardDefs = [
      { label: 'Total Coal Production',    value: `${roundTo(totalCoal, 2).toLocaleString('en-IN')} T` },
      { label: 'Total Carbon Footprint',   value: `${roundTo(totalFootprint, 2)} tCO2e` },
      { label: 'Avg Daily Footprint',      value: `${roundTo(avgDailyFootprint, 2)} tCO2e` },
      { label: 'Entries Submitted',        value: String(entryCount) },
      { label: 'Missing Days',             value: String(missingDays.length) },
      { label: 'Emission Trend',           value: trend },
    ];
    const row1Y = doc.y;
    const row2Y = row1Y + cH + cGap;
    cardDefs.forEach((card, i) => {
      const col  = i % 3;
      const rowY = i < 3 ? row1Y : row2Y;
      const x    = cStartX + col * (cW + cGap);
      const isAlert = (card.label === 'Missing Days' && missingDays.length > 0)
                   || (card.label === 'Emission Trend' && trend === 'Increasing');
      const borderColor = isAlert ? '#ef4444' : '#e2e8f0';
      const valColor    = isAlert ? '#ef4444' : '#0f172a';
      doc.roundedRect(x, rowY, cW, cH, 5).fillAndStroke('#f8fafc', borderColor);
      doc.fillColor(valColor).fontSize(13).font('Helvetica-Bold')
         .text(card.value, x + 8, rowY + 9, { width: cW - 16, align: 'center' });
      doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
         .text(card.label, x + 8, rowY + 34, { width: cW - 16, align: 'center' });
    });
    doc.y = row2Y + cH + 18;

    // ════════════════════════════════════════
    // DETAIL TABLE
    // ════════════════════════════════════════
    const drawSectionHeader = (label) => {
      doc.rect(50, doc.y, W - 100, 20).fill('#1e293b');
      doc.fillColor('#10b981').fontSize(8.5).font('Helvetica-Bold')
         .text(label, 58, doc.y - 14, { width: W - 116 });
      doc.moveDown(0.4);
    };

    const drawRow = (label, value, valueColor = '#1e293b', bgColor = '#f8fafc') => {
      const rowY = doc.y;
      doc.rect(50, rowY, W - 100, 18).fill(bgColor);
      doc.fillColor('#475569').fontSize(8).font('Helvetica')
         .text(label, 58, rowY + 4, { width: 200 });
      doc.fillColor(valueColor).fontSize(8).font('Helvetica-Bold')
         .text(String(value), 260, rowY + 4, { width: W - 320, align: 'right' });
      doc.y = rowY + 19;
    };

    drawSectionHeader('MINE IDENTIFICATION');
    drawRow('Mine Name',          mine.name,        '#0f172a', '#f8fafc');
    drawRow('Mine ID',            mine.id,          '#0f172a', '#ffffff');
    drawRow('Region',             mine.region,      '#0f172a', '#f8fafc');
    drawRow('State',              mine.state,       '#0f172a', '#ffffff');
    drawRow('Methane Risk Class', mine.methaneRisk, methane === 'High' ? '#ef4444' : methane === 'Medium' ? '#f59e0b' : '#10b981', '#f8fafc');

    doc.moveDown(0.6);
    drawSectionHeader('OPERATIONAL METRICS');
    drawRow('Reporting Period',        periodLabel,                                    '#0f172a', '#f8fafc');
    drawRow('Total Coal Production',   `${roundTo(totalCoal, 2).toLocaleString('en-IN')} Tonnes`, '#0f172a', '#ffffff');
    drawRow('Total Carbon Footprint',  `${roundTo(totalFootprint, 2)} tCO2e`,          '#0f172a', '#f8fafc');
    drawRow('Average Daily Footprint', `${roundTo(avgDailyFootprint, 2)} tCO2e/day`,   '#0f172a', '#ffffff');
    drawRow('Entries Submitted',       `${entryCount} day(s)`,                         '#0f172a', '#f8fafc');
    drawRow('Highest Emission Day',    highestDay ? `${highestDay.date}  (${highestDay.value} tCO2e)` : 'N/A', '#ef4444', '#ffffff');
    drawRow('Lowest Emission Day',     lowestDay  ? `${lowestDay.date}  (${lowestDay.value} tCO2e)`  : 'N/A', '#10b981', '#f8fafc');

    doc.moveDown(0.6);
    drawSectionHeader('COMPLIANCE STATUS');
    drawRow('Missing Submission Days', missingDays.length === 0 ? 'None — Full Compliance' : `${missingDays.length} day(s) missing`,
            missingDays.length === 0 ? '#10b981' : '#ef4444', '#f8fafc');
    if (missingDays.length > 0 && missingDays.length <= 10) {
      drawRow('Missing Dates', missingDays.join(', '), '#ef4444', '#ffffff');
    } else if (missingDays.length > 10) {
      drawRow('Missing Dates (first 10)', missingDays.slice(0, 10).join(', ') + '…', '#ef4444', '#ffffff');
    }
    drawRow('Emission Trend',   trend,        trendColor,  '#f8fafc');
    drawRow('Risk Category',    riskCategory, riskColor,   '#ffffff');

    // ════════════════════════════════════════
    // RECOMMENDATIONS
    // ════════════════════════════════════════
    doc.moveDown(0.8);
    if (doc.y > doc.page.height - 160) doc.addPage();

    doc.rect(50, doc.y, W - 100, 20).fill('#1e293b');
    doc.fillColor('#10b981').fontSize(8.5).font('Helvetica-Bold')
       .text('RECOMMENDATIONS', 58, doc.y - 14, { width: W - 116 });
    doc.moveDown(0.4);

    recommendations.forEach((rec, i) => {
      if (doc.y > doc.page.height - 80) doc.addPage();
      const recY = doc.y;
      const bg   = i % 2 === 0 ? '#f8fafc' : '#ffffff';
      // Estimate height: ~14px per 80 chars
      const lines = Math.ceil(rec.length / 90) + 1;
      const recH  = lines * 13 + 10;
      doc.rect(50, recY, W - 100, recH).fill(bg);
      doc.circle(62, recY + 9, 3).fill('#10b981');
      doc.fillColor('#1e293b').fontSize(8).font('Helvetica')
         .text(rec, 72, recY + 4, { width: W - 132 });
      doc.y = recY + recH + 2;
    });

    // ════════════════════════════════════════
    // FOOTER
    // ════════════════════════════════════════
    const footerY = doc.page.height - 44;
    doc.rect(0, footerY, W, 44).fill('#0f172a');
    doc.fillColor('#64748b').fontSize(7.5).font('Helvetica')
       .text(
         `Generated by SUDHAR Carbon Monitoring System  ·  Government of India  ·  Report ID: ${reportId}`,
         50, footerY + 16,
         { align: 'center', width: W - 100 }
       );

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
