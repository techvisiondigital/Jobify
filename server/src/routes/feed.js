import express from 'express';
import { list, getById, upsert, update } from '../data/store.js';
import { attachUser } from '../middleware/auth.js';

const router = express.Router();

// GET /api/feed
router.get('/', attachUser, async (req, res) => {
  try {
    const userId = req.user?.id || null;
    const posts = await list('feed_posts');
    posts.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    const formatted = posts.map(post => ({
      ...post,
      userHasLiked: userId && Array.isArray(post.likedBy) ? post.likedBy.includes(userId) : false
    }));

    res.json({ posts: formatted });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/feed
router.post('/', attachUser, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required to create a post.' });
    }
    const { content } = req.body || {};
    if (!content?.trim()) {
      return res.status(400).json({ error: 'Post content is required.' });
    }

    const user = req.user;
    const newPost = {
      id: `post-${Date.now()}`,
      authorId: user.id,
      author: {
        id: user.id,
        name: user.name,
        title: user.title || 'Jobify Member',
        avatar: user.avatar,
        isVerified: Boolean(user.emailVerified || (user.verifiedBadges || []).length > 0)
      },
      content: content.trim(),
      likes: 0,
      likesCount: 0,
      likedBy: [],
      comments: [],
      shares: 0,
      time: 'Just now',
      createdAt: new Date().toISOString()
    };

    await upsert('feed_posts', newPost.id, newPost);
    res.status(201).json({ post: { ...newPost, userHasLiked: false } });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/feed/:id/like
router.post('/:id/like', attachUser, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const post = await getById('feed_posts', req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const userId = req.user.id;
    const likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
    const alreadyLiked = likedBy.includes(userId);
    const nextLikedBy = alreadyLiked
      ? likedBy.filter(id => id !== userId)
      : [...likedBy, userId];

    const baseCount = typeof post.likesCount === 'number' ? post.likesCount : (post.likes || 0);
    const nextCount = alreadyLiked ? Math.max(0, baseCount - 1) : baseCount + 1;

    const updated = await update('feed_posts', post.id, {
      likedBy: nextLikedBy,
      likesCount: nextCount,
      likes: nextCount
    });

    res.json({ post: { ...updated, userHasLiked: !alreadyLiked } });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

// POST /api/feed/:id/comments
router.post('/:id/comments', attachUser, async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const { text } = req.body || {};
    if (!text?.trim()) {
      return res.status(400).json({ error: 'Comment text is required.' });
    }

    const post = await getById('feed_posts', req.params.id);
    if (!post) {
      return res.status(404).json({ error: 'Post not found' });
    }

    const newComment = {
      id: `comment-${Date.now()}`,
      author: req.user.name,
      text: text.trim(),
      time: 'Just now',
      createdAt: new Date().toISOString()
    };

    const comments = [...(post.comments || []), newComment];
    const updated = await update('feed_posts', post.id, { comments });

    res.status(201).json({
      comment: newComment,
      post: {
        ...updated,
        userHasLiked: Array.isArray(updated.likedBy) ? updated.likedBy.includes(req.user.id) : false
      }
    });
  } catch {
    res.status(500).json({ error: 'Request could not be completed.' });
  }
});

export default router;
