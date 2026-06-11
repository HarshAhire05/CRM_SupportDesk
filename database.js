const sqlite3 = require("sqlite3").verbose();
require("dotenv").config();

const DB_PATH = process.env.DB_PATH || "./crm.db";

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) {
    console.error("Error opening database:", err.message);
    process.exit(1);
  }
  console.log(`Connected to SQLite database at ${DB_PATH}`);
});

function initializeDatabase() {
  db.serialize(() => {
    db.run(`PRAGMA foreign_keys = ON`);

    db.run(
      `CREATE TABLE IF NOT EXISTS tickets (
        id           INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id    TEXT    UNIQUE NOT NULL,
        customer_name  TEXT  NOT NULL,
        customer_email TEXT  NOT NULL,
        subject      TEXT    NOT NULL,
        description  TEXT    NOT NULL,
        status       TEXT    NOT NULL DEFAULT 'Open',
        created_at   TEXT    NOT NULL,
        updated_at   TEXT    NOT NULL
      )`,
      (err) => {
        if (err) console.error("Error creating tickets table:", err.message);
        else console.log("Tickets table ready.");
      },
    );

    db.run(
      `CREATE TABLE IF NOT EXISTS notes (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id  TEXT    NOT NULL,
        note_text  TEXT    NOT NULL,
        created_at TEXT    NOT NULL,
        FOREIGN KEY (ticket_id) REFERENCES tickets(ticket_id)
      )`,
      (err) => {
        if (err) console.error("Error creating notes table:", err.message);
        else console.log("Notes table ready.");
      },
    );
  });
}

module.exports = { db, initializeDatabase };
