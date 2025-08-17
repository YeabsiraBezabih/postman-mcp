# Backend API Server

A comprehensive Express.js backend server with authentication, user management, content management, and analytics capabilities.

## 🚀 Features

### Core Features
- **Express.js** server with ES6 modules
- **Rate Limiting** with express-rate-limit
- **Request Logging** with Morgan
- **Security Headers** with Helmet
- **CORS** support
- **Compression** middleware
- **Input Validation** with express-validator
- **Comprehensive Error Handling**

### API Endpoints

#### 🔐 Authentication (`/api/auth`)
- `POST /login` - User login with session management
- `POST /register` - User registration
- `POST /logout` - User logout
- `GET /me` - Get current user profile
- `POST /refresh` - Refresh session token

#### 👥 Users (`/api/users`)
- `GET /` - List users with pagination, filtering, and search
- `GET /:id` - Get user by ID
- `POST /` - Create new user
- `PUT /:id` - Update user
- `DELETE /:id` - Delete user
- `GET /:id/activity` - Get user activity summary

#### 📝 Posts (`/api/posts`)
- `GET /` - List posts with filtering, sorting, and pagination
- `GET /:id` - Get post by ID
- `POST /` - Create new post
- `PUT /:id` - Update post
- `DELETE /:id` - Delete post
- `POST /:id/like` - Like/unlike post

#### 💬 Comments (`/api/comments`)
- `GET /` - List comments with filtering and pagination
- `GET /:id` - Get comment by ID
- `POST /` - Create new comment
- `PUT /:id` - Update comment
- `DELETE /:id` - Delete comment
- `POST /:id/like` - Like/unlike comment

#### 📁 Files (`/api/files`)
- `GET /` - List files with filtering, sorting, and pagination
- `GET /:id` - Get file by ID
- `POST /` - Upload new file
- `PUT /:id` - Update file metadata
- `DELETE /:id` - Delete file
- `POST /:id/download` - Record file download

#### 📊 Analytics (`/api/analytics`)
- `GET /overview` - System overview statistics
- `GET /users` - User analytics and demographics
- `GET /content` - Content performance metrics
- `GET /performance` - System performance metrics
- `GET /trends` - Trend analysis for various metrics
- `GET /reports` - Generate analytics reports

## 🛠️ Installation

```bash
# Install dependencies
npm install

# Start the server
npm start

# Start in development mode with auto-reload
npm run dev

# Run API tests
npm test
```

## ⚙️ Configuration

The server runs on port 8000 by default. You can change this by setting the `PORT` environment variable:

```bash
PORT=3000 npm start
```

## 🔒 Security Features

### Rate Limiting
- **General API**: 100 requests per 15 minutes
- **Authentication**: 5 requests per 15 minutes

### Security Headers
- Content Security Policy (CSP)
- Cross-Origin Resource Policy
- X-Frame-Options
- X-Content-Type-Options
- Referrer Policy

### Input Validation
- Email validation
- Password strength requirements
- File type restrictions
- Input sanitization

## 📊 Data Structure Examples

### User Object
```json
{
  "id": "1",
  "email": "admin@example.com",
  "name": "Admin User",
  "role": "admin",
  "status": "active",
  "profile": {
    "avatar": "https://example.com/avatars/admin.jpg",
    "bio": "System administrator",
    "location": "New York, NY",
    "website": "https://admin.example.com"
  },
  "preferences": {
    "notifications": true,
    "theme": "dark",
    "language": "en"
  },
  "createdAt": "2024-01-01T00:00:00.000Z",
  "updatedAt": "2024-01-15T10:30:00.000Z"
}
```

### Post Object
```json
{
  "id": "1",
  "title": "Getting Started with API Testing",
  "content": "API testing is an essential part...",
  "excerpt": "Learn the basics of API testing...",
  "author": {
    "id": "1",
    "name": "Admin User"
  },
  "status": "published",
  "tags": ["api-testing", "tutorial", "beginners"],
  "category": "tutorial",
  "featured": true,
  "stats": {
    "viewCount": 1250,
    "likeCount": 89,
    "commentCount": 23
  },
  "metadata": {
    "readingTime": 8,
    "wordCount": 1200
  }
}
```

### File Object
```json
{
  "id": "1",
  "filename": "api-testing-guide.pdf",
  "originalName": "API Testing Guide.pdf",
  "mimeType": "application/pdf",
  "size": 2048576,
  "url": "https://example.com/uploads/documents/api-testing-guide.pdf",
  "uploader": {
    "id": "1",
    "name": "Admin User"
  },
  "category": "document",
  "tags": ["api-testing", "guide", "pdf"],
  "description": "Comprehensive guide to API testing methodologies",
  "status": "active",
  "isPublic": true,
  "stats": {
    "downloadCount": 45,
    "viewCount": 120
  }
}
```

## 🧪 Testing

The server includes comprehensive test coverage:

```bash
# Run all tests
npm test

# Test specific functionality
npm run test:api
```

## 📝 API Response Format

All API responses follow a consistent format:

### Success Response
```json
{
  "success": true,
  "data": {
    // Response data here
  },
  "message": "Operation completed successfully"
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "message": "Error description",
    "code": "ERROR_CODE",
    "statusCode": 400,
    "timestamp": "2024-01-15T10:30:00.000Z",
    "path": "/api/endpoint",
    "method": "POST"
  }
}
```

### Paginated Response
```json
{
  "success": true,
  "data": {
    "items": [...],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 100,
      "totalPages": 10,
      "hasNext": true,
      "hasPrev": false
    }
  }
}
```

## 🔧 Development

### Project Structure
```
backend/
├── index.js              # Main server file
├── package.json          # Dependencies and scripts
├── routes/               # Route handlers
│   ├── auth.js          # Authentication routes
│   ├── users.js         # User management routes
│   ├── posts.js         # Post management routes
│   ├── comments.js      # Comment management routes
│   ├── files.js         # File management routes
│   └── analytics.js     # Analytics routes
├── test-backend.js      # API test script
└── README.md            # This file
```

### Adding New Routes
1. Create a new route file in the `routes/` directory
2. Import and mount the route in `index.js`
3. Add appropriate validation and error handling
4. Update this README with new endpoint documentation

## 🚀 Deployment

The server is production-ready with:
- Environment variable configuration
- Comprehensive error handling
- Security middleware
- Performance optimization
- Logging and monitoring

### Environment Variables
- `PORT` - Server port (default: 8000)
- `NODE_ENV` - Environment mode (development/production)

### Production Considerations
- Use a process manager (PM2, Forever)
- Set up reverse proxy (Nginx)
- Configure SSL/TLS
- Set up monitoring and logging
- Use environment-specific configurations

## 📞 Support

For questions or issues:
1. Check the API documentation
2. Review the test examples
3. Check server logs for errors
4. Verify request/response formats

## 📄 License

MIT License - see LICENSE file for details.

