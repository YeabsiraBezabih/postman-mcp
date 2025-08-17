import express from 'express';
import { body, validationResult, query } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Mock files database
let files = [
  {
    id: '1',
    filename: 'api-testing-guide.pdf',
    originalName: 'API Testing Guide.pdf',
    mimeType: 'application/pdf',
    size: 2048576, // 2MB
    path: '/uploads/documents/api-testing-guide.pdf',
    url: 'https://example.com/uploads/documents/api-testing-guide.pdf',
    uploaderId: '1',
    uploaderName: 'Admin User',
    category: 'document',
    tags: ['api-testing', 'guide', 'pdf'],
    description: 'Comprehensive guide to API testing methodologies',
    status: 'active',
    downloadCount: 45,
    viewCount: 120,
    isPublic: true,
    metadata: {
      pages: 24,
      author: 'Admin User',
      version: '1.0',
      language: 'en'
    },
    createdAt: '2024-01-10T09:00:00.000Z',
    updatedAt: '2024-01-15T14:20:00.000Z'
  },
  {
    id: '2',
    filename: 'postman-collection.json',
    originalName: 'Sample API Collection.json',
    mimeType: 'application/json',
    size: 15360, // 15KB
    path: '/uploads/collections/postman-collection.json',
    url: 'https://example.com/uploads/collections/postman-collection.json',
    uploaderId: '2',
    uploaderName: 'Regular User',
    category: 'collection',
    tags: ['postman', 'api', 'collection'],
    description: 'Sample Postman collection for testing REST APIs',
    status: 'active',
    downloadCount: 23,
    viewCount: 67,
    isPublic: true,
    metadata: {
      endpoints: 12,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      version: '2.1'
    },
    createdAt: '2024-01-12T11:00:00.000Z',
    updatedAt: '2024-01-14T16:45:00.000Z'
  },
  {
    id: '3',
    filename: 'performance-test-results.csv',
    originalName: 'Performance Test Results.csv',
    mimeType: 'text/csv',
    size: 51200, // 50KB
    path: '/uploads/data/performance-test-results.csv',
    url: 'https://example.com/uploads/data/performance-test-results.csv',
    uploaderId: '3',
    uploaderName: 'Moderator User',
    category: 'data',
    tags: ['performance', 'testing', 'csv'],
    description: 'Results from API performance testing sessions',
    status: 'active',
    downloadCount: 8,
    viewCount: 34,
    isPublic: false,
    metadata: {
      rows: 150,
      columns: 8,
      format: 'CSV'
    },
    createdAt: '2024-01-15T13:00:00.000Z',
    updatedAt: '2024-01-15T13:00:00.000Z'
  }
];

/**
 * @route GET /api/files
 * @desc Get all files with pagination, filtering, and sorting
 * @access Public
 */
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
  query('category').optional().trim(),
  query('uploaderId').optional().trim(),
  query('status').optional().isIn(['active', 'inactive', 'deleted']),
  query('search').optional().trim(),
  query('sort').optional().isIn(['newest', 'oldest', 'popular', 'size']),
  query('isPublic').optional().isBoolean()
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

    const { 
      page = 1, 
      limit = 10, 
      category, 
      uploaderId, 
      status, 
      search, 
      sort = 'newest',
      isPublic
    } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    // Filter files
    let filteredFiles = [...files];

    if (category) {
      filteredFiles = filteredFiles.filter(file => file.category === category);
    }

    if (uploaderId) {
      filteredFiles = filteredFiles.filter(file => file.uploaderId === uploaderId);
    }

    if (status) {
      filteredFiles = filteredFiles.filter(file => file.status === status);
    }

    if (search) {
      const searchLower = search.toLowerCase();
      filteredFiles = filteredFiles.filter(file => 
        file.filename.toLowerCase().includes(searchLower) ||
        file.originalName.toLowerCase().includes(searchLower) ||
        file.description.toLowerCase().includes(searchLower) ||
        file.tags.some(tag => tag.toLowerCase().includes(searchLower))
      );
    }

    if (isPublic !== undefined) {
      const isPublicBool = isPublic === 'true';
      filteredFiles = filteredFiles.filter(file => file.isPublic === isPublicBool);
    }

    // Sort files
    switch (sort) {
      case 'newest':
        filteredFiles.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      case 'oldest':
        filteredFiles.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        break;
      case 'popular':
        filteredFiles.sort((a, b) => b.downloadCount - a.downloadCount);
        break;
      case 'size':
        filteredFiles.sort((a, b) => b.size - a.size);
        break;
    }

    // Calculate pagination
    const totalFiles = filteredFiles.length;
    const totalPages = Math.ceil(totalFiles / limitNum);
    const startIndex = (pageNum - 1) * limitNum;
    const endIndex = startIndex + limitNum;
    const paginatedFiles = filteredFiles.slice(startIndex, endIndex);

    // Format response data
    const formattedFiles = paginatedFiles.map(file => ({
      id: file.id,
      filename: file.filename,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      url: file.url,
      uploader: {
        id: file.uploaderId,
        name: file.uploaderName
      },
      category: file.category,
      tags: file.tags,
      description: file.description,
      status: file.status,
      isPublic: file.isPublic,
      stats: {
        downloadCount: file.downloadCount,
        viewCount: file.viewCount
      },
      metadata: file.metadata,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt
    }));

    res.json({
      success: true,
      data: {
        files: formattedFiles,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalFiles,
          totalPages,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        },
        filters: {
          category,
          uploaderId,
          status,
          search,
          sort,
          isPublic
        }
      },
      message: `Retrieved ${formattedFiles.length} files`
    });

  } catch (error) {
    console.error('Get files error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching files',
        code: 'FILES_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route GET /api/files/:id
 * @desc Get file by ID
 * @access Public
 */
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const file = files.find(f => f.id === id);

    if (!file) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'File not found',
          code: 'FILE_NOT_FOUND'
        }
      });
    }

    // Increment view count
    file.viewCount++;

    // Format response data
    const formattedFile = {
      id: file.id,
      filename: file.filename,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      path: file.path,
      url: file.url,
      uploader: {
        id: file.uploaderId,
        name: file.uploaderName
      },
      category: file.category,
      tags: file.tags,
      description: file.description,
      status: file.status,
      isPublic: file.isPublic,
      stats: {
        downloadCount: file.downloadCount,
        viewCount: file.viewCount
      },
      metadata: file.metadata,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt
    };

    res.json({
      success: true,
      data: {
        file: formattedFile
      }
    });

  } catch (error) {
    console.error('Get file error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching file',
        code: 'FILE_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/files
 * @desc Upload a new file
 * @access Private
 */
router.post('/', [
  body('filename').trim().notEmpty(),
  body('originalName').trim().notEmpty(),
  body('mimeType').trim().notEmpty(),
  body('size').isInt({ min: 1 }),
  body('category').isIn(['document', 'image', 'video', 'audio', 'collection', 'data', 'archive']),
  body('description').optional().trim().isLength({ max: 500 }),
  body('tags').optional().isArray(),
  body('tags.*').optional().trim().isLength({ min: 2, max: 20 }),
  body('isPublic').optional().isBoolean()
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

    const { 
      filename, 
      originalName, 
      mimeType, 
      size, 
      category, 
      description = '', 
      tags = [], 
      isPublic = true 
    } = req.body;

    // Mock uploader data (in real app, get from authenticated user)
    const uploaderId = '1';
    const uploaderName = 'Admin User';

    // Generate file path and URL
    const filePath = `/uploads/${category}/${filename}`;
    const fileUrl = `https://example.com${filePath}`;

    // Create new file record
    const newFile = {
      id: uuidv4(),
      filename,
      originalName,
      mimeType,
      size: parseInt(size),
      path: filePath,
      url: fileUrl,
      uploaderId,
      uploaderName,
      category,
      tags: tags.filter(tag => tag && tag.trim()),
      description,
      status: 'active',
      downloadCount: 0,
      viewCount: 0,
      isPublic,
      metadata: {
        uploadedAt: new Date().toISOString(),
        fileType: mimeType.split('/')[1] || 'unknown'
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    files.push(newFile);

    // Format response data
    const formattedFile = {
      id: newFile.id,
      filename: newFile.filename,
      originalName: newFile.originalName,
      mimeType: newFile.mimeType,
      size: newFile.size,
      url: newFile.url,
      uploader: {
        id: newFile.uploaderId,
        name: newFile.uploaderName
      },
      category: newFile.category,
      tags: newFile.tags,
      description: newFile.description,
      status: newFile.status,
      isPublic: newFile.isPublic,
      stats: {
        downloadCount: newFile.downloadCount,
        viewCount: newFile.viewCount
      },
      metadata: newFile.metadata,
      createdAt: newFile.createdAt,
      updatedAt: newFile.updatedAt
    };

    res.status(201).json({
      success: true,
      data: {
        file: formattedFile
      },
      message: 'File uploaded successfully'
    });

  } catch (error) {
    console.error('Upload file error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while uploading file',
        code: 'FILE_UPLOAD_ERROR'
      }
    });
  }
});

/**
 * @route PUT /api/files/:id
 * @desc Update file by ID
 * @access Private (Uploader or Admin)
 */
router.put('/:id', [
  body('description').optional().trim().isLength({ max: 500 }),
  body('tags').optional().isArray(),
  body('tags.*').optional().trim().isLength({ min: 2, max: 20 }),
  body('category').optional().isIn(['document', 'image', 'video', 'audio', 'collection', 'data', 'archive']),
  body('status').optional().isIn(['active', 'inactive', 'deleted']),
  body('isPublic').optional().isBoolean()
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
    const fileIndex = files.findIndex(f => f.id === id);

    if (fileIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'File not found',
          code: 'FILE_NOT_FOUND'
        }
      });
    }

    const file = files[fileIndex];
    const updateData = req.body;

    // Update file fields
    if (updateData.description !== undefined) file.description = updateData.description;
    if (updateData.tags) file.tags = updateData.tags.filter(tag => tag && tag.trim());
    if (updateData.category) file.category = updateData.category;
    if (updateData.status) file.status = updateData.status;
    if (updateData.isPublic !== undefined) file.isPublic = updateData.isPublic;

    file.updatedAt = new Date().toISOString();

    // Format response data
    const formattedFile = {
      id: file.id,
      filename: file.filename,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      url: file.url,
      uploader: {
        id: file.uploaderId,
        name: file.uploaderName
      },
      category: file.category,
      tags: file.tags,
      description: file.description,
      status: file.status,
      isPublic: file.isPublic,
      stats: {
        downloadCount: file.downloadCount,
        viewCount: file.viewCount
      },
      metadata: file.metadata,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt
    };

    res.json({
      success: true,
      data: {
        file: formattedFile
      },
      message: 'File updated successfully'
    });

  } catch (error) {
    console.error('Update file error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while updating file',
        code: 'FILE_UPDATE_ERROR'
      }
    });
  }
});

/**
 * @route DELETE /api/files/:id
 * @desc Delete file by ID
 * @access Private (Uploader or Admin)
 */
router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const fileIndex = files.findIndex(f => f.id === id);

    if (fileIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'File not found',
          code: 'FILE_NOT_FOUND'
        }
      });
    }

    const deletedFile = files.splice(fileIndex, 1)[0];

    res.json({
      success: true,
      data: {
        file: {
          id: deletedFile.id,
          filename: deletedFile.filename,
          originalName: deletedFile.originalName
        }
      },
      message: 'File deleted successfully'
    });

  } catch (error) {
    console.error('Delete file error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while deleting file',
        code: 'FILE_DELETE_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/files/:id/download
 * @desc Record file download
 * @access Public
 */
router.post('/:id/download', (req, res) => {
  try {
    const { id } = req.params;
    const file = files.find(f => f.id === id);

    if (!file) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'File not found',
          code: 'FILE_NOT_FOUND'
        }
      });
    }

    // Increment download count
    file.downloadCount++;

    res.json({
      success: true,
      data: {
        fileId: id,
        downloadCount: file.downloadCount,
        downloadUrl: file.url
      },
      message: 'Download recorded successfully'
    });

  } catch (error) {
    console.error('Record download error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while recording download',
        code: 'DOWNLOAD_RECORD_ERROR'
      }
    });
  }
});

export default router;

