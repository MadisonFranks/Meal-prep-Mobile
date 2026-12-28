
const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

// ========================================
// PASSWORD VALIDATION
// ========================================

function validatePassword(password) {
  if (typeof password !== "string") {
    return "A password is required.";
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return "Password must contain at least 12 characters.";
  }

  if (password.length > MAX_PASSWORD_LENGTH) {
    return "Password cannot exceed 128 characters.";
  }

  return null;
}

// ========================================
// PASSWORD HASHING
// ========================================

async function hashPassword(password) {
  const validationError = validatePassword(password);

  if (validationError) {
    throw new Error(validationError);
  }

  const salt = crypto.randomBytes(16).toString("hex");

  const derivedKey = await scrypt(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024
  });

  return `scrypt$${salt}$${derivedKey.toString("hex")}`;
}

// ========================================
// PASSWORD VERIFICATION
// ========================================

async function verifyPassword(password, storedHash) {
  if (
    typeof password !== "string" ||
    password.length > MAX_PASSWORD_LENGTH ||
    typeof storedHash !== "string"
  ) {
    return false;
  }

  try {
    const parts = storedHash.split("$");

    if (parts.length !== 3) {
      return false;
    }

    const [algorithm, salt, key] = parts;

    if (
      algorithm !== "scrypt" ||
      !/^[a-f0-9]{32}$/.test(salt) ||
      !/^[a-f0-9]{128}$/.test(key)
    ) {
      return false;
    }

    const storedKey = Buffer.from(key, "hex");

    const suppliedKey = await scrypt(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024
    });

    return crypto.timingSafeEqual(
      storedKey,
      suppliedKey
    );

  } catch {
    return false;
  }
}

// ========================================
// SESSION TOKEN HASHING
// ========================================

function hashToken(token) {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
}

// ========================================
// CREATE AUTHENTICATION SESSION
// ========================================

function createSession(db, accountID, role) {
  if (!["customer", "admin"].includes(role)) {
    throw new Error("Invalid account role.");
  }

  const token = crypto.randomBytes(32).toString("hex");

  const tokenHash = hashToken(token);

  const expiresAt = new Date(
    Date.now() + SESSION_DURATION_MS
  ).toISOString();

  db.prepare(`
    INSERT INTO AuthSessions (
      TokenHash,
      CustomerID,
      AdminID,
      ExpiresAt
    )
    VALUES (?, ?, ?, ?)
  `).run(
    tokenHash,
    role === "customer" ? accountID : null,
    role === "admin" ? accountID : null,
    expiresAt
  );

  return {
    token,
    expiresAt
  };
}

// ========================================
// READ AUTHORIZATION TOKEN
// ========================================

function getBearerToken(req) {
  const authorization = req.headers.authorization;

  if (typeof authorization !== "string") {
    return null;
  }

  const match = authorization.match(
    /^Bearer ([a-f0-9]{64})$/i
  );

  return match ? match[1] : null;
}

// ========================================
// FIND VALID SESSION
// ========================================

function getSession(db, token) {
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return null;
  }

  const session = db.prepare(`
    SELECT
      s.SessionID,
      s.CustomerID,
      s.AdminID,
      s.ExpiresAt,
      c.FirstName AS CustomerFirstName,
      c.LastName AS CustomerLastName,
      c.Email AS CustomerEmail,
      c.Phone AS CustomerPhone,
      c.IsWorkoutClient,
      a.FirstName AS AdminFirstName,
      a.LastName AS AdminLastName,
      a.Email AS AdminEmail,
      a.IsActive AS AdminIsActive
    FROM AuthSessions s
    LEFT JOIN Customers c
      ON s.CustomerID = c.CustomerID
    LEFT JOIN AdminUsers a
      ON s.AdminID = a.AdminID
    WHERE s.TokenHash = ?
  `).get(hashToken(token));

  if (!session) {
    return null;
  }

  const expiration = Date.parse(session.ExpiresAt);

  if (
    !Number.isFinite(expiration) ||
    expiration <= Date.now()
  ) {
    db.prepare(`
      DELETE FROM AuthSessions
      WHERE SessionID = ?
    `).run(session.SessionID);

    return null;
  }

  if (session.CustomerID !== null) {
    return {
      role: "customer",
      CustomerID: session.CustomerID,
      FirstName: session.CustomerFirstName,
      LastName: session.CustomerLastName,
      Email: session.CustomerEmail,
      Phone: session.CustomerPhone,
      IsWorkoutClient:
        session.IsWorkoutClient === 1
    };
  }

  if (
    session.AdminID !== null &&
    session.AdminIsActive === 1
  ) {
    return {
      role: "admin",
      AdminID: session.AdminID,
      FirstName: session.AdminFirstName,
      LastName: session.AdminLastName,
      Email: session.AdminEmail
    };
  }

  return null;
}

// ========================================
// AUTHENTICATION MIDDLEWARE
// ========================================

function requireAuth(db, requiredRole = null) {
  return (req, res, next) => {
    try {
      const token = getBearerToken(req);

      if (!token) {
        return res.status(401).json({
          error: "Please log in to continue."
        });
      }

      const account = getSession(db, token);

      if (!account) {
        return res.status(401).json({
          error: "Your session has expired or is invalid."
        });
      }

      if (
        requiredRole &&
        account.role !== requiredRole
      ) {
        return res.status(403).json({
          error: "You do not have permission."
        });
      }

      req.account = account;
      req.authToken = token;

      next();

    } catch (error) {
      console.error("Authentication error:", error.message);

      return res.status(500).json({
        error: "Authentication could not be completed."
      });
    }
  };
}

// ========================================
// LOGOUT
// ========================================

function revokeSession(db, token) {
  if (typeof token !== "string" || !token) {
    return;
  }

  db.prepare(`
    DELETE FROM AuthSessions
    WHERE TokenHash = ?
  `).run(hashToken(token));
}

// ========================================
// REMOVE EXPIRED SESSIONS
// ========================================

function removeExpiredSessions(db) {
  return db.prepare(`
    DELETE FROM AuthSessions
    WHERE ExpiresAt <= ?
  `).run(new Date().toISOString()).changes;
}

// ========================================
// EXPORT FUNCTIONS
// ========================================

module.exports = {
  validatePassword,
  hashPassword,
  verifyPassword,
  hashToken,
  createSession,
  getBearerToken,
  getSession,
  requireAuth,
  revokeSession,
  removeExpiredSessions
};
