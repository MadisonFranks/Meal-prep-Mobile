
const Database = require("better-sqlite3");
const path = require("path");

const dbPath = path.join(__dirname, "..", "mealprep.db");

const backupPath = path.join(
  __dirname,
  "..",
  `mealprep-phase2-backup-${Date.now()}.db`
);

const db = new Database(dbPath, {
  fileMustExist: true
});

db.pragma("foreign_keys = ON");

async function migrate() {
  console.log("==============================");
  console.log("MACRO ACADEMY - PHASE 2");
  console.log("==============================");

  await db.backup(backupPath);

  console.log("Database backup created.");

  const migration = db.transaction(() => {

    const columns = db
      .prepare("PRAGMA table_info(Customers)")
      .all()
      .map(column => column.name);

    if (!columns.includes("PasswordHash")) {
      db.exec(`
        ALTER TABLE Customers
        ADD COLUMN PasswordHash TEXT;
      `);

      console.log("Added PasswordHash.");
    }

    if (!columns.includes("IsWorkoutClient")) {
      db.exec(`
        ALTER TABLE Customers
        ADD COLUMN IsWorkoutClient INTEGER
        NOT NULL DEFAULT 0
        CHECK (IsWorkoutClient IN (0, 1));
      `);

      console.log("Added IsWorkoutClient.");
    }

    db.exec(`
      CREATE TABLE IF NOT EXISTS AdminUsers (
        AdminID INTEGER PRIMARY KEY,
        FirstName TEXT NOT NULL,
        LastName TEXT NOT NULL,
        Email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        PasswordHash TEXT NOT NULL,
        IsActive INTEGER NOT NULL DEFAULT 1
          CHECK (IsActive IN (0, 1)),
        CreatedAt TEXT NOT NULL
          DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log("AdminUsers table ready.");

    db.exec(`
      CREATE TABLE IF NOT EXISTS AuthSessions (
        SessionID INTEGER PRIMARY KEY,
        TokenHash TEXT NOT NULL UNIQUE,
        CustomerID INT,
        AdminID INTEGER,
        CreatedAt TEXT NOT NULL
          DEFAULT CURRENT_TIMESTAMP,
        ExpiresAt TEXT NOT NULL,

        FOREIGN KEY (CustomerID)
          REFERENCES Customers(CustomerID)
          ON DELETE CASCADE,

        FOREIGN KEY (AdminID)
          REFERENCES AdminUsers(AdminID)
          ON DELETE CASCADE,

        CHECK (
          (CustomerID IS NOT NULL AND AdminID IS NULL)
          OR
          (CustomerID IS NULL AND AdminID IS NOT NULL)
        )
      );

      CREATE INDEX IF NOT EXISTS
        idx_sessions_expiration
        ON AuthSessions(ExpiresAt);

      CREATE INDEX IF NOT EXISTS
        idx_sessions_customer
        ON AuthSessions(CustomerID);

      CREATE INDEX IF NOT EXISTS
        idx_sessions_admin
        ON AuthSessions(AdminID);
    `);

    console.log("AuthSessions table ready.");

    const integrity = db.pragma("integrity_check");
    const foreignKeys = db.pragma("foreign_key_check");

    if (
      integrity.length !== 1 ||
      integrity[0].integrity_check !== "ok" ||
      foreignKeys.length > 0
    ) {
      throw new Error("Database integrity check failed.");
    }
  });

  migration.immediate();

  const customers = db.prepare(`
    SELECT COUNT(*) AS total FROM Customers
  `).get();

  const orders = db.prepare(`
    SELECT COUNT(*) AS total FROM Orders
  `).get();

  const meals = db.prepare(`
    SELECT COUNT(*) AS total FROM MenuItems
  `).get();

  console.log("==============================");
  console.log("DATABASE MIGRATION COMPLETE");
  console.log(`Customers preserved: ${customers.total}`);
  console.log(`Orders preserved: ${orders.total}`);
  console.log(`Meals preserved: ${meals.total}`);
  console.log("Database integrity: OK");
  console.log("Foreign key integrity: OK");
  console.log("==============================");
}

migrate()
  .catch(error => {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(() => {
    db.close();
  });