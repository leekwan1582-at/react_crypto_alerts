/**
 * @file User Repository ("The Vault")
 * @description Encapsulates all raw SQL queries for the `users` table.
 * Zero business logic, validation, or HTTP handling allowed.
 * @module repositories/userRepository
 */

const pool = require("../config/db");

/**
 * Find a user by username or email (includes password hash & salt for authentication).
 * @param {string} identifier - Username or email.
 * @returns {Promise<Object|null>}
 */
async function findByUsernameOrEmail(identifier) {
  const [rows] = await pool.query(
    "SELECT id, username, email, password_hash, password_salt, role FROM users WHERE username = ? OR email = ?",
    [identifier, identifier]
  );
  return rows[0] || null;
}

/**
 * Check if a user exists with the given username or email.
 * @param {string} username
 * @param {string} email
 * @returns {Promise<Object|null>}
 */
async function findExistingByUsernameOrEmail(username, email) {
  const [rows] = await pool.query(
    "SELECT id FROM users WHERE username = ? OR email = ?",
    [username, email]
  );
  return rows[0] || null;
}

/**
 * Check if another user (excluding `excludeUserId`) already uses the username or email.
 * @param {string} username
 * @param {string} email
 * @param {number} excludeUserId
 * @returns {Promise<Object|null>}
 */
async function findDuplicateUser(username, email, excludeUserId) {
  const [rows] = await pool.query(
    "SELECT id FROM users WHERE (username = ? OR email = ?) AND id != ?",
    [username, email, excludeUserId]
  );
  return rows[0] || null;
}

/**
 * Find a user's public profile by ID.
 * @param {number} userId
 * @returns {Promise<Object|null>}
 */
async function findPublicById(userId) {
  const [rows] = await pool.query(
    "SELECT id, username, email, role, created_at FROM users WHERE id = ?",
    [userId]
  );
  return rows[0] || null;
}

/**
 * Find a user's password credentials by ID.
 * @param {number} userId
 * @returns {Promise<Object|null>}
 */
async function findCredentialsById(userId) {
  const [rows] = await pool.query(
    "SELECT password_hash, password_salt FROM users WHERE id = ?",
    [userId]
  );
  return rows[0] || null;
}

/**
 * Create a new TRADER user.
 * @param {Object} params
 * @param {string} params.username
 * @param {string} params.email
 * @param {string} params.passwordHash
 * @param {string} params.passwordSalt
 * @returns {Promise<number>} Inserted user ID.
 */
async function createUser({ username, email, passwordHash, passwordSalt }) {
  const [result] = await pool.query(
    "INSERT INTO users (username, email, password_hash, password_salt, role) VALUES (?, ?, ?, ?, 'TRADER')",
    [username, email, passwordHash, passwordSalt]
  );
  return result.insertId;
}

/**
 * Update a user's username, email, and optionally password credentials.
 * @param {number} userId
 * @param {Object} params
 * @param {string} params.username
 * @param {string} params.email
 * @param {string} [params.passwordHash]
 * @param {string} [params.passwordSalt]
 * @returns {Promise<void>}
 */
async function updateUserProfile(userId, { username, email, passwordHash, passwordSalt }) {
  if (passwordHash && passwordSalt) {
    await pool.query(
      "UPDATE users SET username = ?, email = ?, password_hash = ?, password_salt = ? WHERE id = ?",
      [username, email, passwordHash, passwordSalt, userId]
    );
  } else {
    await pool.query(
      "UPDATE users SET username = ?, email = ? WHERE id = ?",
      [username, email, userId]
    );
  }
}

/**
 * List users for dropdowns (all users for ADMIN, or single user for TRADER).
 * @param {boolean} isAdmin
 * @param {number} currentUserId
 * @returns {Promise<Array<Object>>}
 */
async function listUsersForSelection(isAdmin, currentUserId) {
  const [rows] = isAdmin
    ? await pool.query("SELECT id, username, email FROM users ORDER BY username ASC")
    : await pool.query("SELECT id, username, email FROM users WHERE id = ?", [currentUserId]);
  return rows;
}

module.exports = {
  findByUsernameOrEmail,
  findExistingByUsernameOrEmail,
  findDuplicateUser,
  findPublicById,
  findCredentialsById,
  createUser,
  updateUserProfile,
  listUsersForSelection,
};
