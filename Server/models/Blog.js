import mongoose from "mongoose";

const blogSchema = new mongoose.Schema({
    title: { type: String, required: true, maxlength: 180 },
    subTitle: { type: String, maxlength: 240 },
    description: { type: String, required: true, maxlength: 100000 },
    category: { type: String, required: true, maxlength: 80 },
    image: { type: String, required: true, maxlength: 2048 },
    imageFileId: { type: String, maxlength: 256 },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewStatus: { type: String, enum: ['draft', 'pending', 'approved', 'rejected'] },
    isPublished: {type: Boolean, required: true},
},{timestamps: true});

blogSchema.index({ isPublished: 1, createdAt: -1 });
blogSchema.index({ createdAt: -1 });
blogSchema.index({ author: 1, createdAt: -1 });
blogSchema.index({ reviewStatus: 1, createdAt: -1 });
blogSchema.index({ title: 'text', subTitle: 'text', description: 'text', category: 'text' });

const Blog = mongoose.model('blog', blogSchema);

export default Blog;