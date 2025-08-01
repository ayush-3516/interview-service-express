const mongoose = require('mongoose');

const connectToDatabase = async (uri) => {
    try {
        // Connection options for MongoDB
        const options = {
            useNewUrlParser: true,
            useUnifiedTopology: true,
            // Connection pool configuration
            maxPoolSize: 10,
            minPoolSize: 2,
            socketTimeoutMS: 45000,
            serverSelectionTimeoutMS: 5000,
            heartbeatFrequencyMS: 10000,
            // Write Concern and Read Preferences
            w: 'majority',
            retryWrites: true,
            readPreference: 'primaryPreferred',
            // Monitoring and logging
            monitorCommands: process.env.NODE_ENV === 'development',
            // Additional options for robustness
            autoIndex: true,
            bufferCommands: false,
        };

        // Connect with options
        await mongoose.connect(uri, options);

        // Set up connection event handlers
        mongoose.connection.on('connected', () => {
            console.log('MongoDB connected successfully');
        });

        mongoose.connection.on('error', (err) => {
            console.error('MongoDB connection error:', err);
        });

        mongoose.connection.on('disconnected', () => {
            console.log('MongoDB disconnected');
        });

        // Graceful shutdown
        process.on('SIGINT', async () => {
            try {
                await mongoose.connection.close();
                console.log('MongoDB connection closed through app termination');
                process.exit(0);
            } catch (err) {
                console.error('Error during MongoDB disconnection:', err);
                process.exit(1);
            }
        });

        return mongoose.connection;
    } catch (error) {
        console.error('MongoDB connection error:', error);
        throw error;
    }
};

// Create health check function
const checkDatabaseHealth = async () => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return {
                status: 'error',
                message: 'Database not connected',
                details: {
                    readyState: mongoose.connection.readyState,
                    host: mongoose.connection.host,
                    port: mongoose.connection.port
                }
            };
        }

        // Ping database
        await mongoose.connection.db.admin().ping();

        // Get connection pool stats
        const poolStats = {
            created: mongoose.connection.ActiveReplSet?.s?.pool?.totalConnectionCount || 0,
            available: mongoose.connection.ActiveReplSet?.s?.pool?.availableConnectionCount || 0,
            pending: mongoose.connection.ActiveReplSet?.s?.pool?.pendingConnectionCount || 0
        };

        return {
            status: 'healthy',
            message: 'Database connection is healthy',
            details: {
                host: mongoose.connection.host,
                port: mongoose.connection.port,
                readyState: mongoose.connection.readyState,
                poolStats
            }
        };
    } catch (error) {
        return {
            status: 'error',
            message: 'Database health check failed',
            error: error.message
        };
    }
};

module.exports = { 
    connectToDatabase,
    checkDatabaseHealth
};