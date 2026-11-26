import express from "express";
import { adminLogin, approveCommentById, deleteCommentById, getAllBlogsAdmin, getAllComments, getDashboard, reviewBlogById } from "../controllers/adminController.js";
import auth, { requireRole } from "../middlewares/auth.js";
import { adminLoginLimiter } from "../middlewares/rateLimiters.js";

const adminRouter = express.Router();

adminRouter.post("/login", adminLoginLimiter, adminLogin);
adminRouter.use(auth, requireRole('admin'));
adminRouter.get("/comments", getAllComments);
adminRouter.get("/blogs", getAllBlogsAdmin);
adminRouter.post("/delete-comment", deleteCommentById);
adminRouter.post("/approve-comment", approveCommentById);
adminRouter.post("/review-blog", reviewBlogById);
adminRouter.get("/dashboard", getDashboard);


export default adminRouter;