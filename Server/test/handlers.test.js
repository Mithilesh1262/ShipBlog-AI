import 'dotenv/config';
import assert from 'node:assert/strict';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import imagekit from '../configs/imagekit.js';
import Blog from '../models/Blog.js';
import Comment from '../models/Comments.js';
import User from '../models/User.js';
import { signup, writerLogin } from '../controllers/authController.js';
import { addBlog, deleteBlogById, generateContent, getAllBlogs, getBlogById, getBlogComments } from '../controllers/blogController.js';
import { approveCommentById, getDashboard, reviewBlogById } from '../controllers/adminController.js';
import { getWriterBlogs, updateWriterBlog } from '../controllers/writerController.js';
import upload from '../middlewares/multer.js';
import { requireRole } from '../middlewares/auth.js';
import { adminLoginLimiter, publicCommentLimiter } from '../middlewares/rateLimiters.js';
import blogRouter from '../routes/blogRoutes.js';

function createResponse() {
    return {
        statusCode: 200,
        status(code) {
            this.statusCode = code;
            return this;
        },
        set() {
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test('missing blogId is rejected without querying comments', async () => {
    const originalFind = Comment.find;
    let queried = false;
    Comment.find = () => {
        queried = true;
        throw new Error('Comments query should not run');
    };

    try {
        const res = createResponse();
        await getBlogComments({ body: {} }, res);

        assert.equal(res.statusCode, 400);
        assert.equal(queried, false);
    } finally {
        Comment.find = originalFind;
    }
});

test('public comment pages bound the query and report the total', async () => {
    const originalExists = Blog.exists;
    const originalFind = Comment.find;
    const originalCountDocuments = Comment.countDocuments;
    let appliedSkip;
    let appliedLimit;
    Blog.exists = async () => true;
    Comment.find = () => ({
        select() { return this; },
        sort() { return this; },
        skip(value) { appliedSkip = value; return this; },
        limit(value) { appliedLimit = value; return this; },
        lean() { return Promise.resolve([{ name: 'Reader', content: 'A thoughtful comment' }]); }
    });
    Comment.countDocuments = async () => 31;

    try {
        const res = createResponse();
        await getBlogComments({
            body: { blogId: '507f1f77bcf86cd799439022', page: 2, limit: 10 }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(appliedSkip, 10);
        assert.equal(appliedLimit, 10);
        assert.equal(res.body.pagination.total, 31);
        assert.equal(res.body.pagination.totalPages, 4);
    } finally {
        Blog.exists = originalExists;
        Comment.find = originalFind;
        Comment.countDocuments = originalCountDocuments;
    }
});

test('public blog lookup only queries published blogs', async () => {
    const originalFindOne = Blog.findOne;
    let filter;
    Blog.findOne = (query) => ({
        populate() {
            filter = query;
            return null;
        }
    });

    try {
        const res = createResponse();
        await getBlogById({ params: { blogId: '507f1f77bcf86cd799439011' } }, res);

        assert.deepEqual(filter, { _id: '507f1f77bcf86cd799439011', isPublished: true });
        assert.equal(res.statusCode, 404);
    } finally {
        Blog.findOne = originalFindOne;
    }
});

test('concurrent public-list requests share one database query', async () => {
    const originalAggregate = Blog.aggregate;
    const originalCountDocuments = Blog.countDocuments;
    const originalDistinct = Blog.distinct;
    let queryCount = 0;
    Blog.aggregate = async () => {
        queryCount++;
        return [];
    };
    Blog.countDocuments = async () => 0;
    Blog.distinct = async () => [];

    try {
        const responses = await Promise.all(Array.from({ length: 100 }, async () => {
            const res = createResponse();
            await getAllBlogs({}, res);
            return res;
        }));

        assert.equal(queryCount, 1);
        assert.ok(responses.every((res) => res.statusCode === 200 && res.body.success));
        assert.deepEqual(responses[0].body.pagination, { page: 1, limit: 12, total: 0, totalPages: 0 });
    } finally {
        Blog.aggregate = originalAggregate;
        Blog.countDocuments = originalCountDocuments;
        Blog.distinct = originalDistinct;
    }
});

test('public story list caps page size and rejects invalid filters', async () => {
    const originalAggregate = Blog.aggregate;
    const originalCountDocuments = Blog.countDocuments;
    const originalDistinct = Blog.distinct;
    let pipeline;
    Blog.aggregate = async (value) => {
        pipeline = value;
        return [];
    };
    Blog.countDocuments = async () => 0;
    Blog.distinct = async () => [];

    try {
        const validResponse = createResponse();
        await getAllBlogs({ query: { limit: '200' } }, validResponse);
        assert.equal(validResponse.statusCode, 200);
        assert.equal(pipeline.find((stage) => stage.$limit)?.$limit, 50);
        assert.deepEqual(pipeline.find((stage) => stage.$project)?.$project.description, {
            $substrCP: [{ $ifNull: ['$description', ''] }, 0, 151]
        });

        const invalidResponse = createResponse();
        await getAllBlogs({ query: { page: '0' } }, invalidResponse);
        assert.equal(invalidResponse.statusCode, 400);
        assert.equal(invalidResponse.body.success, false);
    } finally {
        Blog.aggregate = originalAggregate;
        Blog.countDocuments = originalCountDocuments;
        Blog.distinct = originalDistinct;
    }
});

test('dashboard published-comment count excludes pending comments', async () => {
    const originalFind = Blog.find;
    const originalBlogCountDocuments = Blog.countDocuments;
    const originalCommentCountDocuments = Comment.countDocuments;
    const commentFilters = [];
    Blog.find = () => ({
        select() { return this; },
        populate() { return this; },
        sort() { return this; },
        limit() { return Promise.resolve([]); }
    });
    Blog.countDocuments = async () => 3;
    Comment.countDocuments = async (filter) => {
        commentFilters.push(filter);
        return filter?.isApproved ? 2 : 5;
    };

    try {
        const res = createResponse();
        await getDashboard({}, res);

        assert.equal(res.body.dashboardData.comments, 2);
        assert.deepEqual(commentFilters, [{ isApproved: true }]);
    } finally {
        Blog.find = originalFind;
        Blog.countDocuments = originalBlogCountDocuments;
        Comment.countDocuments = originalCommentCountDocuments;
    }
});

test('comment approval uses the non-deprecated Mongoose return option', async () => {
    const originalFindByIdAndUpdate = Comment.findByIdAndUpdate;
    let capturedOptions;
    Comment.findByIdAndUpdate = async (id, update, options) => {
        capturedOptions = options;
        return { _id: id, ...update };
    };

    try {
        const res = createResponse();
        await approveCommentById({
            body: { id: '507f1f77bcf86cd799439049' }
        }, res);

        assert.deepEqual(capturedOptions, { returnDocument: 'after' });
        assert.equal(res.statusCode, 200);
    } finally {
        Comment.findByIdAndUpdate = originalFindByIdAndUpdate;
    }
});

test('invalid blog IDs are rejected before database access', async () => {
    const res = createResponse();
    await getBlogById({ params: { blogId: 'not-an-object-id' } }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test('writer signup stores a password hash and issues a writer-only token', async () => {
    const originalCreate = User.create;
    const userId = '507f1f77bcf86cd799439044';
    let createdUser;
    User.create = async (data) => {
        createdUser = data;
        return { ...data, _id: { toString: () => userId } };
    };

    try {
        const res = createResponse();
        await signup({
            body: { name: '  New Writer ', email: 'Writer@Example.com', password: 'secure-password-123' }
        }, res);

        assert.equal(res.statusCode, 201);
        assert.equal(createdUser.name, 'New Writer');
        assert.equal(createdUser.email, 'writer@example.com');
        assert.notEqual(createdUser.passwordHash, 'secure-password-123');
        assert.equal(await bcrypt.compare('secure-password-123', createdUser.passwordHash), true);
        assert.equal(res.body.user.role, 'writer');
        assert.equal(res.body.user.passwordHash, undefined);
        const claims = jwt.verify(res.body.token, process.env.JWT_SECRET);
        assert.equal(claims.role, 'writer');
        assert.equal(claims.sub, userId);
    } finally {
        User.create = originalCreate;
    }
});

test('writer login normalizes the email and returns a writer identity', async () => {
    const originalFindOne = User.findOne;
    const passwordHash = await bcrypt.hash('secure-password-123', 4);
    const userId = '507f1f77bcf86cd799439047';
    let capturedFilter;
    User.findOne = (filter) => {
        capturedFilter = filter;
        return {
            select: async () => ({
                _id: { toString: () => userId },
                name: 'New Writer',
                email: 'writer@example.com',
                passwordHash
            })
        };
    };

    try {
        const res = createResponse();
        await writerLogin({
            body: { email: ' Writer@Example.com ', password: 'secure-password-123' }
        }, res);

        assert.deepEqual(capturedFilter, { email: 'writer@example.com' });
        assert.equal(res.body.user.role, 'writer');
        assert.equal(res.body.user.id, userId);
        assert.equal(jwt.verify(res.body.token, process.env.JWT_SECRET).role, 'writer');
    } finally {
        User.findOne = originalFindOne;
    }
});

test('writer story listing is always scoped to the authenticated writer', async () => {
    const originalFind = Blog.find;
    const originalCountDocuments = Blog.countDocuments;
    let capturedFilter;
    Blog.find = (filter) => {
        capturedFilter = filter;
        return {
            select() { return this; },
            sort() { return this; },
            skip() { return this; },
            limit() { return this; },
            lean() { return Promise.resolve([]); }
        };
    };
    Blog.countDocuments = async () => 0;

    try {
        const res = createResponse();
        await getWriterBlogs({ user: { id: '507f1f77bcf86cd799439045' }, query: {} }, res);

        assert.equal(capturedFilter.author.toString(), '507f1f77bcf86cd799439045');
        assert.equal(res.statusCode, 200);
        assert.deepEqual(res.body.blogs, []);
    } finally {
        Blog.find = originalFind;
        Blog.countDocuments = originalCountDocuments;
    }
});

test('writer story deletion is scoped to the authenticated owner', async () => {
    const originalStartSession = mongoose.startSession;
    const originalFindOne = Blog.findOne;
    let capturedFilter;
    mongoose.startSession = async () => ({
        withTransaction: async (operation) => operation(),
        endSession: async () => {}
    });
    Blog.findOne = (filter) => {
        capturedFilter = filter;
        return { session: async () => null };
    };

    try {
        const res = createResponse();
        await deleteBlogById({
            body: { id: '507f1f77bcf86cd799439048' },
            user: { id: '507f1f77bcf86cd799439045', role: 'writer' }
        }, res);

        assert.deepEqual(capturedFilter, {
            _id: '507f1f77bcf86cd799439048',
            author: '507f1f77bcf86cd799439045'
        });
        assert.equal(res.statusCode, 404);
    } finally {
        mongoose.startSession = originalStartSession;
        Blog.findOne = originalFindOne;
    }
});

test("writer story updates cannot target another author's story", async () => {
    const originalFindOne = Blog.findOne;
    let capturedFilter;
    Blog.findOne = async (filter) => {
        capturedFilter = filter;
        return null;
    };

    try {
        const res = createResponse();
        await updateWriterBlog({
            params: { blogId: '507f1f77bcf86cd799439048' },
            body: { blog: JSON.stringify({
                title: 'Updated story',
                description: 'A story long enough to pass the required minimum.',
                category: 'Ideas',
                submissionStatus: 'draft'
            }) },
            user: { id: '507f1f77bcf86cd799439045', role: 'writer' }
        }, res);

        assert.deepEqual(capturedFilter, {
            _id: '507f1f77bcf86cd799439048',
            author: '507f1f77bcf86cd799439045'
        });
        assert.equal(res.statusCode, 404);
    } finally {
        Blog.findOne = originalFindOne;
    }
});

test('writer story updates save owned changes and retain the existing image', async () => {
    const originalFindOne = Blog.findOne;
    const blog = {
        title: 'Original story',
        subTitle: '',
        description: 'Original story description.',
        category: 'Ideas',
        image: 'https://images.example.test/original.webp',
        imageFileId: 'original-image',
        isPublished: true,
        reviewStatus: 'approved',
        async save() { this.saved = true; }
    };
    Blog.findOne = async () => blog;

    try {
        const res = createResponse();
        await updateWriterBlog({
            params: { blogId: '507f1f77bcf86cd799439048' },
            body: { blog: JSON.stringify({
                title: 'Updated story',
                description: 'An updated story description with enough content.',
                category: 'Culture',
                submissionStatus: 'submit'
            }) },
            user: { id: '507f1f77bcf86cd799439045', role: 'writer' }
        }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(blog.title, 'Updated story');
        assert.equal(blog.image, 'https://images.example.test/original.webp');
        assert.equal(blog.imageFileId, 'original-image');
        assert.equal(blog.isPublished, false);
        assert.equal(blog.reviewStatus, 'pending');
        assert.equal(blog.saved, true);
    } finally {
        Blog.findOne = originalFindOne;
    }
});

test('admin-only routes reject writer identities', () => {
    const res = createResponse();
    let continued = false;
    requireRole('admin')({ user: { role: 'writer' } }, res, () => { continued = true; });

    assert.equal(res.statusCode, 403);
    assert.equal(continued, false);
});

test('writer submissions are stored as unpublished and await admin review', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'shipblog-writer-test-'));
    const filePath = path.join(directory, 'cover.png');
    const originalUpload = imagekit.upload;
    const originalUrl = imagekit.url;
    const originalCreate = Blog.create;
    let createdBlog;
    imagekit.upload = async () => ({ fileId: 'test-image-file', filePath: '/blogs/test.png' });
    imagekit.url = () => 'https://images.example.test/test.webp';
    Blog.create = async (data) => { createdBlog = data; };
    await writeFile(filePath, Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01
    ]));

    try {
        const res = createResponse();
        await addBlog({
            user: { id: '507f1f77bcf86cd799439045', role: 'writer' },
            body: {
                blog: JSON.stringify({
                    title: 'A new story',
                    description: 'A long enough story description.',
                    category: 'Ideas',
                    submissionStatus: 'submit'
                })
            },
            file: { path: filePath, originalname: 'cover.png' }
        }, res);

        assert.equal(res.statusCode, 201);
        assert.equal(createdBlog.author, '507f1f77bcf86cd799439045');
        assert.equal(createdBlog.isPublished, false);
        assert.equal(createdBlog.reviewStatus, 'pending');
    } finally {
        imagekit.upload = originalUpload;
        imagekit.url = originalUrl;
        Blog.create = originalCreate;
        await rm(directory, { recursive: true, force: true });
    }
});

test('admin can approve only pending writer submissions', async () => {
    const originalFindById = Blog.findById;
    const blog = {
        reviewStatus: 'pending',
        isPublished: false,
        async save() { this.saved = true; }
    };
    Blog.findById = async () => blog;

    try {
        const res = createResponse();
        await reviewBlogById({ body: { id: '507f1f77bcf86cd799439046', decision: 'approve' } }, res);

        assert.equal(res.statusCode, 200);
        assert.equal(blog.reviewStatus, 'approved');
        assert.equal(blog.isPublished, true);
        assert.equal(blog.saved, true);

        blog.reviewStatus = 'rejected';
        const rejectedRes = createResponse();
        await reviewBlogById({ body: { id: '507f1f77bcf86cd799439046', decision: 'approve' } }, rejectedRes);
        assert.equal(rejectedRes.statusCode, 409);
    } finally {
        Blog.findById = originalFindById;
    }
});

test('AI draft generation uses the current default Gemini model', async () => {
    const originalFetch = globalThis.fetch;
    const originalApiKey = process.env.GEMINI_API_KEY;
    const originalModel = process.env.GEMINI_MODEL;
    const originalFallbackModel = process.env.GEMINI_FALLBACK_MODEL;
    const requestModels = [];
    let requestBody;
    let providerRequests = 0;
    let server;
    process.env.GEMINI_API_KEY = 'test-key';
    delete process.env.GEMINI_MODEL;
    delete process.env.GEMINI_FALLBACK_MODEL;
    globalThis.fetch = async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input);
        if (!url.pathname.endsWith(':generateContent')) {
            return originalFetch(input, init);
        }

        const request = input instanceof Request ? input.clone() : new Request(input, init);
        const modelName = url.pathname.match(/\/models\/([^/]+):generateContent$/)?.[1];
        requestModels.push(modelName);
        requestBody = await request.json();
        providerRequests++;
        if (providerRequests <= 2) {
            return Response.json({
                error: { code: 503, status: 'UNAVAILABLE', message: 'Temporary provider outage' }
            }, { status: 503 });
        }
        return Response.json({
            candidates: [{ content: { parts: [{ text: 'A test blog draft.' }], role: 'model' } }]
        });
    };

    try {
        const app = express();
        app.use(express.json());
        app.use('/api/blog', blogRouter);
        server = app.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const url = `http://127.0.0.1:${server.address().port}/api/blog/generate`;
        const unauthenticatedResponse = await originalFetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ prompt: 'A story about creativity' })
        });
        assert.equal(unauthenticatedResponse.status, 401);

        const token = jwt.sign({ email: process.env.ADMIN_EMAIL, role: 'admin' }, process.env.JWT_SECRET);
        const response = await originalFetch(url, {
            method: 'POST',
            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify({ prompt: 'A story about creativity' })
        });
        const body = await response.json();

        assert.equal(response.status, 200);
        assert.equal(body.success, true);
        assert.equal(body.content, 'A test blog draft.');
        assert.deepEqual(requestModels, ['gemini-3.8-flash', 'gemini-3.8-flash', 'gemini-3.6-flash']);
        assert.match(JSON.stringify(requestBody), /A story about creativity/);
        assert.equal(providerRequests, 3);
    } finally {
        if (server) {
            server.close();
            await once(server, 'close');
        }
        globalThis.fetch = originalFetch;
        if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = originalApiKey;
        if (originalModel === undefined) delete process.env.GEMINI_MODEL;
        else process.env.GEMINI_MODEL = originalModel;
        if (originalFallbackModel === undefined) delete process.env.GEMINI_FALLBACK_MODEL;
        else process.env.GEMINI_FALLBACK_MODEL = originalFallbackModel;
    }
});

test('AI draft generation reports Gemini rate limits without leaking provider details', async () => {
    const originalFetch = globalThis.fetch;
    const originalApiKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-key';
    globalThis.fetch = async () => Response.json({
        error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Test quota error' }
    }, { status: 429 });

    try {
        const res = createResponse();
        await generateContent({ body: { prompt: 'A story about creativity' } }, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.success, false);
        assert.match(res.body.message, /rate-limited/);
        assert.doesNotMatch(res.body.message, /Test quota error/);
    } finally {
        globalThis.fetch = originalFetch;
        if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = originalApiKey;
    }
});

test('AI draft generation explains when Gemini remains unavailable', async () => {
    const originalFetch = globalThis.fetch;
    const originalApiKey = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'test-key';
    globalThis.fetch = async () => Response.json({
        error: { code: 503, status: 'UNAVAILABLE', message: 'Test provider outage' }
    }, { status: 503 });

    try {
        const res = createResponse();
        await generateContent({ body: { prompt: 'A story about creativity' } }, res);

        assert.equal(res.statusCode, 503);
        assert.equal(res.body.success, false);
        assert.match(res.body.message, /temporarily unavailable/);
        assert.doesNotMatch(res.body.message, /Test provider outage/);
    } finally {
        globalThis.fetch = originalFetch;
        if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = originalApiKey;
    }
});

test('AI draft generation rejects prompts over the configured size limit', async () => {
    const res = createResponse();
    await generateContent({ body: { prompt: 'x'.repeat(4001) } }, res);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
});

test('non-image uploads are rejected', async () => {
    const error = await new Promise((resolve) => {
        upload.fileFilter({}, { mimetype: 'text/plain' }, (filterError) => resolve(filterError));
    });

    assert.equal(error.status, 400);
    assert.match(error.message, /Only JPEG, PNG, WebP, and GIF images are allowed/);
});

test('temporary upload is removed when blog data is invalid', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'shipblog-test-'));
    const filePath = path.join(directory, 'upload');
    await writeFile(filePath, 'test');

    try {
        const res = createResponse();
        await addBlog({
            body: { blog: '{invalid json' },
            file: { path: filePath }
        }, res);

        assert.equal(res.statusCode, 400);
        await assert.rejects(access(filePath));
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test('image contents are validated even when MIME type claims they are an image', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'shipblog-test-'));
    const filePath = path.join(directory, 'fake.png');
    await writeFile(filePath, 'not an image');

    try {
        const res = createResponse();
        await addBlog({
            body: {
                blog: JSON.stringify({
                    title: 'Test',
                    description: 'Test',
                    category: 'Test',
                    isPublished: false
                })
            },
            file: { path: filePath, originalname: 'fake.png', mimetype: 'image/png' }
        }, res);

        assert.equal(res.statusCode, 400);
        await assert.rejects(access(filePath));
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
});

test('admin login limiter blocks repeated failed attempts', async () => {
    const app = express();
    app.post('/login', adminLoginLimiter, (req, res) => res.sendStatus(401));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
        const url = `http://127.0.0.1:${server.address().port}/login`;
        for (let attempt = 0; attempt < 10; attempt++) {
            assert.equal((await fetch(url, { method: 'POST' })).status, 401);
        }
        assert.equal((await fetch(url, { method: 'POST' })).status, 429);
    } finally {
        server.close();
        await once(server, 'close');
    }
});

test('public comment limiter blocks excessive requests', async () => {
    const app = express();
    app.post('/comments', publicCommentLimiter, (req, res) => res.sendStatus(201));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    try {
        const url = `http://127.0.0.1:${server.address().port}/comments`;
        for (let attempt = 0; attempt < 20; attempt++) {
            assert.equal((await fetch(url, { method: 'POST' })).status, 201);
        }
        assert.equal((await fetch(url, { method: 'POST' })).status, 429);
    } finally {
        server.close();
        await once(server, 'close');
    }
});
