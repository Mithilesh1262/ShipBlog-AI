import express from 'express';
import { signup, writerLogin } from '../controllers/authController.js';
import { publicSignupLimiter, writerLoginLimiter } from '../middlewares/rateLimiters.js';

const authRouter = express.Router();

authRouter.post('/signup', publicSignupLimiter, signup);
authRouter.post('/login', writerLoginLimiter, writerLogin);

export default authRouter;
