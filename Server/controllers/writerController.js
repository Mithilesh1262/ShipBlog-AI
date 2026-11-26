import { readFile, unlink } from 'node:fs/promises';
import { fileTypeFromBuffer } from 'file-type';
import mongoose from 'mongoose';
import imagekit from '../configs/imagekit.js';
import Blog from '../models/Blog.js';
import { invalidatePublicContentCache } from './blogController.js';
import { allowedImageMimeTypes } from '../utils/imageTypes.js';
import { parsePagination } from '../utils/pagination.js';

export const getWriterBlog = async (req, res) => {
    try {
        if (!mongoose.isObjectIdOrHexString(req.params.blogId)) {
            return res.status(400).json({ success: false, message: 'Invalid story ID' });
        }
        const blog = await Blog.findOne({ _id: req.params.blogId, author: req.user.id });
        if (!blog) {
            return res.status(404).json({ success: false, message: 'Story not found' });
        }
        res.json({ success: true, blog });
    } catch (error) {
        console.error('Failed to fetch writer story:', error?.name || 'Unknown error');
        res.status(500).json({ success: false, message: 'Failed to fetch your story' });
    }
};

export const getWriterBlogs = async (req, res) => {
    try {
        const pagination = parsePagination(req.query || {}, { defaultLimit: 25, maxLimit: 50 });
        if (!pagination) {
            return res.status(400).json({ success: false, message: 'Invalid blog pagination' });
        }
        const filter = { author: new mongoose.Types.ObjectId(req.user.id) };
        const [blogs, total] = await Promise.all([
            Blog.find(filter)
                .select('title category image isPublished reviewStatus createdAt')
                .sort({ createdAt: -1 })
                .skip(pagination.skip)
                .limit(pagination.limit)
                .lean(),
            Blog.countDocuments(filter)
        ]);
        res.json({
            success: true,
            blogs,
            pagination: { page: pagination.page, limit: pagination.limit, total, totalPages: Math.ceil(total / pagination.limit) }
        });
    } catch (error) {
        console.error('Failed to fetch writer blogs:', error?.name || 'Unknown error');
        res.status(500).json({ success: false, message: 'Failed to fetch your stories' });
    }
};

export const updateWriterBlog = async (req, res) => {
    const imageFile = req.file;
    let uploadedFileId;

    try {
        const { blogId } = req.params;
        if (!mongoose.isObjectIdOrHexString(blogId)) {
            return res.status(400).json({ success: false, message: 'Invalid story ID' });
        }
        if (typeof req.body?.blog !== 'string') {
            return res.status(400).json({ success: false, message: 'Story data is required' });
        }

        let blogData;
        try {
            blogData = JSON.parse(req.body.blog);
        } catch {
            return res.status(400).json({ success: false, message: 'Story data must be valid JSON' });
        }
        if (!blogData || typeof blogData !== 'object' || Array.isArray(blogData)) {
            return res.status(400).json({ success: false, message: 'Story data must be a JSON object' });
        }

        const { title, subTitle, description, category, submissionStatus } = blogData;
        if (typeof title !== 'string' || !title.trim() ||
            typeof description !== 'string' || !description.trim() ||
            typeof category !== 'string' || !category.trim() ||
            !['draft', 'submit'].includes(submissionStatus)) {
            return res.status(400).json({ success: false, message: 'Title, story, category, and review choice are required' });
        }
        if (title.trim().length > 180 ||
            (typeof subTitle === 'string' && subTitle.trim().length > 240) ||
            description.trim().length > 100000 ||
            category.trim().length > 80) {
            return res.status(400).json({ success: false, message: 'One or more story fields exceed the allowed length' });
        }

        const blog = await Blog.findOne({ _id: blogId, author: req.user.id });
        if (!blog) {
            return res.status(404).json({ success: false, message: 'Story not found' });
        }

        let image = blog.image;
        let imageFileId = blog.imageFileId;
        if (imageFile) {
            const fileBuffer = await readFile(imageFile.path);
            const detectedType = await fileTypeFromBuffer(fileBuffer);
            if (!detectedType || !allowedImageMimeTypes.has(detectedType.mime)) {
                return res.status(400).json({ success: false, message: 'Uploaded file contents are not a supported image' });
            }

            const response = await imagekit.upload({
                file: fileBuffer,
                fileName: imageFile.originalname,
                folder: '/blogs'
            });
            uploadedFileId = response.fileId;
            imageFileId = uploadedFileId;
            image = imagekit.url({
                path: response.filePath,
                transformation: [
                    { quality: 'auto' },
                    { format: 'webp' },
                    { width: '1280' }
                ]
            });
        }

        const oldImageFileId = blog.imageFileId;
        blog.title = title.trim();
        blog.subTitle = typeof subTitle === 'string' ? subTitle.trim() : '';
        blog.description = description.trim();
        blog.category = category.trim();
        blog.image = image;
        blog.imageFileId = imageFileId;
        blog.isPublished = false;
        blog.reviewStatus = submissionStatus === 'submit' ? 'pending' : 'draft';
        await blog.save();
        invalidatePublicContentCache();

        if (oldImageFileId && oldImageFileId !== imageFileId) {
            try {
                await imagekit.deleteFile(oldImageFileId);
            } catch (error) {
                console.error('Story was updated, but its previous ImageKit file could not be removed:', error?.name || 'Unknown error');
            }
        }

        res.json({ success: true, message: submissionStatus === 'submit' ? 'Story submitted for review' : 'Draft saved' });
    } catch (error) {
        console.error('Failed to update writer story:', error?.name || 'Unknown error');
        if (uploadedFileId) {
            try {
                await imagekit.deleteFile(uploadedFileId);
            } catch (cleanupError) {
                console.error('Failed to remove uploaded image after story update failed:', cleanupError?.name || 'Unknown error');
            }
        }
        res.status(500).json({ success: false, message: 'Failed to update your story' });
    } finally {
        if (imageFile) {
            try {
                await unlink(imageFile.path);
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    console.error('Failed to remove temporary upload:', error?.name || 'Unknown error');
                }
            }
        }
    }
};
