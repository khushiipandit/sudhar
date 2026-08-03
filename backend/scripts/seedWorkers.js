'use strict';

/**
 * seedWorkers.js
 *
 * Seeds 5–10 realistic workers for every mine that currently has none.
 * Mines that already have workers are skipped — safe to run multiple times.
 *
 * Usage (from backend/):
 *   node scripts/seedWorkers.js
 */

const { Pool } = require('pg');

const pool = new Pool({
  user:     'postgres',
  host:     'localhost',
  database: 'sudhar',
  password: 'sudhar123',
  port:     5432,
});

// ── Name pool ─────────────────────────────────────────────────────────────────
const FIRST_NAMES = [
  'Rahul',  'Amit',    'Suresh',  'Rakesh',  'Vijay',
  'Anil',   'Deepak',  'Manoj',   'Sunil',   'Ajay',
  'Ravi',   'Sanjay',  'Rajesh',  'Dinesh',  'Mukesh',
  'Pradeep','Ashok',   'Ramesh',  'Naresh',  'Umesh',
  'Santosh','Mahesh',  'Ganesh',  'Lokesh',  'Yogesh',
  'Harish', 'Girish',  'Manish',  'Kamlesh', 'Brijesh',
];

const LAST_NAMES = [
  'Sharma',  'Kumar',   'Patel',   'Yadav',   'Singh',
  'Verma',   'Mishra',  'Gupta',   'Tiwari',  'Joshi',
  'Pandey',  'Dubey',   'Shukla',  'Chauhan','Rao',
  'Reddy',   'Nair',    'Pillai',  'Iyer',    'Menon',
  'Das',     'Bose',    'Ghosh',   'Dey',     'Roy',
  'Patil',   'Desai',   'Jain',    'Shah',    'Mehta',
];

const JOB_TITLES = [
  'Mining Engineer',
  'Safety Officer',
  'Drill Operator',
  'Blasting Technician',
  'Equipment Operator',
  'Surveyor',
  'Ventilation Technician',
  'Electrical Technician',
  'Maintenance Supervisor',
  'Transport Operator',
];

const DEPARTMENTS = [
  'Operations',
  'Safety & Compliance',
  'Maintenance',
  'Electrical',
  'Survey & Planning',
  'Transport',
  'Blasting',
];

const EMPLOYMENT_TYPES = ['Full-time', 'Contract', 'Permanent'];

const GENDERS = ['Male', 'Female'];

const STATE_CITIES = {
  M001: { state: 'Jharkhand',       city: 'Dhanbad'       },
  M002: { state: 'Chhattisgarh',    city: 'Korba'         },
  M003: { state: 'Madhya Pradesh',  city: 'Singrauli'     },
  M004: { state: 'West Bengal',     city: 'Bardhaman'     },
  M005: { state: 'Odisha',          city: 'Angul'         },
  M006: { state: 'Telangana',       city: 'Kothagudem'    },
  M007: { state: 'Tamil Nadu',      city: 'Cuddalore'     },
  M008: { state: 'Odisha',          city: 'Jharsuguda'    },
  M009: { state: 'Jharkhand',       city: 'Godda'         },
  M010: { state: 'Jharkhand',       city: 'Ranchi'        },
  M011: { state: 'Chhattisgarh',    city: 'Surguja'       },
  M012: { state: 'Telangana',       city: 'Adilabad'      },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Random DOB for someone aged 22–55 */
function randomDob() {
  const year  = new Date().getFullYear() - randInt(22, 55);
  const month = String(randInt(1, 12)).padStart(2, '0');
  const day   = String(randInt(1, 28)).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Slug: "Rahul Sharma" → "rahul.sharma" */
function nameSlug(full) {
  return full.toLowerCase().replace(/\s+/g, '.');
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  // 1. Load all mines
  const { rows: mines } = await pool.query(
    'SELECT mine_id FROM mines ORDER BY mine_id'
  );

  // 2. Find the highest numeric EMP id already in use so we never collide
  const { rows: empRows } = await pool.query(
    `SELECT employee_id FROM workers WHERE employee_id ~ '^EMP[0-9]+$'`
  );
  let empCounter = 10001;
  for (const { employee_id } of empRows) {
    const n = parseInt(employee_id.replace('EMP', ''), 10);
    if (!isNaN(n) && n >= empCounter) empCounter = n + 1;
  }

  // 3. Collect all emails already in use (workers + officials) to guarantee uniqueness
  const { rows: existingEmails } = await pool.query(
    `SELECT email FROM workers UNION SELECT email FROM officials`
  );
  const usedEmails = new Set(existingEmails.map(r => r.email));

  let totalInserted = 0;
  let totalSkipped  = 0;

  for (const { mine_id } of mines) {
    // Check if this mine already has workers
    const { rows: existing } = await pool.query(
      'SELECT 1 FROM workers WHERE mine_id = $1 LIMIT 1',
      [mine_id]
    );

    if (existing.length > 0) {
      console.log(`Mine ${mine_id}: already has workers → skipped`);
      totalSkipped++;
      continue;
    }

    const count    = randInt(5, 10);
    const location = STATE_CITIES[mine_id] || { state: 'India', city: 'Unknown' };

    // Track names used within this mine batch to avoid duplicate full_names
    const usedNamesThisMine = new Set();

    let insertedForMine = 0;

    for (let i = 0; i < count; i++) {
      // Pick a unique full name within this mine
      let firstName, lastName, fullName;
      let attempts = 0;
      do {
        firstName = pickRandom(FIRST_NAMES);
        lastName  = pickRandom(LAST_NAMES);
        fullName  = `${firstName} ${lastName}`;
        attempts++;
        if (attempts > 200) break; // safety valve — pool is large enough
      } while (usedNamesThisMine.has(fullName));
      usedNamesThisMine.add(fullName);

      // Build a globally unique email
      const slug = nameSlug(fullName);
      let email, suffix = empCounter;
      do {
        email = `${slug}${suffix}@gov.in`;
        suffix++;
      } while (usedEmails.has(email));
      usedEmails.add(email);

      const employeeId     = `EMP${empCounter}`;
      empCounter++;

      const jobTitle       = pickRandom(JOB_TITLES);
      const department     = pickRandom(DEPARTMENTS);
      const employmentType = pickRandom(EMPLOYMENT_TYPES);
      const gender         = pickRandom(GENDERS);
      const dob            = randomDob();
      const phone          = `9${randInt(100000000, 999999999)}`;
      const homeAddress    = `${randInt(1, 999)}, ${location.city}, ${location.state}`;
      const password       = 'worker123'; // plain text — hashing intentionally postponed

      await pool.query(
        `INSERT INTO workers
           (employee_id, full_name, email, password,
            job_title, department, employment_type,
            mine_id, dob, gender, phone, home_address)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          employeeId, fullName, email, password,
          jobTitle, department, employmentType,
          mine_id, dob, gender, phone, homeAddress,
        ]
      );

      insertedForMine++;
      totalInserted++;
    }

    console.log(`Mine ${mine_id}: inserted ${insertedForMine} workers`);
  }

  console.log('');
  console.log('── Summary ─────────────────────────────────────');
  console.log(`  Inserted : ${totalInserted} workers`);
  console.log(`  Skipped  : ${totalSkipped} mines (already had workers)`);
  console.log(`  Total workers in DB after seed:`);

  const { rows: total } = await pool.query('SELECT COUNT(*) FROM workers');
  console.log(`             ${total[0].count}`);
  console.log('────────────────────────────────────────────────');

  await pool.end();
}

main().catch(err => {
  console.error('Fatal error:', err.message);
  pool.end();
  process.exit(1);
});
