import express from 'express';
import { body, validationResult, query } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Mock posts database
let posts = [
  {
    id: '1',
    title: 'Getting Started with API Testing',
    content: 'API testing is an essential part of modern software development...',
    excerpt: 'Learn the basics of API testing and why it matters for your applications.',
    authorId: '1',
    authorName: 'Admin User',
    status: 'published',
    tags: ['api-testing', 'tutorial', 'beginners'],
    category: 'tutorial',
    featured: true,
    viewCount: 1250,
    likeCount: 89,
    commentCount: 23,
    publishedAt: '2024-01-10T09:00:00.000Z',
    createdAt: '2024-01-10T08:30:00.000Z',
    updatedAt: '2024-01-15T14:20:00.000Z',
    metadata: {
      readingTime: 8,
      wordCount: 1200,
      seoDescription: 'Comprehensive guide to API testing for developers'
    }
  },
  {
    id: '2',
    title: 'Advanced Postman Collections',
    content: 'Creating reusable Postman collections can significantly improve your workflow...',
    excerpt: 'Discover advanced techniques for building and organizing Postman collections.',
    authorId: '2',
    authorName: 'Regular User',
    status: 'published',
    tags: ['postman', 'collections', 'automation'],
    category: 'guide',
    featured: false,
    viewCount: 856,
    likeCount: 67,
    commentCount: 15,
    publishedAt: '2024-01-12T11:00:00.000Z',
    createdAt: '2024-01-12T10:30:00.000Z',
    updatedAt: '2024-01-14T16:45:00.000Z',
    metadata: {
      readingTime: 12,
      wordCount: 1800,
      seoDescription: 'Advanced Postman collection strategies and best practices'
    }
  },
  {
    id: '3',
    title: 'Performance Testing Best Practices',
    content: 'Performance testing ensures your APIs can handle real-world load...',
    excerpt: 'Essential practices for effective API performance testing.',
    authorId: '3',
    authorName: 'Moderator User',
    status: 'draft',
    tags: ['performance', 'testing', 'best-practices'],
    category: 'best-practices',
    featured: false,
    viewCount: 0,
    likeCount: 0,
    commentCount: 0,
    publishedAt: null,
    createdAt: '2024-01-15T13:00:00.000Z',
    updatedAt: '2024-01-15T13:00:00.000Z',
    metadata: {
      readingTime: 15,
      wordCount: 2200,
      seoDescription: 'Comprehensive guide to API performance testing'
    }
  }
];

/**
 * @route GET /api/posts
 * @desc Get all posts with pagination, filtering, and sorting
 * @access Public
 */
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
  query('status').optional().isIn(['published', 'draft', 'archived']),
  query('category').optional().trim(),
  query('tag').optional().trim(),
  query('author').optional().trim(),
  query('search').optional().trim(),
  query('sort').optional().isIn(['newest', 'oldest', 'popular', 'featured']),
  query('featured').optional().isBoolean()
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
      status, 
      category, 
      tag, 
      author, 
      search, 
      sort = 'newest',
      featured
    } = req.query;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    // Filter posts
    let filteredPosts = [...posts];

    if (status) {
      filteredPosts = filteredPosts.filter(post => post.status === status);
    }

    if (category) {
      filteredPosts = filteredPosts.filter(post => post.category === category);
    }

    if (tag) {
      filteredPosts = filteredPosts.filter(post => post.tags.includes(tag));
    }

    if (author) {
      filteredPosts = filteredPosts.filter(post => 
        post.authorName.toLowerCase().includes(author.toLowerCase())
      );
    }

    if (search) {
      const searchLower = search.toLowerCase();
      filteredPosts = filteredPosts.filter(post => 
        post.title.toLowerCase().includes(searchLower) ||
        post.content.toLowerCase().includes(searchLower) ||
        post.excerpt.toLowerCase().includes(searchLower) ||
        post.tags.some(tag => tag.toLowerCase().includes(searchLower))
      );
    }

    if (featured !== undefined) {
      const isFeatured = featured === 'true';
      filteredPosts = filteredPosts.filter(post => post.featured === isFeatured);
    }

    // Sort posts
    switch (sort) {
      case 'newest':
        filteredPosts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      case 'oldest':
        filteredPosts.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        break;
      case 'popular':
        filteredPosts.sort((a, b) => b.viewCount - a.viewCount);
        break;
      case 'featured':
        filteredPosts.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
        break;
    }

    // Calculate pagination
    const totalPosts = filteredPosts.length;
    const totalPages = Math.ceil(totalPosts / limitNum);
    const startIndex = (pageNum - 1) * limitNum;
    const endIndex = startIndex + limitNum;
    const paginatedPosts = filteredPosts.slice(startIndex, endIndex);

    // Format response data
    const formattedPosts = paginatedPosts.map(post => ({
      id: post.id,
      title: post.title,
      excerpt: post.excerpt,
      author: {
        id: post.authorId,
        name: post.authorName
      },
      status: post.status,
      tags: post.tags,
      category: post.category,
      featured: post.featured,
      stats: {
        viewCount: post.viewCount,
        likeCount: post.likeCount,
        commentCount: post.commentCount
      },
      metadata: post.metadata,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt
    }));

    res.json({
      success: true,
      data: {
        posts: formattedPosts,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalPosts,
          totalPages,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        },
        filters: {
          status,
          category,
          tag,
          author,
          search,
          sort,
          featured
        }
      },
      message: `Retrieved ${formattedPosts.length} posts`
    });

  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching posts',
        code: 'POSTS_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route GET /api/posts/:id
 * @desc Get post by ID
 * @access Public
 */
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const post = posts.find(p => p.id === id);

    if (!post) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Post not found',
          code: 'POST_NOT_FOUND'
        }
      });
    }

    // Increment view count for published posts
    if (post.status === 'published') {
      post.viewCount++;
    }

    // Format response data
    const formattedPost = {
      id: post.id,
      title: post.title,
      content: post.content,
      excerpt: post.excerpt,
      author: {
        id: post.authorId,
        name: post.authorName
      },
      status: post.status,
      tags: post.tags,
      category: post.category,
      featured: post.featured,
      stats: {
        viewCount: post.viewCount,
        likeCount: post.likeCount,
        commentCount: post.commentCount
      },
      metadata: post.metadata,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt
    };

    res.json({
      success: true,
      data: {
        post: formattedPost
      }
    });

  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching post',
        code: 'POST_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/posts
 * @desc Create a new post
 * @access Private
 */
router.post('/', [
  body('title').trim().isLength({ min: 5, max: 200 }),
  body('content').trim().isLength({ min: 50 }),
  body('excerpt').optional().trim().isLength({ max: 500 }),
  body('tags').optional().isArray(),
  body('tags.*').optional().trim().isLength({ min: 2, max: 20 }),
  body('category').isIn(['tutorial', 'guide', 'best-practices', 'news', 'case-study']),
  body('status').optional().isIn(['draft', 'published']),
  body('featured').optional().isBoolean()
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

    const { title, content, excerpt, tags = [], category, status = 'draft', featured = false } = req.body;

    // Mock author data (in real app, get from authenticated user)
    const authorId = '1';
    const authorName = 'Admin User';

    // Create new post
    const newPost = {
      id: uuidv4(),
      title,
      content,
      excerpt: excerpt || content.substring(0, 150) + '...',
      authorId,
      authorName,
      status,
      tags: tags.filter(tag => tag && tag.trim()),
      category,
      featured,
      viewCount: 0,
      likeCount: 0,
      commentCount: 0,
      publishedAt: status === 'published' ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: {
        readingTime: Math.ceil(content.split(' ').length / 200),
        wordCount: content.split(' ').length,
        seoDescription: excerpt || content.substring(0, 160)
      }
    };

    posts.push(newPost);

    // Format response data
    const formattedPost = {
      id: newPost.id,
      title: newPost.title,
      excerpt: newPost.excerpt,
      author: {
        id: newPost.authorId,
        name: newPost.authorName
      },
      status: newPost.status,
      tags: newPost.tags,
      category: newPost.category,
      featured: newPost.featured,
      stats: {
        viewCount: newPost.viewCount,
        likeCount: newPost.likeCount,
        commentCount: newPost.commentCount
      },
      metadata: newPost.metadata,
      publishedAt: newPost.publishedAt,
      createdAt: newPost.createdAt,
      updatedAt: newPost.updatedAt
    };

    res.status(201).json({
      success: true,
      data: {
        post: formattedPost
      },
      message: 'Post created successfully'
    });

  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while creating post',
        code: 'POST_CREATE_ERROR'
      }
    });
  }
});

/**
 * @route PUT /api/posts/:id
 * @desc Update post by ID
 * @access Private (Author or Admin)
 */
router.put('/:id', [
  body('title').optional().trim().isLength({ min: 5, max: 200 }),
  body('content').optional().trim().isLength({ min: 50 }),
  body('excerpt').optional().trim().isLength({ max: 500 }),
  body('tags').optional().isArray(),
  body('tags.*').optional().trim().isLength({ min: 2, max: 20 }),
  body('category').optional().isIn(['tutorial', 'guide', 'best-practices', 'news', 'case-study']),
  body('status').optional().isIn(['draft', 'published']),
  body('featured').optional().isBoolean()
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
    const postIndex = posts.findIndex(p => p.id === id);

    if (postIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Post not found',
          code: 'POST_NOT_FOUND'
        }
      });
    }

    const post = posts[postIndex];
    const updateData = req.body;

    // Update post fields
    if (updateData.title) post.title = updateData.title;
    if (updateData.content) post.content = updateData.content;
    if (updateData.excerpt) post.excerpt = updateData.excerpt;
    if (updateData.tags) post.tags = updateData.tags.filter(tag => tag && tag.trim());
    if (updateData.category) post.category = updateData.category;
    if (updateData.status !== undefined) post.status = updateData.status;
    if (updateData.featured !== undefined) post.featured = updateData.featured;

    // Handle status change
    if (updateData.status === 'published' && post.status === 'draft') {
      post.publishedAt = new Date().toISOString();
    } else if (updateData.status === 'draft' && post.status === 'published') {
      post.publishedAt = null;
    }

    // Update metadata if content changed
    if (updateData.content) {
      post.metadata = {
        readingTime: Math.ceil(post.content.split(' ').length / 200),
        wordCount: post.content.split(' ').length,
        seoDescription: post.excerpt || post.content.substring(0, 160)
      };
    }

    post.updatedAt = new Date().toISOString();

    // Format response data
    const formattedPost = {
      id: post.id,
      title: post.title,
      excerpt: post.excerpt,
      author: {
        id: post.authorId,
        name: post.authorName
      },
      status: post.status,
      tags: post.tags,
      category: post.category,
      featured: post.featured,
      stats: {
        viewCount: post.viewCount,
        likeCount: post.likeCount,
        commentCount: post.commentCount
      },
      metadata: post.metadata,
      publishedAt: post.publishedAt,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt
    };

    res.json({
      success: true,
      data: {
        post: formattedPost
      },
      message: 'Post updated successfully'
    });

  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while updating post',
        code: 'POST_UPDATE_ERROR'
      }
    });
  }
});

/**
 * @route DELETE /api/posts/:id
 * @desc Delete post by ID
 * @access Private (Author or Admin)
 */
router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const postIndex = posts.findIndex(p => p.id === id);

    if (postIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Post not found',
          code: 'POST_NOT_FOUND'
        }
      });
    }

    const deletedPost = posts.splice(postIndex, 1)[0];

    res.json({
      success: true,
      data: {
        post: {
          id: deletedPost.id,
          title: deletedPost.title,
          author: deletedPost.authorName
        }
      },
      message: 'Post deleted successfully'
    });

  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while deleting post',
        code: 'POST_DELETE_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/posts/:id/like
 * @desc Like/unlike a post
 * @access Private
 */
router.post('/:id/like', (req, res) => {
  try {
    const { id } = req.params;
    const post = posts.find(p => p.id === id);

    if (!post) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Post not found',
          code: 'POST_NOT_FOUND'
        }
      });
    }

    // Toggle like (in real app, track individual user likes)
    const isLiked = Math.random() > 0.5; // Mock logic
    if (isLiked) {
      post.likeCount++;
    } else {
      post.likeCount = Math.max(0, post.likeCount - 1);
    }

    res.json({
      success: true,
      data: {
        postId: id,
        likeCount: post.likeCount,
        isLiked
      },
      message: isLiked ? 'Post liked' : 'Post unliked'
    });

  } catch (error) {
    console.error('Like post error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while processing like',
        code: 'POST_LIKE_ERROR'
      }
    });
  }
});

export default router;

