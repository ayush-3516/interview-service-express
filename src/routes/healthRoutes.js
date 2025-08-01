const express = require('express');
const { checkDatabaseHealth } = require('../config/database');
const router = express.Router();

// Basic health check
router.get('/', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date(),
        uptime: process.uptime()
    });
});

// Database health check
router.get('/database', async (req, res) => {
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

// Memory usage check
router.get('/memory', (req, res) => {
    const used = process.memoryUsage();
    res.status(200).json({
        status: 'healthy',
        memory: {
            rss: `${Math.round(used.rss / 1024 / 1024 * 100) / 100} MB`,
            heapTotal: `${Math.round(used.heapTotal / 1024 / 1024 * 100) / 100} MB`,
            heapUsed: `${Math.round(used.heapUsed / 1024 / 1024 * 100) / 100} MB`,
            external: `${Math.round(used.external / 1024 / 1024 * 100) / 100} MB`
        }
    });
});

module.exports = router;
