import { createServer } from 'node:http';
import express from 'express'
import 'dotenv/config'
import cors from 'cors'
import compression from 'compression';
import helmet from 'helmet';
import mongoose from 'mongoose';
import connectDB from './configs/db.js';
import adminRouter from './routes/adminRoutes.js';
import authRouter from './routes/authRoutes.js';
import blogRouter from './routes/blogRoutes.js';
import { apiRateLimiter } from './middlewares/rateLimiters.js';
import Blog from './models/Blog.js';
import Comment from './models/Comments.js';
import User from './models/User.js';

const app = express();

const requiredEnvironmentVariables = [
    'MONGODB_URI',
    'JWT_SECRET',
    'ADMIN_EMAIL',
    'ADMIN_PASSWORD',
    'IMAGEKIT_PUBLIC_KEY',
    'IMAGEKIT_PRIVATE_KEY',
    'IMAGEKIT_URL_ENDPOINT',
    'GEMINI_API_KEY'
];
const missingEnvironmentVariables = requiredEnvironmentVariables.filter((key) => !process.env[key]);

if (missingEnvironmentVariables.length > 0) {
    throw new Error(`Missing required environment variables: ${missingEnvironmentVariables.join(', ')}`);
}
if (Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be at least 32 bytes long');
}
if (process.env.NODE_ENV === 'production' && !process.env.CLIENT_URL?.trim()) {
    throw new Error('CLIENT_URL is required in production');
}

const clientOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
for (const origin of clientOrigins) {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.origin !== origin || (process.env.NODE_ENV === 'production' && parsedOrigin.protocol !== 'https:')) {
        throw new Error('CLIENT_URL must contain only valid origins; production origins must use HTTPS');
    }
}

await connectDB()
await Promise.all([Blog.createIndexes(), Comment.createIndexes(), User.createIndexes()]);

// Middlewares
if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}
app.use(helmet())
app.use(compression())
app.use(cors({ origin: clientOrigins, maxAge: 86400 }))
app.use(express.json({ limit: '256kb' }))
app.use('/api', apiRateLimiter)

// Routes
app.get('/', (req, res)=> res.send("API is Working"))
app.get('/health/live', (req, res) => res.json({ status: 'ok' }))
app.get('/health/ready', (req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready' });
})
app.use('/api/admin', adminRouter)
app.use('/api/auth', authRouter)
app.use('/api/blog', blogRouter)

app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found' });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    console.error('Request failed:', error?.name || 'Error', error?.code || error?.status || '');
    const status = error.code === 'LIMIT_FILE_SIZE'
        ? 413
        : (Number.isInteger(error.status) && error.status >= 400 && error.status < 600
            ? error.status
            : error.name === 'MulterError' ? 400 : 500);
    const message = status >= 500 ? 'Internal server error' : error.message;
    res.status(status).json({ success: false, message });
});

const PORT = process.env.PORT || 3000;
const server = createServer(app);
server.headersTimeout = 15000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;

server.listen(PORT, ()=>{
    console.log('Server is running on port ' + PORT)
})

const shutdown = (signal) => {
    console.log(`Received ${signal}; shutting down gracefully`);
    const forceCloseTimer = setTimeout(() => {
        console.error('Graceful shutdown timed out');
        process.exit(1);
    }, 10000);
    forceCloseTimer.unref();

    server.close(async (error) => {
        clearTimeout(forceCloseTimer);
        if (error) {
            console.error('HTTP server shutdown failed:', error.name);
            process.exitCode = 1;
        }
        try {
            await mongoose.disconnect();
        } catch (disconnectError) {
            console.error('Database shutdown failed:', disconnectError.name);
            process.exitCode = 1;
        }
    });
};

process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));

export default app;