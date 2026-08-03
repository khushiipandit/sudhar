const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

pool.connect((err, client, release) => {
  if (err) {
    return console.error("❌ PostgreSQL Connection Failed:", err.message);
  }

  console.log("✅ Connected to PostgreSQL Successfully!");
  release();
});

module.exports = pool;