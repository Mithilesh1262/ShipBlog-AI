import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function createWriterToken(user) {
    return jwt.sign({ role: 'writer' }, process.env.JWT_SECRET, {
        subject: user._id.toString(),
        expiresIn: '1d'
    });
}

function publicUser(user) {
    return { id: user._id.toString(), name: user.name, email: user.email, role: 'writer' };
}

export const signup = async (req, res) => {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80 ||
        typeof email !== 'string' || !emailPattern.test(email.trim()) || email.trim().length > 254 ||
        typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({
            success: false,
            message: 'Enter a name, valid email, and password between 8 and 128 characters'
        });
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();
        const passwordHash = await bcrypt.hash(password, 12);
        const user = await User.create({ name: name.trim(), email: normalizedEmail, passwordHash });
        const userInfo = publicUser(user);
        res.status(201).json({ success: true, token: createWriterToken(user), user: userInfo });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ success: false, message: 'An account with this email already exists' });
        }
        console.error('Writer signup failed:', error?.name || 'Unknown error');
        res.status(500).json({ success: false, message: 'Could not create the account' });
    }
};

export const writerLogin = async (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !emailPattern.test(email.trim()) ||
        typeof password !== 'string' || !password) {
        return res.status(400).json({ success: false, message: 'Enter your email and password' });
    }

    try {
        const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash');
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({ success: false, message: 'Invalid email or password' });
        }

        const userInfo = publicUser(user);
        res.json({ success: true, token: createWriterToken(user), user: userInfo });
    } catch (error) {
        console.error('Writer login failed:', error?.name || 'Unknown error');
        res.status(500).json({ success: false, message: 'Could not sign in' });
    }
};
