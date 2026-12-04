/**
 * @file User & Auth Service ("The Brain")
 * @description Centralizes user authentication, registration, and profile management business logic.
 * Isolated from raw SQL syntax and HTTP req/res objects.
 * @module services/userService
 */

const authService = require("./authService");
const userRepository = require("../repositories/userRepository");
const watchlistRepository = require("../repositories/watchlistRepository");

/**
 * Create a structured service error with HTTP status code.
 * @param {string} message
 * @param {number} status
 * @returns {Error}
 */
function createServiceError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Authenticate a user by username/email and password.
 * @param {string} identifier
 * @param {string} password
 * @returns {Promise<{ user: Object, token: string }>}
 */
async function loginUser(identifier, password) {
  if (!identifier || !password) {
    throw createServiceError("Username/email and password are required.", 400);
  }

  const user = await userRepository.findByUsernameOrEmail(identifier);
  if (!user) {
    throw createServiceError("Invalid username or password.", 401);
  }

  const isValid = authService.verifyPassword(password, user.password_hash, user.password_salt);
  if (!isValid) {
    throw createServiceError("Invalid username or password.", 401);
  }

  const token = authService.signToken({
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
  });

  return {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
    },
    token,
  };
}

/**
 * Register a new TRADER user and seed their default watchlist.
 * @param {Object} params
 * @param {string} params.username
 * @param {string} params.email
 * @param {string} params.password
 * @returns {Promise<{ user: Object, token: string }>}
 */
async function registerUser({ username, email, password }) {
  if (!username || !email || !password) {
    throw createServiceError("All fields are required.", 400);
  }
  if (password.length < 6) {
    throw createServiceError("Password must be at least 6 characters.", 400);
  }

  const existing = await userRepository.findExistingByUsernameOrEmail(username, email);
  if (existing) {
    throw createServiceError("Username or email is already registered.", 409);
  }

  const { hash, salt } = authService.hashPassword(password);
  const newUserId = await userRepository.createUser({
    username,
    email,
    passwordHash: hash,
    passwordSalt: salt,
  });

  // Seed default watchlist (BTC/USDT, ETH/USDT, SOL/USDT) for new trader
  try {
    const defaultAssets = await watchlistRepository.findDefaultWatchlistAssets();
    for (let i = 0; i < defaultAssets.length; i++) {
      await watchlistRepository.addWatchlistItem(newUserId, defaultAssets[i].id, i);
    }
  } catch (seedErr) {
    console.warn("Notice: Could not seed default watchlist for new user:", seedErr.message);
  }

  const token = authService.signToken({
    id: newUserId,
    username,
    email,
    role: "TRADER",
  });

  return {
    user: {
      id: newUserId,
      username,
      email,
      role: "TRADER",
    },
    token,
  };
}

/**
 * Fetch public profile for a user ID.
 * @param {number} userId
 * @returns {Promise<Object>}
 */
async function getUserProfile(userId) {
  const user = await userRepository.findPublicById(userId);
  if (!user) {
    throw createServiceError("User not found", 404);
  }
  return user;
}

/**
 * Update a user's username, email, and optionally password.
 * @param {number} userId
 * @param {Object} params
 * @returns {Promise<{ user: Object, token: string }>}
 */
async function updateUserProfile(userId, { username, email, currentPassword, newPassword }) {
  if (!username || !email) {
    throw createServiceError("Username and email are required.", 400);
  }

  const duplicate = await userRepository.findDuplicateUser(username, email, userId);
  if (duplicate) {
    throw createServiceError("Username or email is already taken by another account.", 409);
  }

  let passwordHash;
  let passwordSalt;

  if (newPassword && newPassword.trim() !== "") {
    if (newPassword.length < 6) {
      throw createServiceError("New password must be at least 6 characters.", 400);
    }
    if (!currentPassword) {
      throw createServiceError("Current password is required to set a new password.", 400);
    }

    const creds = await userRepository.findCredentialsById(userId);
    if (!creds) {
      throw createServiceError("User not found.", 404);
    }

    const isValid = authService.verifyPassword(currentPassword, creds.password_hash, creds.password_salt);
    if (!isValid) {
      throw createServiceError("Incorrect current password.", 401);
    }

    const hashed = authService.hashPassword(newPassword);
    passwordHash = hashed.hash;
    passwordSalt = hashed.salt;
  }

  await userRepository.updateUserProfile(userId, {
    username,
    email,
    passwordHash,
    passwordSalt,
  });

  const updatedUser = await userRepository.findPublicById(userId);
  const token = authService.signToken({
    id: updatedUser.id,
    username: updatedUser.username,
    email: updatedUser.email,
    role: updatedUser.role,
  });

  return { user: updatedUser, token };
}

module.exports = {
  loginUser,
  registerUser,
  getUserProfile,
  updateUserProfile,
};
