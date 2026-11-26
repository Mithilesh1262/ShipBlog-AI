import multer from "multer";
import { allowedImageMimeTypes } from '../utils/imageTypes.js';

const upload = multer({
    storage: multer.diskStorage({}),
    limits: {
        fileSize: 5 * 1024 * 1024,
        fieldSize: 512 * 1024,
        fields: 1,
        files: 1,
        parts: 2
    },
    fileFilter: (req, file, callback) => {
        if (!allowedImageMimeTypes.has(file.mimetype)) {
            const error = new Error('Only JPEG, PNG, WebP, and GIF images are allowed');
            error.status = 400;
            return callback(error);
        }
        callback(null, true);
    }
});

export default upload;