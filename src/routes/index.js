const express = require('express');
const interviewRoutes = require('./interviewRoutes');
const historyRoutes = require('./historyRoutes');
const healthRoutes = require('./healthRoutes');
const { errorMiddleware } = require('../utils/errorHandler');

function setupRoutes(app) {
    // API version prefix
    const apiRouter = express.Router();
    const v1Router = express.Router();

    // Mount routes
    v1Router.use('/interviews', interviewRoutes);
    v1Router.use('/history', historyRoutes);
    v1Router.use('/health', healthRoutes);

    // Mount v1 router to /api/v1
    apiRouter.use('/v1', v1Router);

    // Mount API router to app
    app.use('/api', apiRouter);

    // Root route
    app.get('/', (req, res) => {
        res.json({
            message: 'Interview Service API',
            version: '1.0.0',
            docs: '/api/v1/docs'
        });
    });

    // Apply error handling middleware last
    app.use(errorMiddleware);
}

module.exports = setupRoutes;
