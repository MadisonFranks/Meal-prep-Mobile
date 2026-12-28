
const Database = require("better-sqlite3");
const path = require("node:path");
const readline = require("node:readline/promises");
const { Writable } = require("node:stream");

const {
  validatePassword,
  hashPassword
} = require("./auth");

let muted = false;

const output = new Writable({
  write(chunk, encoding, callback) {
    if (!muted) {
      process.stdout.write(chunk);
    }

    callback();
  }
});

const rl = readline.createInterface({
  input: process.stdin,
  output,
  terminal: true
});

async function askPassword(prompt) {
  process.stdout.write(prompt);
  muted = true;

  try {
    return await rl.question("");
  } finally {
    muted = false;
    process.stdout.write("\n");
  }
}

async function main() {
  let db;

  try {
    console.log("==============================");
    console.log("MACRO ACADEMY");
    console.log("ADMIN ACCOUNT CREATION");
    console.log("==============================");

    const firstName = (
      await rl.question("First name: ")
    ).trim();

    const lastName = (
      await rl.question("Last name: ")
    ).trim();

    const email = (
      await rl.question("Email address: ")
    ).trim().toLowerCase();

    if (
      !firstName ||
      !lastName ||
      firstName.length > 50 ||
      lastName.length > 50
    ) {
      throw new Error(
        "Valid first and last names are required."
      );
    }

    if (
      email.length > 100 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      throw new Error(
        "Please enter a valid email address."
      );
    }

    db = new Database(
      path.join(__dirname, "..", "mealprep.db"),
      { fileMustExist: true }
    );

    db.pragma("foreign_keys = ON");

    const existing = db.prepare(`
      SELECT AdminID
      FROM AdminUsers
      WHERE Email = ?
    `).get(email);

    if (existing) {
      throw new Error(
        "An administrator with this email already exists."
      );
    }

    const password = await askPassword(
      "Password (minimum 12 characters): "
    );

    const passwordError = validatePassword(password);

    if (passwordError) {
      throw new Error(passwordError);
    }

    const confirmation = await askPassword(
      "Confirm password: "
    );

    if (password !== confirmation) {
      throw new Error("Passwords do not match.");
    }

    console.log("\nCreating administrator account...");

    const passwordHash = await hashPassword(password);

    const result = db.prepare(`
      INSERT INTO AdminUsers (
        FirstName,
        LastName,
        Email,
        PasswordHash,
        IsActive
      )
      VALUES (?, ?, ?, ?, 1)
    `).run(
      firstName,
      lastName,
      email,
      passwordHash
    );

    console.log("==============================");
    console.log("ADMIN ACCOUNT CREATED");
    console.log("==============================");
    console.log("Admin ID:", result.lastInsertRowid);
    console.log("Name:", firstName, lastName);
    console.log("Email:", email);
    console.log("Status: Active");
    console.log("Password: Securely hashed");
    console.log("==============================");

  } catch (error) {
    console.error("\nERROR:", error.message);
    process.exitCode = 1;

  } finally {
    rl.close();

    if (db) {
      db.close();
    }
  }
}

main();
