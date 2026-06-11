const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const { db, initializeDatabase } = require("./database");

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ── Bootstrap DB ──────────────────────────────────────────────────────────────
initializeDatabase();

// ── Helper: generate next ticket_id ──────────────────────────────────────────
function generateTicketId(cb) {
  db.get("SELECT COUNT(*) AS count FROM tickets", (err, row) => {
    if (err) return cb(err);
    const num = String(row.count + 1).padStart(3, "0");
    cb(null, `TKT-${num}`);
  });
}

// ── POST /api/tickets ─────────────────────────────────────────────────────────
// Body: { customer_name, customer_email, subject, description }
// Returns: { ticket_id, created_at }
app.post("/api/tickets", (req, res) => {
  const { customer_name, customer_email, subject, description } = req.body;

  if (!customer_name || !customer_email || !subject || !description) {
    return res.status(400).json({ error: "All fields are required." });
  }

  // Basic email format guard
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer_email)) {
    return res.status(400).json({ error: "Invalid email address." });
  }

  const now = new Date().toISOString();

  generateTicketId((err, ticket_id) => {
    if (err) return res.status(500).json({ error: "Database error." });

    db.run(
      `INSERT INTO tickets (ticket_id, customer_name, customer_email, subject, description, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'Open', ?, ?)`,
      [
        ticket_id,
        customer_name.trim(),
        customer_email.trim(),
        subject.trim(),
        description.trim(),
        now,
        now,
      ],
      function (err) {
        if (err)
          return res.status(500).json({ error: "Failed to create ticket." });
        res.status(201).json({ ticket_id, created_at: now });
      },
    );
  });
});

// ── GET /api/tickets ──────────────────────────────────────────────────────────
// Query: ?status=Open  &  ?search=keyword
// Returns: [{ ticket_id, customer_name, subject, status, created_at }]
app.get("/api/tickets", (req, res) => {
  const { status, search } = req.query;

  let sql = `SELECT ticket_id, customer_name, subject, status, created_at
             FROM tickets WHERE 1=1`;
  const params = [];

  if (status) {
    sql += " AND status = ?";
    params.push(status);
  }

  if (search) {
    sql += ` AND (
      customer_name  LIKE ? OR
      ticket_id      LIKE ? OR
      customer_email LIKE ? OR
      description    LIKE ? OR
      subject        LIKE ?
    )`;
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }

  sql += " ORDER BY created_at DESC";

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: "Failed to fetch tickets." });
    res.json(rows);
  });
});

// ── GET /api/tickets/:ticket_id ───────────────────────────────────────────────
// Returns: { ...ticket, notes: [{ id, note_text, created_at }] }
app.get("/api/tickets/:ticket_id", (req, res) => {
  const { ticket_id } = req.params;

  db.get(
    "SELECT * FROM tickets WHERE ticket_id = ?",
    [ticket_id],
    (err, ticket) => {
      if (err) return res.status(500).json({ error: "Database error." });
      if (!ticket) return res.status(404).json({ error: "Ticket not found." });

      db.all(
        "SELECT id, note_text, created_at FROM notes WHERE ticket_id = ? ORDER BY created_at ASC",
        [ticket_id],
        (err, notes) => {
          if (err)
            return res.status(500).json({ error: "Failed to fetch notes." });
          res.json({ ...ticket, notes });
        },
      );
    },
  );
});

// ── PUT /api/tickets/:ticket_id ───────────────────────────────────────────────
// Body: { status, notes? }
// Returns: { success: true, updated_at }
app.put("/api/tickets/:ticket_id", (req, res) => {
  const { ticket_id } = req.params;
  const { status, notes } = req.body;

  const validStatuses = ["Open", "In Progress", "Closed"];
  if (!status || !validStatuses.includes(status)) {
    return res
      .status(400)
      .json({ error: `status must be one of: ${validStatuses.join(", ")}.` });
  }

  const now = new Date().toISOString();

  db.run(
    "UPDATE tickets SET status = ?, updated_at = ? WHERE ticket_id = ?",
    [status, now, ticket_id],
    function (err) {
      if (err)
        return res.status(500).json({ error: "Failed to update ticket." });
      if (this.changes === 0)
        return res.status(404).json({ error: "Ticket not found." });

      const noteText = typeof notes === "string" ? notes.trim() : "";

      if (noteText) {
        db.run(
          "INSERT INTO notes (ticket_id, note_text, created_at) VALUES (?, ?, ?)",
          [ticket_id, noteText, now],
          (err) => {
            if (err)
              return res.status(500).json({ error: "Failed to save note." });
            res.json({ success: true, updated_at: now });
          },
        );
      } else {
        res.json({ success: true, updated_at: now });
      }
    },
  );
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`CRM server running → http://localhost:${PORT}`);
});
