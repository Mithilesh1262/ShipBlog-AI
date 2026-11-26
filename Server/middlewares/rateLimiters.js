import { rateLimit } from 'express-rate-limit';

const createRateLimiter = (limit, message) => rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        res.status(429).json({ success: false, message });
    }
});

export const apiRateLimiter = createRateLimiter(
    600,
    'Too many requests. Please try again later.'
);

export const adminLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, res) => {
        res.status(429).json({ success: false, message: 'Too many login attempts. Try again later.' });
    }
});

export const writerLoginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, res) => {
        res.status(429).json({ success: false, message: 'Too many login attempts. Try again later.' });
    }
});

export const publicSignupLimiter = createRateLimiter(
    5,
    'Too many signup attempts. Please try again later.'
);

export const publicCommentLimiter = createRateLimiter(
    20,
    'Too many comments. Please try again later.'
);

export const contentGenerationLimiter = createRateLimiter(
    10,
    'Too many content-generation requests. Please try again later.'
);

export const blogUploadLimiter = createRateLimiter(
    20,
    'Too many upload attempts. Please try again later.'
);
