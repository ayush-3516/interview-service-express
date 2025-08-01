const express = require('express');
const cors = require('./middleware/corsMiddleware');
const securityMiddleware = require('./middleware/securityMiddleware');
const { requestLogger } = require('./utils/logger');
const { queryMonitorMiddleware } = require('./middleware/queryMonitorMiddleware');
const setupRoutes = require('./routes');

function createApp() {
    const app = express();

    // Basic middleware
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Security middleware
    app.use(cors);
    app.use(securityMiddleware);

    // Logging and monitoring
    app.use(requestLogger);
    app.use(queryMonitorMiddleware);

    // Set up routes
    setupRoutes(app);

    return app;
}

module.exports = createApp;
