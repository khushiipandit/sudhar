const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

// ── Persistence helpers ──
const LOCAL_DB_PATH = path.join(__dirname, 'db.json');
const DB_PATH = process.env.VERCEL
  ? path.join('/tmp', 'sudhar-db.json')
  : LOCAL_DB_PATH;

function ensureDBFile() {
  if (fs.existsSync(DB_PATH)) return;
  if (process.env.VERCEL && fs.existsSync(LOCAL_DB_PATH)) {
    fs.copyFileSync(LOCAL_DB_PATH, DB_PATH);
    return;
  }

  fs.writeFileSync(DB_PATH, JSON.stringify({ users: [], entries: [] }, null, 2));
}

function loadDB() {
  ensureDBFile();
  try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch { return { users: [], entries: [] }; }
}

function saveDB(db) {
  ensureDBFile();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

// ── Coal Mines (static master data) ──
const coalMines = [
  { id: 'M001', name: 'Jharia Coalfield', region: 'Dhanbad, Jharkhand', lat: 23.75, lng: 86.42, state: 'Jharkhand', baseProductionMT: 4.2, methaneRisk: 'High' },
  { id: 'M002', name: 'Korba Coalfield', region: 'Korba, Chhattisgarh', lat: 22.35, lng: 82.68, state: 'Chhattisgarh', baseProductionMT: 6.8, methaneRisk: 'Medium' },
  { id: 'M003', name: 'Singrauli Coalfield', region: 'Singrauli, MP', lat: 24.20, lng: 82.66, state: 'Madhya Pradesh', baseProductionMT: 5.1, methaneRisk: 'Medium' },
  { id: 'M004', name: 'Raniganj Coalfield', region: 'Paschim Bardhaman, WB', lat: 23.62, lng: 87.12, state: 'West Bengal', baseProductionMT: 3.5, methaneRisk: 'High' },
  { id: 'M005', name: 'Talcher Coalfield', region: 'Angul, Odisha', lat: 20.95, lng: 85.22, state: 'Odisha', baseProductionMT: 7.4, methaneRisk: 'Low' },
  { id: 'M006', name: 'Singareni Collieries', region: 'Kothagudem, Telangana', lat: 17.50, lng: 79.60, state: 'Telangana', baseProductionMT: 4.8, methaneRisk: 'Medium' },
  { id: 'M007', name: 'Neyveli Lignite Mine', region: 'Cuddalore, Tamil Nadu', lat: 11.60, lng: 79.48, state: 'Tamil Nadu', baseProductionMT: 2.9, methaneRisk: 'Low' },
  { id: 'M008', name: 'Ib Valley Coalfield', region: 'Jharsuguda, Odisha', lat: 21.82, lng: 83.92, state: 'Odisha', baseProductionMT: 5.9, methaneRisk: 'Medium' },
  { id: 'M009', name: 'Rajmahal Coalfield', region: 'Godda, Jharkhand', lat: 25.02, lng: 87.35, state: 'Jharkhand', baseProductionMT: 3.8, methaneRisk: 'Low' },
  { id: 'M010', name: 'North Karanpura', region: 'Ranchi, Jharkhand', lat: 23.85, lng: 85.20, state: 'Jharkhand', baseProductionMT: 4.5, methaneRisk: 'High' },
  { id: 'M011', name: 'Hasdeo Arand', region: 'Surguja, Chhattisgarh', lat: 22.80, lng: 82.80, state: 'Chhattisgarh', baseProductionMT: 3.1, methaneRisk: 'High' },
  { id: 'M012', name: 'Godavari Valley', region: 'Adilabad, Telangana', lat: 18.80, lng: 79.45, state: 'Telangana', baseProductionMT: 3.9, methaneRisk: 'Medium' },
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

function filterEntriesByTimeline(entries = [], timeline = 'last_month') {
  const days = getTimelineDays(timeline);
  const now = new Date();
  now.setHours(23, 59, 59, 999);

  const start = new Date(now);
  start.setDate(now.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);

  return entries.filter(entry => {
    const entryDate = parseEntryDate(entry.date);
    return entryDate && entryDate >= start && entryDate <= now;
  });
}

function buildTimelineBuckets(entries = [], timeline = 'last_month') {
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

  entries.forEach(entry => {
    const entryDate = parseEntryDate(entry.date);
    if (!entryDate) return;

    const bucket = buckets.find(item => entryDate >= item.start && entryDate <= item.end);
    if (bucket) {
      bucket.actualCO2 += Number(entry.calculatedFootprinttCO2e || 0);
    }
  });

  let rollingSum = 0;
  return buckets.map((bucket, idx) => {
    rollingSum += bucket.actualCO2;
    const averageSoFar = rollingSum / (idx + 1 || 1);

    return {
      time: bucket.time,
      actualCO2: roundTo(bucket.actualCO2, 2),
      predictedCO2: roundTo(averageSoFar * 0.96, 2),
    };
  });
}

function calculateEstimatedAnalytics(baseProd, mineId, timeline = 'last_month') {
  const multiplier = timeline === 'last_week' ? 0.25 : 1.0;
  const actualProduction = baseProd * multiplier;
  const emissionFactor = 1.83;
  const methaneEmission = actualProduction * 0.22;
  const transportEmission = actualProduction * 0.15;
  const currentFootprint = (actualProduction * emissionFactor) + methaneEmission + transportEmission;

  const labels = timeline === 'last_week'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['4w Ago', '3w Ago', '2w Ago', '10d Ago', '7d Ago', '3d Ago', 'Today'];

  const seed = mineId.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
  const trendData = labels.map((time, idx) => {
    const pseudoRand = ((Math.sin(seed + idx) + 1) / 2) * 0.16 + 0.92;
    const val = (currentFootprint / labels.length) * pseudoRand;
    return {
      time,
      actualCO2: roundTo(val, 2),
      predictedCO2: roundTo(val * (1 - idx * 0.007), 2),
    };
  });

  return {
    actualProductionMT: roundTo(actualProduction, 2),
    currentFootprinttCO2e: roundTo(currentFootprint, 2),
    predictedNextMonthtCO2e: roundTo(currentFootprint * 0.96, 2),
    trendData,
  };
}

function calculateFootprintAndPredict(baseProd, entries = [], mineId, timeline = 'last_month') {
  const mineEntries = filterEntriesByTimeline(
    entries.filter(entry => entry.mineId === mineId),
    timeline
  );

  if (mineEntries.length === 0) {
    return calculateEstimatedAnalytics(baseProd, mineId, timeline);
  }

  const totalProductionTons = mineEntries.reduce((sum, entry) => sum + Number(entry.coalExtractedTons || 0), 0);
  const totalFootprint = mineEntries.reduce((sum, entry) => sum + Number(entry.calculatedFootprinttCO2e || 0), 0);
  const trendData = buildTimelineBuckets(mineEntries, timeline);
  return {
    actualProductionMT: roundTo(totalProductionTons / 1000000, 2),
    currentFootprinttCO2e: roundTo(totalFootprint, 2),
    predictedNextMonthtCO2e: roundTo(totalFootprint * 0.96, 2),
    trendData,
  };
}

// ── Auth routes ──
app.post('/api/register', (req, res) => {
  const db = loadDB();
  if (db.users.find(u => u.personalEmail === req.body.personalEmail))
    return res.status(409).json({ error: 'Email already registered' });
  db.users.push({ ...req.body, id: 'U-' + Date.now() });
  saveDB(db);
  res.json({ success: true });
});

app.post('/api/login', (req, res) => {
  const db = loadDB();
  const { personalEmail, password } = req.body;
  const user = db.users.find(u => u.personalEmail === personalEmail && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });
  const { password: _, ...profile } = user;
  res.json({ success: true, profile });
});

// ── Mine analytics ──
app.get('/api/mines', (req, res) => {
  const { timeline } = req.query;
  const { entries } = loadDB();

  const mines = coalMines.map(mine => {
    const analytics = calculateFootprintAndPredict(mine.baseProductionMT, entries, mine.id, timeline);
    return { ...mine, ...analytics };
  });

  const totalFootprint = mines.reduce((acc, m) => acc + m.currentFootprinttCO2e, 0);
  const totalProduction = mines.reduce((acc, m) => acc + m.actualProductionMT, 0);

  res.json({
    summary: {
      totalMines: mines.length,
      totalProductionMT: Math.round(totalProduction * 100) / 100,
      totalFootprinttCO2e: Math.round(totalFootprint * 100) / 100,
      carbonReductionTarget: '12.5%',
    },
    mines,
  });
});

// ── Entries ──
app.get('/api/entries', (req, res) => {
  const { mineId } = req.query;
  const { entries } = loadDB();
  const filtered = mineId ? entries.filter(e => e.mineId === mineId) : entries;
  res.json({ entries: filtered.slice().reverse() });
});

app.post('/api/entry', (req, res) => {
  const { mineId, coalExtractedTons, dieselUsedLiters, electricityKWh, date } = req.body;
  const mine = coalMines.find(m => m.id === mineId);
  if (!mine) return res.status(404).json({ error: 'Mine not found' });

  const coalCO2 = (coalExtractedTons / 1000000) * 1.83;
  const dieselCO2 = (dieselUsedLiters * 2.68) / 1000;
  const elecCO2 = (electricityKWh * 0.82) / 1000;
  const totalCalculatedFootprint = Math.round((coalCO2 + dieselCO2 + elecCO2) * 100) / 100;

  const entryRecord = {
    id: 'E-' + Date.now(),
    mineId,
    mineName: mine.name,
    coalExtractedTons: Number(coalExtractedTons),
    dieselUsedLiters: Number(dieselUsedLiters),
    electricityKWh: Number(electricityKWh),
    calculatedFootprinttCO2e: totalCalculatedFootprint,
    date: date || new Date().toISOString().split('T')[0],
    submittedBy: req.body.submittedBy || 'Worker',
    employeeId: req.body.employeeId || '',
  };

  const db = loadDB();
  db.entries.push(entryRecord);
  saveDB(db);

  res.json({ success: true, message: 'Entry submitted successfully!', entryRecord });
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => console.log(`Sudhar Backend running on http://localhost:${PORT}`));
}
