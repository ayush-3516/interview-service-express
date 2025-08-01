const express = require('express');
const http = require('http');
const { connectToDatabase } = require('./config/database');
const createApp = require('./app');
const socketService = require('./services/socketService');
const { logger } = require('./utils/logger');

class Server {
    constructor() {
        this.app = createApp();
        this.server = http.createServer(this.app);
        this.port = process.env.PORT || 3000;
        this.mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/interview_service';
        this.isShuttingDown = false;
    }

    async initialize() {
        try {
            // Connect to MongoDB
            await connectToDatabase(this.mongoUri);
            logger.info('Connected to MongoDB successfully');

            // Initialize Socket.IO
            socketService.initialize(this.server);
            logger.info('Socket.IO initialized successfully');

            // Start server
            await this.start();
            logger.info(`Server is running on port ${this.port}`);

            // Setup process handlers
            this.setupProcessHandlers();
            logger.info('Process handlers initialized');

            return this.server;
        } catch (error) {
            logger.error('Failed to initialize server:', error);
            throw error;
        }
    }

    async start() {
        return new Promise((resolve) => {
            this.server.listen(this.port, () => {
                logger.info(`Server is listening on port ${this.port}`);
                resolve();
            });
        });
    }

    setupProcessHandlers() {
        // Handle normal termination
        process.on('SIGTERM', () => this.gracefulShutdown('SIGTERM'));
        process.on('SIGINT', () => this.gracefulShutdown('SIGINT'));

        // Handle uncaught exceptions
        process.on('uncaughtException', (error) => {
            logger.error('Uncaught Exception:', error);
            this.gracefulShutdown('uncaughtException');
        });

        // Handle unhandled promise rejections
        process.on('unhandledRejection', (reason, promise) => {
            logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
            this.gracefulShutdown('unhandledRejection');
        });
    }

    async gracefulShutdown(signal) {
        if (this.isShuttingDown) {
            return;
        }

        this.isShuttingDown = true;
        logger.info(`Received ${signal}. Starting graceful shutdown...`);

        try {
            // Stop accepting new connections
            this.server.close(() => {
                logger.info('HTTP server closed');
            });

            // Shutdown Socket.IO connections
            socketService.shutdown();
            logger.info('Socket.IO connections closed');

            // Close database connection
            if (require('mongoose').connection.readyState === 1) {
                await require('mongoose').connection.close();
                logger.info('Database connection closed');
            }

            logger.info('Graceful shutdown completed');
            process.exit(0);
        } catch (error) {
            logger.error('Error during graceful shutdown:', error);
            process.exit(1);
        }
    }

    // Health check method
    async healthCheck() {
        const health = {
            uptime: process.uptime(),
            timestamp: new Date(),
            memory: process.memoryUsage(),
            cpu: process.cpuUsage(),
            pid: process.pid,
            env: process.env.NODE_ENV,
            status: 'healthy'
        };

        try {
            // Check database connection
            const dbHealth = await require('./config/database').checkDatabaseHealth();
            health.database = dbHealth;

            // Check Socket.IO status
            health.socketio = {
                status: socketService.io ? 'connected' : 'disconnected',
                connections: socketService.connectedUsers.size
            };

            return health;
        } catch (error) {
            health.status = 'unhealthy';
            health.error = error.message;
            return health;
        }
    }
}

// Create and export server instance
const server = new Server();

// Export for testing and direct usage
module.exports = server;

// Start server if this file is run directly
if (require.main === module) {
    // Load environment variables
    require('dotenv').config();
    
    server.initialize().catch((error) => {
        logger.error('Failed to start server:', error);
        process.exit(1);
    });
}
