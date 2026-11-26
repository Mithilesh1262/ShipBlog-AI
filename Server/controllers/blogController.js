import { readFile, unlink } from 'node:fs/promises';
import { fileTypeFromBuffer } from 'file-type';
import mongoose from 'mongoose';
import imagekit from '../configs/imagekit.js';
import Blog from '../models/Blog.js';
import Comment from '../models/Comments.js';
import main from '../configs/gemini.js';
import { allowedImageMimeTypes } from '../utils/imageTypes.js';
import { parsePagination } from '../utils/pagination.js';

const PUBLIC_BLOG_CACHE_TTL_MS = 15000;
const publishedBlogsCache = new Map();
let publishedBlogsCacheGeneration = 0;

export function invalidatePublicContentCache() {
    publishedBlogsCacheGeneration++;
    publishedBlogsCache.clear();
}

async function getCachedPublicBlogs(key, load) {
    const cached = publishedBlogsCache.get(key);
    if (cached && Object.hasOwn(cached, 'value') && cached.expiresAt > Date.now()) {
        return cached.value;
    }
    if (cached?.pending) {
        return cached.pending;
    }

    const generation = publishedBlogsCacheGeneration;
    const pending = Promise.resolve()
        .then(load)
        .then((value) => {
            if (generation === publishedBlogsCacheGeneration) {
                publishedBlogsCache.set(key, {
                    expiresAt: Date.now() + PUBLIC_BLOG_CACHE_TTL_MS,
                    value
                });
                if (publishedBlogsCache.size > 100) {
                    publishedBlogsCache.delete(publishedBlogsCache.keys().next().value);
                }
            }
            return value;
        })
        .catch((error) => {
            if (generation === publishedBlogsCacheGeneration) {
                publishedBlogsCache.delete(key);
            }
            throw error;
        });
    publishedBlogsCache.set(key, { expiresAt: 0, pending });

    return pending;
}

export const addBlog = async (req, res) => {
    const imageFile = req.file;
    let uploadedFileId;

    try {
        if (typeof req.body?.blog !== 'string' || !imageFile) {
            return res.status(400).json({ success: false, message: 'Blog data and image are required' });
        }

        let blogData;
        try {
            blogData = JSON.parse(req.body.blog);
        } catch {
            return res.status(400).json({ success: false, message: 'Blog data must be valid JSON' });
        }

        if (!blogData || typeof blogData !== 'object' || Array.isArray(blogData)) {
            return res.status(400).json({ success: false, message: 'Blog data must be a JSON object' });
        }

        const { title, subTitle, description, category } = blogData;
        let { isPublished } = blogData;
        const isWriter = req.user?.role === 'writer';

        if (typeof title !== 'string' || !title.trim() ||
            typeof description !== 'string' || !description.trim() ||
            typeof category !== 'string' || !category.trim()) {
            return res.status(400).json({ success: false, message: 'Title, description, and category are required' });
        }
        if (title.trim().length > 180 ||
            (typeof subTitle === 'string' && subTitle.trim().length > 240) ||
            description.trim().length > 100000 ||
            category.trim().length > 80) {
            return res.status(400).json({ success: false, message: 'One or more story fields exceed the allowed length' });
        }

        if (isWriter) {
            if (!['draft', 'submit'].includes(blogData.submissionStatus)) {
                return res.status(400).json({ success: false, message: 'Choose whether to save a draft or submit for review' });
            }
            isPublished = false;
        } else {
            if (isPublished === 'true') isPublished = true;
            if (isPublished === 'false') isPublished = false;
            if (typeof isPublished !== 'boolean') {
                return res.status(400).json({ success: false, message: 'isPublished must be a boolean' });
            }
        }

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

        const image = imagekit.url({
            path: response.filePath,
            transformation: [
                { quality: 'auto' },
                { format: 'webp' },
                { width: '1280' }
            ]
        });

        await Blog.create({
            title: title.trim(),
            subTitle: typeof subTitle === 'string' ? subTitle.trim() : '',
            description: description.trim(),
            category: category.trim(),
            image,
            imageFileId: uploadedFileId,
            isPublished,
            author: isWriter ? req.user.id : null,
            reviewStatus: isWriter
                ? (blogData.submissionStatus === 'submit' ? 'pending' : 'draft')
                : (isPublished ? 'approved' : 'draft')
        });
        invalidatePublicContentCache();

        return res.status(201).json({ success: true, message: 'Blog added successfully' });
    } catch (error) {
        console.error('Failed to add blog:', error);
        if (uploadedFileId) {
            try {
                await imagekit.deleteFile(uploadedFileId);
            } catch (cleanupError) {
                console.error('Failed to remove uploaded image after blog creation failed:', cleanupError);
            }
        }
        return res.status(500).json({ success: false, message: 'Failed to add blog' });
    } finally {
        if (imageFile) {
            try {
                await unlink(imageFile.path);
            } catch (error) {
                if (error.code !== 'ENOENT') {
                    console.error('Failed to remove temporary upload:', error);
                }
            }
        }
    }
};

export const getAllBlogs = async (req, res) => {
    try {
        const query = req.query || {};
        const pagination = parsePagination(query, { defaultLimit: 12, maxLimit: 50 });
        const search = typeof query.search === 'string' ? query.search.trim() : '';
        const category = typeof query.category === 'string' ? query.category.trim() : '';
        if (!pagination ||
            (query.search !== undefined && typeof query.search !== 'string') ||
            (query.category !== undefined && typeof query.category !== 'string') ||
            search.length > 100 || category.length > 80) {
            return res.status(400).json({ success: false, message: 'Invalid story list filters' });
        }

        const { page, limit, skip } = pagination;
        const filter = { isPublished: true };
        if (category && category !== 'All stories') filter.category = category;
        if (search) filter.$text = { $search: search };
        const cacheKey = `blogs:${JSON.stringify({ page, limit, search, category })}`;
        const result = await getCachedPublicBlogs(cacheKey, async () => {
            const sort = search
                ? { score: { $meta: 'textScore' }, createdAt: -1 }
                : { createdAt: -1 };
            const [blogs, total, categories] = await Promise.all([
                Blog.aggregate([
                    { $match: filter },
                    { $sort: sort },
                    { $skip: skip },
                    { $limit: limit },
                    {
                        $project: {
                            title: 1,
                            subTitle: 1,
                            description: { $substrCP: [{ $ifNull: ['$description', ''] }, 0, 151] },
                            category: 1,
                            image: 1,
                            createdAt: 1
                        }
                    }
                ]),
                Blog.countDocuments(filter),
                Blog.distinct('category', { isPublished: true })
            ]);
            return {
                blogs,
                categories: categories.sort((left, right) => left.localeCompare(right)),
                pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
            };
        });
        res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
        res.json({ success: true, ...result });
    } catch (error) {
        console.error('Failed to fetch blogs:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch blogs' });
    }
};

export const getBlogById = async (req, res) => {
    try {
        const { blogId } = req.params;
        if (!mongoose.isObjectIdOrHexString(blogId)) {
            return res.status(400).json({ success: false, message: 'Invalid blog ID' });
        }

        const blog = await Blog.findOne({ _id: blogId, isPublished: true })
            .populate({ path: 'author', select: 'name' });
        if (!blog) {
            return res.status(404).json({ success: false, message: 'Blog not found' });
        }
        res.json({ success: true, blog });
    } catch (error) {
        console.error('Failed to fetch blog:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch blog' });
    }
};

export const deleteBlogById = async (req, res) => {
    let session;
    let deletedBlog;

    try {
        const { id } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({ success: false, message: 'Invalid blog ID' });
        }

        session = await mongoose.startSession();
        await session.withTransaction(async () => {
            const filter = req.user?.role === 'writer'
                ? { _id: id, author: req.user.id }
                : { _id: id };
            deletedBlog = await Blog.findOne(filter).session(session);
            if (!deletedBlog) {
                return;
            }

            await Comment.deleteMany({ blog: id }, { session });
            await Blog.deleteOne({ _id: id }, { session });
        });

        if (!deletedBlog) {
            return res.status(404).json({ success: false, message: 'Blog not found' });
        }
        invalidatePublicContentCache();

        if (deletedBlog.imageFileId) {
            try {
                await imagekit.deleteFile(deletedBlog.imageFileId);
            } catch (error) {
                console.error('Blog was deleted, but its ImageKit file could not be removed:', error);
                return res.status(502).json({
                    success: false,
                    message: 'Blog was deleted, but image cleanup failed'
                });
            }
        }

        res.json({ success: true, message: 'Blog deleted successfully' });
    } catch (error) {
        console.error('Failed to delete blog:', error);
        res.status(500).json({ success: false, message: 'Failed to delete blog' });
    } finally {
        if (session) {
            await session.endSession();
        }
    }
};

export const togglePublish = async (req, res) => {
    try {
        const { id } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({ success: false, message: 'Invalid blog ID' });
        }

        const blog = await Blog.findById(id);
        if (!blog) {
            return res.status(404).json({ success: false, message: 'Blog not found' });
        }

        blog.isPublished = !blog.isPublished;
        if (blog.isPublished) blog.reviewStatus = 'approved';
        await blog.save();
        invalidatePublicContentCache();
        res.json({ success: true, message: 'Blog status updated' });
    } catch (error) {
        console.error('Failed to update blog status:', error);
        res.status(500).json({ success: false, message: 'Failed to update blog status' });
    }
};

export const addComment = async (req, res) => {
    try {
        const { blog, name, content } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(blog) ||
            typeof name !== 'string' || !name.trim() ||
            typeof content !== 'string' || !content.trim()) {
            return res.status(400).json({ success: false, message: 'A valid blog, name, and comment are required' });
        }
        if (name.trim().length > 100 || content.trim().length > 2000) {
            return res.status(400).json({ success: false, message: 'Name or comment exceeds the allowed length' });
        }

        const publishedBlog = await Blog.exists({ _id: blog, isPublished: true });
        if (!publishedBlog) {
            return res.status(404).json({ success: false, message: 'Blog not found' });
        }

        await Comment.create({ blog, name: name.trim(), content: content.trim() });
        res.status(201).json({ success: true, message: 'Comment added for review' });
    } catch (error) {
        console.error('Failed to add comment:', error);
        res.status(500).json({ success: false, message: 'Failed to add comment' });
    }
};

export const getBlogComments = async (req, res) => {
    try {
        const { blogId } = req.body || {};
        if (!mongoose.isObjectIdOrHexString(blogId)) {
            return res.status(400).json({ success: false, message: 'A valid blog ID is required' });
        }

        const pagination = parsePagination(req.body, { defaultLimit: 30, maxLimit: 100 });
        if (!pagination) {
            return res.status(400).json({ success: false, message: 'Invalid comment pagination' });
        }

        const { page, limit, skip } = pagination;
        const cacheKey = `comments:${blogId}:${page}:${limit}`;
        const result = await getCachedPublicBlogs(cacheKey, async () => {
            const publishedBlog = await Blog.exists({ _id: blogId, isPublished: true });
            if (!publishedBlog) return null;

            const filter = { blog: blogId, isApproved: true };
            const [comments, total] = await Promise.all([
                Comment.find(filter)
                    .select('name content createdAt')
                    .sort({ createdAt: -1 })
                    .skip(skip)
                    .limit(limit)
                    .lean(),
                Comment.countDocuments(filter)
            ]);
            return {
                comments,
                pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
            };
        });
        if (!result) {
            return res.status(404).json({ success: false, message: 'Blog not found' });
        }

        res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=30');
        res.json({ success: true, ...result });
    } catch (error) {
        console.error('Failed to fetch comments:', error);
        res.status(500).json({ success: false, message: 'Failed to fetch comments' });
    }
};

export const generateContent = async (req, res) => {
    try {
        const { prompt } = req.body || {};
        if (typeof prompt !== 'string' || !prompt.trim()) {
            return res.status(400).json({ success: false, message: 'A prompt is required' });
        }
        if (prompt.trim().length > 4000) {
            return res.status(400).json({ success: false, message: 'The prompt must be 4000 characters or fewer' });
        }

        const content = await main(`${prompt.trim()} Generate a blog content for this topic in simple text format`);
        res.json({ success: true, content });
    } catch (error) {
        const providerStatus = Number(error?.status);
        const message = providerStatus === 429
            ? 'The AI service is busy or rate-limited. Please try again shortly.'
            : providerStatus === 503
                ? 'Gemini is temporarily unavailable. Please try again in a moment.'
            : providerStatus === 401 || providerStatus === 403
                ? 'The AI service rejected its credentials. Check GEMINI_API_KEY.'
                : providerStatus === 404
                    ? 'The configured Gemini model was not found. Check GEMINI_MODEL.'
                    : 'The AI service could not generate a draft. Please try again.';
        console.error('Gemini content generation failed:', Number.isInteger(providerStatus) ? `HTTP ${providerStatus}` : error?.name || 'Unknown error');
        res.status(providerStatus === 429 || providerStatus === 503 ? 503 : 502)
            .json({ success: false, message });
    }
};
