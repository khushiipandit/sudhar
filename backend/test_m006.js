require("dotenv").config();
const fs = require('fs');
const path = require('path');
const app = require('./server');

async function runTest() {
  const server = app.listen(5094, async () => {
    console.log("Test server running on port 5094");
    try {
      const http = require('http');

      // Test Compliance Report PDF for M006
      http.get("http://localhost:5094/api/reports/compliance/pdf?mineId=M006&timeline=last_month", (res) => {
        let chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('end', () => {
          const buffer = Buffer.concat(chunks);
          fs.writeFileSync(path.join(__dirname, "test_compliance_M006.pdf"), buffer);
          console.log(`Compliance M006 PDF saved. Status: ${res.statusCode}, Size: ${buffer.length} bytes`);
          server.close();
          process.exit(0);
        });
      });

    } catch (err) {
      console.error("Test error:", err);
      server.close();
      process.exit(1);
    }
  });
}

runTest();
