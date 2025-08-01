const winston = require('winston');
const path = require('path');

// Define log formats
const formats = {
    console: winston.format.combine(
        winston.format.colorize(),
        winston.format.timestamp(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
            return `${timestamp} [${level}]: ${typeof message === 'object' ? JSON.stringify(message) : message} ${
                Object.keys(meta).length ? JSON.stringify(meta, null, 2) : ''
            }`;
        })
    ),
    file: winston.format.combine(
        winston.format.timestamp(),
        winston.format.json()
    )
};

// Create logger instance
const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    transports: [
        // Console transport
        new winston.transports.Console({
            format: formats.console
        }),
        // File transport for errors
        new winston.transports.File({
            filename: path.join('logs', 'error.log'),
            level: 'error',
            format: formats.file,
            maxsize: 5242880, // 5MB
            maxFiles: 5
        }),
        // File transport for all logs
        new winston.transports.File({
            filename: path.join('logs', 'combined.log'),
            format: formats.file,
            maxsize: 5242880, // 5MB
            maxFiles: 5
        })
    ]
});

// Add request logging middleware
const requestLogger = (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.info({
            type: 'request',
            method: req.method,
            url: req.url,
            status: res.statusCode,
            duration,
            ip: req.ip,
            userAgent: req.get('user-agent')
        });
    });
    next();
};

module.exports = {
    logger,
    requestLogger
};
