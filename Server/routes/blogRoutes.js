import express from "express";
import { addBlog, addComment, deleteBlogById, generateContent, getAllBlogs, getBlogById, getBlogComments, togglePublish } from "../controllers/blogController.js";
import upload from "../middlewares/multer.js";
import auth from "../middlewares/auth.js";
import { blogUploadLimiter, contentGenerationLimiter, publicCommentLimiter } from "../middlewares/rateLimiters.js";
import { getWriterBlog, getWriterBlogs, updateWriterBlog } from "../controllers/writerController.js";
import { requireRole } from "../middlewares/auth.js";

const blogRouter = express.Router();

blogRouter.post("/add", auth, blogUploadLimiter, upload.single('image'), addBlog);
blogRouter.get('/mine', auth, requireRole('writer'), getWriterBlogs);
blogRouter.get('/mine/:blogId', auth, requireRole('writer'), getWriterBlog);
blogRouter.put('/:blogId', auth, requireRole('writer'), blogUploadLimiter, upload.single('image'), updateWriterBlog);
blogRouter.get('/all', getAllBlogs);
blogRouter.get('/:blogId', getBlogById);
blogRouter.post('/delete', auth, deleteBlogById);
blogRouter.post('/toggle-publish', auth, requireRole('admin'), togglePublish);
blogRouter.post('/add-comment', publicCommentLimiter, addComment);
blogRouter.post('/comments', getBlogComments);

blogRouter.post('/generate', auth, contentGenerationLimiter, generateContent);

export default blogRouter;