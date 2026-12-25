// npm run db:setup  – creates the database, all tables (schema.sql) and the sample data (seed.sql).
// WARNING: this DROPS and recreates every table. Do not run it against a database holding real data.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const { db } = require('../config/config');

const DEMO = { 'Admin@123': ['admin@cafeteria.com', 'manager@cafeteria.com'], 'Staff@123': ['staff@cafeteria.com'], 'Customer@123': ['alice@example.com', 'bob@example.com', 'carol@example.com'] };

(async () => {
  const conn = await mysql.createConnection({ host: db.host, port: db.port, user: db.user, password: db.password, ssl: db.ssl, multipleStatements: true, charset: 'utf8mb4' });
  try {
    for (const file of ['schema.sql', 'seed.sql']) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'database', file), 'utf8').replace(/cafeteria_db/g, db.database);
      await conn.query(sql);
      console.log(`✔ ${file} imported`);
    }
    // Guarantee the documented demo passwords work by hashing them with the same library the server uses.
    for (const [pw, emails] of Object.entries(DEMO)) {
      const hash = await bcrypt.hash(pw, 10);
      for (const email of emails) await conn.query(`UPDATE \`${db.database}\`.users SET password_hash = ? WHERE email = ?`, [hash, email]);
    }
    console.log('✔ demo passwords hashed');
    console.log(`\nDatabase "${db.database}" is ready. Start the app with: npm start`);
  } catch (e) {
    console.error('✖ Setup failed:', e.sqlMessage || e.message);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
})();
