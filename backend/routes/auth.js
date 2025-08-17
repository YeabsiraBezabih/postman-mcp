import express from 'express';
import { body, validationResult } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Mock user database
const users = [
  {
    id: '1',
    email: 'admin@example.com',
    password: '$2b$10$hashedpassword123', // In real app, this would be bcrypt hashed
    name: 'Admin User',
    role: 'admin',
    createdAt: '2024-01-01T00:00:00.000Z',
    lastLogin: '2024-01-15T10:30:00.000Z'
  },
  {
    id: '2',
    email: 'user@example.com',
    password: '$2b$10$hashedpassword456',
    name: 'Regular User',
    role: 'user',
    createdAt: '2024-01-02T00:00:00.000Z',
    lastLogin: '2024-01-14T15:45:00.000Z'
  }
];

// Mock sessions
const sessions = new Map();

/**
 * @route POST /api/auth/login
 * @desc Authenticate user and return JWT token
 * @access Public
 */
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 })
], (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation failed',
          details: errors.array()
        }
      });
    }

    const { email, password } = req.body;

    // Find user
    const user = users.find(u => u.email === email);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    }

    // In real app, verify password with bcrypt
    if (password !== 'password123') { // Mock password check
      return res.status(401).json({
        success: false,
        error: {
          message: 'Invalid credentials',
          code: 'INVALID_CREDENTIALS'
        }
      });
    }

    // Generate session token
    const sessionToken = uuidv4();
    const sessionData = {
      userId: user.id,
      email: user.email,
      role: user.role,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() // 24 hours
    };

    sessions.set(sessionToken, sessionData);

    // Update last login
    user.lastLogin = new Date().toISOString();

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          lastLogin: user.lastLogin
        },
        session: {
          token: sessionToken,
          expiresAt: sessionData.expiresAt
        }
      },
      message: 'Login successful'
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error during login',
        code: 'LOGIN_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/auth/register
 * @desc Register a new user
 * @access Public
 */
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }),
  body('name').trim().isLength({ min: 2, max: 50 }),
  body('role').optional().isIn(['user', 'moderator'])
], (req, res) => {
  try {
    // Check validation errors
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation failed',
          details: errors.array()
        }
      });
    }

    const { email, password, name, role = 'user' } = req.body;

    // Check if user already exists
    if (users.find(u => u.email === email)) {
      return res.status(409).json({
        success: false,
        error: {
          message: 'User with this email already exists',
          code: 'USER_EXISTS'
        }
      });
    }

    // Create new user
    const newUser = {
      id: uuidv4(),
      email,
      password: `$2b$10$hashed${password}`, // In real app, hash with bcrypt
      name,
      role,
      createdAt: new Date().toISOString(),
      lastLogin: null
    };

    users.push(newUser);

    res.status(201).json({
      success: true,
      data: {
        user: {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
          role: newUser.role,
          createdAt: newUser.createdAt
        }
      },
      message: 'User registered successfully'
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error during registration',
        code: 'REGISTRATION_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/auth/logout
 * @desc Logout user and invalidate session
 * @access Private
 */
router.post('/logout', (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'No valid session token provided',
          code: 'NO_TOKEN'
        }
      });
    }

    const token = authHeader.substring(7);
    
    if (sessions.has(token)) {
      sessions.delete(token);
    }

    res.json({
      success: true,
      message: 'Logout successful'
    });

  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error during logout',
        code: 'LOGOUT_ERROR'
      }
    });
  }
});

/**
 * @route GET /api/auth/me
 * @desc Get current user profile
 * @access Private
 */
router.get('/me', (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'No valid session token provided',
          code: 'NO_TOKEN'
        }
      });
    }

    const token = authHeader.substring(7);
    const session = sessions.get(token);

    if (!session) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Invalid or expired session',
          code: 'INVALID_SESSION'
        }
      });
    }

    const user = users.find(u => u.id === session.userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND'
        }
      });
    }

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          createdAt: user.createdAt,
          lastLogin: user.lastLogin
        }
      }
    });

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching profile',
        code: 'PROFILE_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/auth/refresh
 * @desc Refresh session token
 * @access Private
 */
router.post('/refresh', (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'No valid session token provided',
          code: 'NO_TOKEN'
        }
      });
    }

    const token = authHeader.substring(7);
    const session = sessions.get(token);

    if (!session) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Invalid or expired session',
          code: 'INVALID_SESSION'
        }
      });
    }

    // Generate new token
    const newToken = uuidv4();
    const newSessionData = {
      ...session,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    };

    // Remove old session and add new one
    sessions.delete(token);
    sessions.set(newToken, newSessionData);

    res.json({
      success: true,
      data: {
        session: {
          token: newToken,
          expiresAt: newSessionData.expiresAt
        }
      },
      message: 'Session refreshed successfully'
    });

  } catch (error) {
    console.error('Refresh token error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while refreshing token',
        code: 'REFRESH_ERROR'
      }
    });
  }
});

export default router;

