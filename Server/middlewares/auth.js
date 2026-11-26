import jwt from "jsonwebtoken";
import mongoose from 'mongoose';
import User from '../models/User.js';

const auth = async (req, res, next) => {
    const authorization = req.headers.authorization;
    const token = authorization?.startsWith('Bearer ')
        ? authorization.slice(7)
        : authorization;

    if (!token) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (!process.env.JWT_SECRET) {
        console.error('JWT_SECRET is not configured');
        return res.status(500).json({ success: false, message: 'Authentication is not configured' });
    }

    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    if (typeof payload !== 'object' || payload === null) {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
    if ((payload.role === 'admin' || !payload.role) && payload.email === process.env.ADMIN_EMAIL) {
        req.user = { role: 'admin', email: payload.email, name: 'Admin' };
        return next();
    }
    if (payload.role !== 'writer' || !mongoose.isObjectIdOrHexString(payload.sub)) {
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }

    try {
        const user = await User.findById(payload.sub).select('_id name email').lean();
        if (!user) {
            return res.status(401).json({ success: false, message: 'Account no longer exists' });
        }
        req.user = { id: user._id.toString(), role: 'writer', name: user.name, email: user.email };
        next();
    } catch (error) {
        next(error);
    }
}

export default auth;

export function requireRole(role) {
    return (req, res, next) => {
        if (req.user?.role !== role) {
            return res.status(403).json({ success: false, message: 'You do not have permission to perform this action' });
        }
        next();
    };
}