import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Blog from '../models/Blog.js';
import Comment from '../models/Comments.js';
import { invalidatePublicContentCache } from './blogController.js';
import { parsePagination } from '../utils/pagination.js';

export const adminLogin = async (req, res) => {
    try {
        const { email, password } = req.body || {};
        const { ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET } = process.env;

        if (!ADMIN_EMAIL || !ADMIN_PASSWORD || !JWT_SECRET) {
            console.error('Admin login environment variables are not configured');
            return res.status(500).json({ success: false, message: 'Admin login is not configured' });
        }

        if (typeof email !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ success: false, message: 'Email and password are required' });
        }

        if (email !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
            return res.status(401).json({ success: false, message: 'Invalid credentials' });
        }

        const token = jwt.sign({ email, role: 'admin' }, JWT_SECRET, { expiresIn: '1d' });
        res.json({ success: true, token, user: { name: 'Admin', email, role: 'admin' } });
    } catch (error) {
        console.error('Admin login failed:', error);
        res.status(500).json({ success: false, message: 'Admin login failed' });
    }
};

export const getAllBlogsAdmin = async (req, res) => {
    try {
        const pagination = parsePagination(req.query || {}, { defaultLimit: 25, maxLimit: 50 });
        if (!pagination) {
            return res.status(400).json({ success: false, message: 'Invalid blog pagination' });
        }
        const [blogs, total] = await Promise.all([
            Blog.find({})
                .select('title subTitle category image isPublished reviewStatus author createdAt')
                .populate({ path: 'author', select: 'name email' })
                .sort({ createdAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit)
                .lean(),
            Blog.countDocuments()
        ]);
        res.json({
            success: true,
            blogs,
            pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) }
        });
    } catch (error) {
        console.error('Failed to fetch admin blogs:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch blogs' });
    }
};

export const getAllComments = async (req, res) => {
    try {
        const query = req.query || {};
        const pagination = parsePagination(query, { defaultLimit: 25, maxLimit: 50 });
        const status = query.status || 'all';
        if (!pagination || !['all', 'pending', 'approved'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid comment filters' });
        }
        const filter = status === 'pending'
            ? { isApproved: false }
            : status === 'approved' ? { isApproved: true } : {};
        const [comments, total, allCount, pendingCount, approvedCount] = await Promise.all([
            Comment.find(filter)
                .populate({ path: 'blog', select: 'title' })
                .sort({ createdAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit)
                .lean(),
            Comment.countDocuments(filter),
            Comment.countDocuments(),
            Comment.countDocuments({ isApproved: false }),
            Comment.countDocuments({ isApproved: true })
        ]);
        res.json({
            success: true,
            comments,
            counts: { all: allCount, pending: pendingCount, approved: approvedCount },
            pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) }
        });
    } catch (error) {
        console.error('Failed to fetch comments:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch comments' });
    }
};

export const getDashboard = async (req, res) => {
    try {
        const recentBlogs = await Blog.find({})
            .select('title category image isPublished reviewStatus author createdAt')
            .populate({ path: 'author', select: 'name' })
            .sort({ createdAt: -1 })
            .limit(5);
        const blogs = await Blog.countDocuments();
        const comments = await Comment.countDocuments({ isApproved: true });
        const drafts = await Blog.countDocuments({
            isPublished: false,
            $or: [
                { reviewStatus: { $in: ['draft', 'rejected'] } },
                { reviewStatus: { $exists: false } }
            ]
        });

        const dashboardData = { blogs, comments, drafts, recentBlogs };
        res.json({ success: true, dashboardData });
    } catch (error) {
        console.error('Failed to fetch dashboard:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch dashboard' });
    }
};

export const deleteCommentById = async (req, res) => {
    try {
        const { id } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({ success: false, message: 'Invalid comment ID' });
        }

        const comment = await Comment.findByIdAndDelete(id);
        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }
        invalidatePublicContentCache();
        res.json({ success: true, message: 'Comment deleted successfully' });
    } catch (error) {
        console.error('Failed to delete comment:', error);
        res.status(500).json({ success: false, message: 'Failed to delete comment' });
    }
};

export const approveCommentById = async (req, res) => {
    try {
        const { id } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({ success: false, message: 'Invalid comment ID' });
        }

        const comment = await Comment.findByIdAndUpdate(id, { isApproved: true }, { returnDocument: 'after' });
        if (!comment) {
            return res.status(404).json({ success: false, message: 'Comment not found' });
        }
        invalidatePublicContentCache();
        res.json({ success: true, message: 'Comment approved successfully' });
    } catch (error) {
        console.error('Failed to approve comment:', error);
        res.status(500).json({ success: false, message: 'Failed to approve comment' });
    }
};

export const reviewBlogById = async (req, res) => {
    try {
        const { id, decision } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(id) || !['approve', 'reject'].includes(decision)) {
            return res.status(400).json({ success: false, message: 'Invalid post review request' });
        }

        const blog = await Blog.findById(id);
        if (!blog) {
            return res.status(404).json({ success: false, message: 'Story not found' });
        }
        if (blog.reviewStatus !== 'pending') {
            return res.status(409).json({ success: false, message: 'This story is not awaiting review' });
        }

        blog.reviewStatus = decision === 'approve' ? 'approved' : 'rejected';
        blog.isPublished = decision === 'approve';
        await blog.save();
        invalidatePublicContentCache();
        res.json({
            success: true,
            message: decision === 'approve' ? 'Story approved and published' : 'Story rejected'
        });
    } catch (error) {
        console.error('Failed to review story:', error?.name || 'Unknown error');
        res.status(500).json({ success: false, message: 'Failed to review story' });
    }
};
