import express from 'express';
import { body, validationResult, query } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Mock users database
let users = [
  {
    id: '1',
    email: 'admin@example.com',
    name: 'Admin User',
    role: 'admin',
    status: 'active',
    profile: {
      avatar: 'https://example.com/avatars/admin.jpg',
      bio: 'System administrator',
      location: 'New York, NY',
      website: 'https://admin.example.com'
    },
    preferences: {
      notifications: true,
      theme: 'dark',
      language: 'en'
    },
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-15T10:30:00.000Z',
    lastLogin: '2024-01-15T10:30:00.000Z'
  },
  {
    id: '2',
    email: 'user@example.com',
    name: 'Regular User',
    role: 'user',
    status: 'active',
    profile: {
      avatar: 'https://example.com/avatars/user.jpg',
      bio: 'Regular user account',
      location: 'San Francisco, CA',
      website: null
    },
    preferences: {
      notifications: false,
      theme: 'light',
      language: 'en'
    },
    createdAt: '2024-01-02T00:00:00.000Z',
    updatedAt: '2024-01-14T15:45:00.000Z',
    lastLogin: '2024-01-14T15:45:00.000Z'
  },
  {
    id: '3',
    email: 'moderator@example.com',
    name: 'Moderator User',
    role: 'moderator',
    status: 'active',
    profile: {
      avatar: 'https://example.com/avatars/moderator.jpg',
      bio: 'Content moderator',
      location: 'Chicago, IL',
      website: 'https://moderator.example.com'
    },
    preferences: {
      notifications: true,
      theme: 'auto',
      language: 'en'
    },
    createdAt: '2024-01-03T00:00:00.000Z',
    updatedAt: '2024-01-13T12:20:00.000Z',
    lastLogin: '2024-01-13T12:20:00.000Z'
  }
];

/**
 * @route GET /api/users
 * @desc Get all users with pagination and filtering
 * @access Public
 */
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('role').optional().isIn(['admin', 'user', 'moderator']),
  query('status').optional().isIn(['active', 'inactive', 'suspended']),
  query('search').optional().trim()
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

    const { page = 1, limit = 10, role, status, search } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    // Filter users
    let filteredUsers = [...users];

    if (role) {
      filteredUsers = filteredUsers.filter(user => user.role === role);
    }

    if (status) {
      filteredUsers = filteredUsers.filter(user => user.status === status);
    }

    if (search) {
      const searchLower = search.toLowerCase();
      filteredUsers = filteredUsers.filter(user => 
        user.name.toLowerCase().includes(searchLower) ||
        user.email.toLowerCase().includes(searchLower) ||
        user.profile.bio?.toLowerCase().includes(searchLower)
      );
    }

    // Calculate pagination
    const totalUsers = filteredUsers.length;
    const totalPages = Math.ceil(totalUsers / limitNum);
    const startIndex = (pageNum - 1) * limitNum;
    const endIndex = startIndex + limitNum;
    const paginatedUsers = filteredUsers.slice(startIndex, endIndex);

    // Remove sensitive information
    const safeUsers = paginatedUsers.map(user => ({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      profile: user.profile,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLogin: user.lastLogin
    }));

    res.json({
      success: true,
      data: {
        users: safeUsers,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalUsers,
          totalPages,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      },
      message: `Retrieved ${safeUsers.length} users`
    });

  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching users',
        code: 'USERS_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route GET /api/users/:id
 * @desc Get user by ID
 * @access Public
 */
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const user = users.find(u => u.id === id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND'
        }
      });
    }

    // Remove sensitive information
    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      profile: user.profile,
      preferences: user.preferences,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLogin: user.lastLogin
    };

    res.json({
      success: true,
      data: {
        user: safeUser
      }
    });

  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching user',
        code: 'USER_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/users
 * @desc Create a new user
 * @access Private (Admin only in real app)
 */
router.post('/', [
  body('email').isEmail().normalizeEmail(),
  body('name').trim().isLength({ min: 2, max: 50 }),
  body('role').isIn(['user', 'moderator', 'admin']),
  body('profile.bio').optional().trim().isLength({ max: 500 }),
  body('profile.location').optional().trim().isLength({ max: 100 }),
  body('profile.website').optional().isURL(),
  body('preferences.notifications').optional().isBoolean(),
  body('preferences.theme').optional().isIn(['light', 'dark', 'auto']),
  body('preferences.language').optional().isIn(['en', 'es', 'fr', 'de'])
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

    const { email, name, role, profile = {}, preferences = {} } = req.body;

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
      name,
      role,
      status: 'active',
      profile: {
        avatar: `https://example.com/avatars/${role}.jpg`,
        bio: profile.bio || '',
        location: profile.location || '',
        website: profile.website || null,
        ...profile
      },
      preferences: {
        notifications: preferences.notifications ?? true,
        theme: preferences.theme || 'light',
        language: preferences.language || 'en',
        ...preferences
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastLogin: null
    };

    users.push(newUser);

    // Remove sensitive information from response
    const safeUser = {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
      status: newUser.status,
      profile: newUser.profile,
      preferences: newUser.preferences,
      createdAt: newUser.createdAt,
      updatedAt: newUser.updatedAt
    };

    res.status(201).json({
      success: true,
      data: {
        user: safeUser
      },
      message: 'User created successfully'
    });

  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while creating user',
        code: 'USER_CREATE_ERROR'
      }
    });
  }
});

/**
 * @route PUT /api/users/:id
 * @desc Update user by ID
 * @access Private (Admin or self)
 */
router.put('/:id', [
  body('name').optional().trim().isLength({ min: 2, max: 50 }),
  body('role').optional().isIn(['user', 'moderator', 'admin']),
  body('status').optional().isIn(['active', 'inactive', 'suspended']),
  body('profile.bio').optional().trim().isLength({ max: 500 }),
  body('profile.location').optional().trim().isLength({ max: 100 }),
  body('profile.website').optional().isURL(),
  body('preferences.notifications').optional().isBoolean(),
  body('preferences.theme').optional().isIn(['light', 'dark', 'auto']),
  body('preferences.language').optional().isIn(['en', 'es', 'fr', 'de'])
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

    const { id } = req.params;
    const userIndex = users.findIndex(u => u.id === id);

    if (userIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND'
        }
      });
    }

    const user = users[userIndex];
    const updateData = req.body;

    // Update user fields
    if (updateData.name) user.name = updateData.name;
    if (updateData.role) user.role = updateData.role;
    if (updateData.status) user.status = updateData.status;

    // Update profile
    if (updateData.profile) {
      user.profile = { ...user.profile, ...updateData.profile };
    }

    // Update preferences
    if (updateData.preferences) {
      user.preferences = { ...user.preferences, ...updateData.preferences };
    }

    user.updatedAt = new Date().toISOString();

    // Remove sensitive information from response
    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      status: user.status,
      profile: user.profile,
      preferences: user.preferences,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLogin: user.lastLogin
    };

    res.json({
      success: true,
      data: {
        user: safeUser
      },
      message: 'User updated successfully'
    });

  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while updating user',
        code: 'USER_UPDATE_ERROR'
      }
    });
  }
});

/**
 * @route DELETE /api/users/:id
 * @desc Delete user by ID
 * @access Private (Admin only)
 */
router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const userIndex = users.findIndex(u => u.id === id);

    if (userIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND'
        }
      });
    }

    const deletedUser = users.splice(userIndex, 1)[0];

    res.json({
      success: true,
      data: {
        user: {
          id: deletedUser.id,
          email: deletedUser.email,
          name: deletedUser.name
        }
      },
      message: 'User deleted successfully'
    });

  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while deleting user',
        code: 'USER_DELETE_ERROR'
      }
    });
  }
});

/**
 * @route GET /api/users/:id/activity
 * @desc Get user activity summary
 * @access Private
 */
router.get('/:id/activity', (req, res) => {
  try {
    const { id } = req.params;
    const user = users.find(u => u.id === id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'User not found',
          code: 'USER_NOT_FOUND'
        }
      });
    }

    // Mock activity data
    const activity = {
      userId: user.id,
      lastLogin: user.lastLogin,
      totalLogins: Math.floor(Math.random() * 100) + 10,
      postsCreated: Math.floor(Math.random() * 50) + 5,
      commentsMade: Math.floor(Math.random() * 200) + 20,
      filesUploaded: Math.floor(Math.random() * 30) + 3,
      lastActivity: user.lastLogin || user.updatedAt,
      activityStreak: Math.floor(Math.random() * 30) + 1
    };

    res.json({
      success: true,
      data: {
        activity
      }
    });

  } catch (error) {
    console.error('Get user activity error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching user activity',
        code: 'USER_ACTIVITY_ERROR'
      }
    });
  }
});

export default router;

