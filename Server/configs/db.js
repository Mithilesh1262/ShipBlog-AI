import dns from "node:dns";
import mongoose from "mongoose";

const connectDB = async () => {
    const { MONGODB_URI } = process.env;
    if (!MONGODB_URI) {
        throw new Error('MONGODB_URI is not configured');
    }

    const dnsServerSetting = process.env.MONGODB_DNS_SERVERS?.trim()
        || (process.platform === 'win32' ? '1.1.1.1,1.0.0.1' : '');
    if (dnsServerSetting) {
        const dnsServers = dnsServerSetting
            .split(',')
            .map((server) => server.trim())
            .filter(Boolean);
        if (dnsServers.length === 0) {
            throw new Error('MONGODB_DNS_SERVERS must contain at least one DNS server');
        }
        dns.setServers(dnsServers);
    }

    mongoose.connection.on('connected', () => console.log('Database connected'));
    await mongoose.connect(MONGODB_URI, {
        dbName: process.env.MONGODB_DB_NAME || 'shipblog',
        maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE) || 100,
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        waitQueueTimeoutMS: 10000
    });
};

export default connectDB;