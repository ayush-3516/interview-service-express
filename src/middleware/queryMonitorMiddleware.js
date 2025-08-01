const mongoose = require('mongoose');

// Threshold for slow queries in milliseconds
const SLOW_QUERY_THRESHOLD = 100;

// Store query statistics
const queryStats = new Map();

// Monitor mongoose queries
mongoose.set('debug', function(collection, method, query, doc, options) {
    const startTime = Date.now();
    const originalCallback = options.callback;

    options.callback = function(err, result) {
        const endTime = Date.now();
        const duration = endTime - startTime;

        // Track slow queries
        if (duration > SLOW_QUERY_THRESHOLD) {
            const queryKey = `${collection}.${method}`;
            const stats = queryStats.get(queryKey) || { count: 0, totalTime: 0, slowQueries: [] };

            stats.count++;
            stats.totalTime += duration;
            stats.slowQueries.push({
                query,
                duration,
                timestamp: new Date(),
                collection,
                method
            });

            // Keep only last 100 slow queries
            if (stats.slowQueries.length > 100) {
                stats.slowQueries.shift();
            }

            queryStats.set(queryKey, stats);

            console.warn(`Slow query detected (${duration}ms):`, {
                collection,
                method,
                query,
                options: JSON.stringify(options)
            });
        }

        if (originalCallback) {
            originalCallback(err, result);
        }
    };
});

// Middleware to add query monitoring headers
const queryMonitorMiddleware = (req, res, next) => {
    const start = Date.now();

    // Add listener for response finish
    res.on('finish', () => {
        const duration = Date.now() - start;
        res.setHeader('X-Query-Time', duration);

        if (duration > SLOW_QUERY_THRESHOLD) {
            console.warn(`Slow API request detected (${duration}ms): ${req.method} ${req.url}`);
        }
    });

    next();
};

// Get query statistics
const getQueryStats = () => {
    const stats = [];
    for (const [queryKey, queryData] of queryStats) {
        stats.push({
            queryKey,
            count: queryData.count,
            averageTime: queryData.totalTime / queryData.count,
            totalTime: queryData.totalTime,
            recentSlowQueries: queryData.slowQueries.slice(-5) // Last 5 slow queries
        });
    }
    return stats;
};

// Reset query statistics
const resetQueryStats = () => {
    queryStats.clear();
};

module.exports = {
    queryMonitorMiddleware,
    getQueryStats,
    resetQueryStats
};
