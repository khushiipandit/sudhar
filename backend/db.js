const { Pool } = require("pg");

const pool = new Pool({
  user: "postgres",
  host: "localhost",
  database : "sudhar",
  password: "sudhar123",
  port: 5432,
});

pool.connect((err, client, release) => {
  if (err) {
    return console.error("❌ PostgreSQL Connection Failed:", err.message);
  }

  console.log("✅ Connected to PostgreSQL Successfully!");
  release();
});

module.exports = pool;