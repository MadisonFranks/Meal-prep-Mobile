
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const {
  validatePassword,
  hashPassword,
  verifyPassword,
  createSession,
  requireAuth,
  revokeSession
} = require("./auth");

module.exports = function createAuthRouter(db) {
  const router = express.Router();

  // ========================================
  // RATE LIMITING
  // ========================================

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      error: "Too many attempts. Please try again in 15 minutes."
    }
  });

  // ========================================
  // HELPER FUNCTIONS
  // ========================================

  function normalizeEmail(email) {
    return typeof email === "string"
      ? email.trim().toLowerCase()
      : "";
  }

  function validEmail(email) {
    return (
      email.length <= 100 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    );
  }

  function customerProfile(customer) {
    return {
      role: "customer",
      CustomerID: customer.CustomerID,
      FirstName: customer.FirstName,
      LastName: customer.LastName,
      Email: customer.Email,
      Phone: customer.Phone,
      IsWorkoutClient: customer.IsWorkoutClient === 1
    };
  }

  function adminProfile(admin) {
    return {
      role: "admin",
      AdminID: admin.AdminID,
      FirstName: admin.FirstName,
      LastName: admin.LastName,
      Email: admin.Email
    };
  }

  // Dummy hash reduces timing differences for
  // accounts that do not exist.

  const dummyHashPromise = hashPassword(
    require("node:crypto").randomBytes(32).toString("hex")
  );

  // ========================================
  // CUSTOMER REGISTRATION
  // ========================================

  router.post(
    "/register",
    authLimiter,
    async (req, res) => {
      try {
        const body = req.body || {};

        const firstName =
          typeof body.FirstName === "string"
            ? body.FirstName.trim()
            : "";

        const lastName =
          typeof body.LastName === "string"
            ? body.LastName.trim()
            : "";

        const email = normalizeEmail(body.Email);

        const phone =
          typeof body.Phone === "string"
            ? body.Phone.trim()
            : "";

        const password = body.Password;

        if (
          !firstName ||
          !lastName ||
          firstName.length > 50 ||
          lastName.length > 50
        ) {
          return res.status(400).json({
            error: "Valid first and last names are required."
          });
        }

        if (!validEmail(email)) {
          return res.status(400).json({
            error: "Please enter a valid email address."
          });
        }

        if (
          !phone ||
          phone.length > 20 ||
          !/^[0-9()+\-\s.]+$/.test(phone) ||
          phone.replace(/\D/g, "").length < 10 ||
          phone.replace(/\D/g, "").length > 15
        ) {
          return res.status(400).json({
            error: "Please enter a valid phone number."
          });
        }

        const passwordError = validatePassword(password);

        if (passwordError) {
          return res.status(400).json({
            error: passwordError
          });
        }

        const passwordHash = await hashPassword(password);

        const register = db.transaction(() => {
          const existing = db.prepare(`
            SELECT CustomerID
            FROM Customers
            WHERE LOWER(Email) = ?
          `).get(email);

          if (existing) {
            return null;
          }

          const nextID = db.prepare(`
            SELECT COALESCE(MAX(CustomerID), 0) + 1 AS id
            FROM Customers
          `).get().id;

          db.prepare(`
            INSERT INTO Customers (
              CustomerID,
              FirstName,
              LastName,
              Email,
              Phone,
              PasswordHash,
              IsWorkoutClient
            )
            VALUES (?, ?, ?, ?, ?, ?, 0)
          `).run(
            nextID,
            firstName,
            lastName,
            email,
            phone,
            passwordHash
          );

          const customer = db.prepare(`
            SELECT
              CustomerID,
              FirstName,
              LastName,
              Email,
              Phone,
              IsWorkoutClient
            FROM Customers
            WHERE CustomerID = ?
          `).get(nextID);

          const session = createSession(
            db,
            nextID,
            "customer"
          );

          return {
            ...session,
            account: customerProfile(customer)
          };
        });

        const result = register.immediate();

        if (!result) {
          return res.status(409).json({
            error: "An account cannot be created with this email. Please log in or contact support."
          });
        }

        return res.status(201).json({
          message: "Account created successfully.",
          ...result
        });

      } catch (error) {
        console.error(
          "Registration error:",
          error.message
        );

        return res.status(500).json({
          error: "Unable to create your account."
        });
      }
    }
  );

  // ========================================
  // CUSTOMER LOGIN
  // ========================================

  router.post(
    "/login",
    authLimiter,
    async (req, res) => {
      try {
        const body = req.body || {};
        const email = normalizeEmail(body.Email);
        const password = body.Password;

        if (
          !validEmail(email) ||
          typeof password !== "string" ||
          password.length > 128
        ) {
          return res.status(400).json({
            error: "Valid email and password are required."
          });
        }

        const customer = db.prepare(`
          SELECT
            CustomerID,
            FirstName,
            LastName,
            Email,
            Phone,
            PasswordHash,
            IsWorkoutClient
          FROM Customers
          WHERE LOWER(Email) = ?
        `).get(email);

        const valid = await verifyPassword(
          password,
          customer?.PasswordHash ||
            await dummyHashPromise
        );

        if (
          !customer ||
          !customer.PasswordHash ||
          !valid
        ) {
          return res.status(401).json({
            error: "Invalid email or password."
          });
        }

        const session = createSession(
          db,
          customer.CustomerID,
          "customer"
        );

        return res.json({
          message: "Login successful.",
          ...session,
          account: customerProfile(customer)
        });

      } catch (error) {
        console.error(
          "Customer login error:",
          error.message
        );

        return res.status(500).json({
          error: "Unable to log in."
        });
      }
    }
  );

  // ========================================
  // ADMIN LOGIN
  // ========================================

  router.post(
    "/admin/login",
    authLimiter,
    async (req, res) => {
      try {
        const body = req.body || {};
        const email = normalizeEmail(body.Email);
        const password = body.Password;

        if (
          !validEmail(email) ||
          typeof password !== "string" ||
          password.length > 128
        ) {
          return res.status(400).json({
            error: "Valid email and password are required."
          });
        }

        const admin = db.prepare(`
          SELECT
            AdminID,
            FirstName,
            LastName,
            Email,
            PasswordHash,
            IsActive
          FROM AdminUsers
          WHERE Email = ?
        `).get(email);

        const valid = await verifyPassword(
          password,
          admin?.PasswordHash ||
            await dummyHashPromise
        );

        if (
          !admin ||
          admin.IsActive !== 1 ||
          !valid
        ) {
          return res.status(401).json({
            error: "Invalid email or password."
          });
        }

        const session = createSession(
          db,
          admin.AdminID,
          "admin"
        );

        return res.json({
          message: "Admin login successful.",
          ...session,
          account: adminProfile(admin)
        });

      } catch (error) {
        console.error(
          "Admin login error:",
          error.message
        );

        return res.status(500).json({
          error: "Unable to log in."
        });
      }
    }
  );

  // ========================================
  // CURRENT ACCOUNT
  // ========================================

  router.get(
    "/me",
    requireAuth(db),
    (req, res) => {
      return res.json({
        account: req.account
      });
    }
  );

  // ========================================
  // LOGOUT
  // ========================================

  router.post(
    "/logout",
    requireAuth(db),
    (req, res) => {
      try {
        revokeSession(db, req.authToken);

        return res.json({
          message: "Logged out successfully."
        });

      } catch (error) {
        console.error(
          "Logout error:",
          error.message
        );

        return res.status(500).json({
          error: "Unable to log out."
        });
      }
    }
  );

  return router;
};
