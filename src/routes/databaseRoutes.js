const express = require('express');
const { checkDatabaseHealth } = require('../config/database');
const { getQueryStats, resetQueryStats } = require('../middleware/queryMonitorMiddleware');
const router = express.Router();

// Health check endpoint
router.get('/health', async (req, res) => {
    try {
        const healthStatus = await checkDatabaseHealth();
        res.status(healthStatus.status === 'healthy' ? 200 : 503).json(healthStatus);
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: 'Health check failed',
            error: error.message
        });
    }
});

// Database metrics endpoint
router.get('/metrics', async (req, res) => {
    try {
        const queryMetrics = getQueryStats();
        res.json({
            status: 'success',
            metrics: queryMetrics
        });
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: 'Failed to get database metrics',
            error: error.message
        });
    }
});

// Reset metrics endpoint (admin only)
router.post('/metrics/reset', async (req, res) => {
    try {
        resetQueryStats();
        res.json({
            status: 'success',
            message: 'Query metrics reset successfully'
        });
    } catch (error) {
        res.status(500).json({
            status: 'error',
            message: 'Failed to reset metrics',
            error: error.message
        });
    }
});

module.exports = router;
