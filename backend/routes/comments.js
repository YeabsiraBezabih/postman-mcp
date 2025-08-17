import express from 'express';
import { body, validationResult, query } from 'express-validator';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

// Mock comments database
let comments = [
  {
    id: '1',
    postId: '1',
    authorId: '2',
    authorName: 'Regular User',
    content: 'Great tutorial! This really helped me understand API testing basics.',
    status: 'approved',
    parentId: null,
    replies: [],
    likeCount: 5,
    createdAt: '2024-01-10T10:30:00.000Z',
    updatedAt: '2024-01-10T10:30:00.000Z'
  },
  {
    id: '2',
    postId: '1',
    authorId: '3',
    authorName: 'Moderator User',
    content: 'Excellent explanation of the fundamentals. Would love to see more advanced topics covered.',
    status: 'approved',
    parentId: null,
    replies: [],
    likeCount: 3,
    createdAt: '2024-01-10T11:15:00.000Z',
    updatedAt: '2024-01-10T11:15:00.000Z'
  },
  {
    id: '3',
    postId: '1',
    authorId: '1',
    authorName: 'Admin User',
    content: 'Thanks for the feedback! I\'ll definitely cover more advanced topics in future posts.',
    status: 'approved',
    parentId: '1',
    replies: [],
    likeCount: 2,
    createdAt: '2024-01-10T12:00:00.000Z',
    updatedAt: '2024-01-10T12:00:00.000Z'
  }
];

/**
 * @route GET /api/comments
 * @desc Get all comments with pagination and filtering
 * @access Public
 */
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('postId').optional().trim(),
  query('authorId').optional().trim(),
  query('status').optional().isIn(['pending', 'approved', 'rejected']),
  query('parentId').optional().trim()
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

    const { page = 1, limit = 20, postId, authorId, status, parentId } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);

    // Filter comments
    let filteredComments = [...comments];

    if (postId) {
      filteredComments = filteredComments.filter(comment => comment.postId === postId);
    }

    if (authorId) {
      filteredComments = filteredComments.filter(comment => comment.authorId === authorId);
    }

    if (status) {
      filteredComments = filteredComments.filter(comment => comment.status === status);
    }

    if (parentId) {
      filteredComments = filteredComments.filter(comment => comment.parentId === parentId);
    }

    // Sort by creation date (newest first)
    filteredComments.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    // Calculate pagination
    const totalComments = filteredComments.length;
    const totalPages = Math.ceil(totalComments / limitNum);
    const startIndex = (pageNum - 1) * limitNum;
    const endIndex = startIndex + limitNum;
    const paginatedComments = filteredComments.slice(startIndex, endIndex);

    // Format response data
    const formattedComments = paginatedComments.map(comment => ({
      id: comment.id,
      postId: comment.postId,
      author: {
        id: comment.authorId,
        name: comment.authorName
      },
      content: comment.content,
      status: comment.status,
      parentId: comment.parentId,
      replies: comment.replies,
      likeCount: comment.likeCount,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt
    }));

    res.json({
      success: true,
      data: {
        comments: formattedComments,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: totalComments,
          totalPages,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1
        }
      },
      message: `Retrieved ${formattedComments.length} comments`
    });

  } catch (error) {
    console.error('Get comments error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching comments',
        code: 'COMMENTS_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route GET /api/comments/:id
 * @desc Get comment by ID
 * @access Public
 */
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const comment = comments.find(c => c.id === id);

    if (!comment) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Comment not found',
          code: 'COMMENT_NOT_FOUND'
        }
      });
    }

    // Format response data
    const formattedComment = {
      id: comment.id,
      postId: comment.postId,
      author: {
        id: comment.authorId,
        name: comment.authorName
      },
      content: comment.content,
      status: comment.status,
      parentId: comment.parentId,
      replies: comment.replies,
      likeCount: comment.likeCount,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt
    };

    res.json({
      success: true,
      data: {
        comment: formattedComment
      }
    });

  } catch (error) {
    console.error('Get comment error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while fetching comment',
        code: 'COMMENT_FETCH_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/comments
 * @desc Create a new comment
 * @access Private
 */
router.post('/', [
  body('postId').trim().notEmpty(),
  body('content').trim().isLength({ min: 1, max: 1000 }),
  body('parentId').optional().trim()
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

    const { postId, content, parentId } = req.body;

    // Mock author data (in real app, get from authenticated user)
    const authorId = '2';
    const authorName = 'Regular User';

    // Create new comment
    const newComment = {
      id: uuidv4(),
      postId,
      authorId,
      authorName,
      content,
      status: 'pending', // Comments need approval in real app
      parentId: parentId || null,
      replies: [],
      likeCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    comments.push(newComment);

    // If this is a reply, add it to parent's replies array
    if (parentId) {
      const parentComment = comments.find(c => c.id === parentId);
      if (parentComment) {
        parentComment.replies.push(newComment.id);
      }
    }

    // Format response data
    const formattedComment = {
      id: newComment.id,
      postId: newComment.postId,
      author: {
        id: newComment.authorId,
        name: newComment.authorName
      },
      content: newComment.content,
      status: newComment.status,
      parentId: newComment.parentId,
      replies: newComment.replies,
      likeCount: newComment.likeCount,
      createdAt: newComment.createdAt,
      updatedAt: newComment.updatedAt
    };

    res.status(201).json({
      success: true,
      data: {
        comment: formattedComment
      },
      message: 'Comment created successfully'
    });

  } catch (error) {
    console.error('Create comment error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while creating comment',
        code: 'COMMENT_CREATE_ERROR'
      }
    });
  }
});

/**
 * @route PUT /api/comments/:id
 * @desc Update comment by ID
 * @access Private (Author or Admin)
 */
router.put('/:id', [
  body('content').trim().isLength({ min: 1, max: 1000 }),
  body('status').optional().isIn(['pending', 'approved', 'rejected'])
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
    const commentIndex = comments.findIndex(c => c.id === id);

    if (commentIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Comment not found',
          code: 'COMMENT_NOT_FOUND'
        }
      });
    }

    const comment = comments[commentIndex];
    const updateData = req.body;

    // Update comment fields
    if (updateData.content) comment.content = updateData.content;
    if (updateData.status) comment.status = updateData.status;

    comment.updatedAt = new Date().toISOString();

    // Format response data
    const formattedComment = {
      id: comment.id,
      postId: comment.postId,
      author: {
        id: comment.authorId,
        name: comment.authorName
      },
      content: comment.content,
      status: comment.status,
      parentId: comment.parentId,
      replies: comment.replies,
      likeCount: comment.likeCount,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt
    };

    res.json({
      success: true,
      data: {
        comment: formattedComment
      },
      message: 'Comment updated successfully'
    });

  } catch (error) {
    console.error('Update comment error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while updating comment',
        code: 'COMMENT_UPDATE_ERROR'
      }
    });
  }
});

/**
 * @route DELETE /api/comments/:id
 * @desc Delete comment by ID
 * @access Private (Author or Admin)
 */
router.delete('/:id', (req, res) => {
  try {
    const { id } = req.params;
    const commentIndex = comments.findIndex(c => c.id === id);

    if (commentIndex === -1) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Comment not found',
          code: 'COMMENT_NOT_FOUND'
        }
      });
    }

    const deletedComment = comments.splice(commentIndex, 1)[0];

    // Remove from parent's replies if it was a reply
    if (deletedComment.parentId) {
      const parentComment = comments.find(c => c.id === deletedComment.parentId);
      if (parentComment) {
        parentComment.replies = parentComment.replies.filter(replyId => replyId !== id);
      }
    }

    res.json({
      success: true,
      data: {
        comment: {
          id: deletedComment.id,
          content: deletedComment.content,
          author: deletedComment.authorName
        }
      },
      message: 'Comment deleted successfully'
    });

  } catch (error) {
    console.error('Delete comment error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while deleting comment',
        code: 'COMMENT_DELETE_ERROR'
      }
    });
  }
});

/**
 * @route POST /api/comments/:id/like
 * @desc Like/unlike a comment
 * @access Private
 */
router.post('/:id/like', (req, res) => {
  try {
    const { id } = req.params;
    const comment = comments.find(c => c.id === id);

    if (!comment) {
      return res.status(404).json({
        success: false,
        error: {
          message: 'Comment not found',
          code: 'COMMENT_NOT_FOUND'
        }
      });
    }

    // Toggle like (in real app, track individual user likes)
    const isLiked = Math.random() > 0.5; // Mock logic
    if (isLiked) {
      comment.likeCount++;
    } else {
      comment.likeCount = Math.max(0, comment.likeCount - 1);
    }

    res.json({
      success: true,
      data: {
        commentId: id,
        likeCount: comment.likeCount,
        isLiked
      },
      message: isLiked ? 'Comment liked' : 'Comment unliked'
    });

  } catch (error) {
    console.error('Like comment error:', error);
    res.status(500).json({
      success: false,
      error: {
        message: 'Internal server error while processing like',
        code: 'COMMENT_LIKE_ERROR'
      }
    });
  }
});

export default router;

