// Base custom error class
class CustomError extends Error {
    constructor(message, statusCode = 500, details = null) {
        super(message);
        this.name = this.constructor.name;
        this.statusCode = statusCode;
        this.details = details;
        Error.captureStackTrace(this, this.constructor);
    }
}

class ValidationError extends CustomError {
    constructor(message, details = null) {
        super(message, 400, details);
    }
}

class AuthenticationError extends CustomError {
    constructor(message = 'Authentication failed') {
        super(message, 401);
    }
}

class AuthorizationError extends CustomError {
    constructor(message = 'Not authorized') {
        super(message, 403);
    }
}

class NotFoundError extends CustomError {
    constructor(message = 'Resource not found') {
        super(message, 404);
    }
}

class OpenAIServiceError extends Error {
    constructor(message, statusCode = 500, details = null) {
        super(message);
        this.name = 'OpenAIServiceError';
        this.statusCode = statusCode;
        this.details = details;
    }
}

function handleOpenAIError(error) {
    if (error.response) {
        // OpenAI API error
        return new OpenAIServiceError(
            error.response.data.error.message,
            error.response.status,
            error.response.data
        );
    } else if (error.message) {
        // Network or other errors
        return new OpenAIServiceError(error.message);
    }
    // Fallback for unexpected errors
    return new OpenAIServiceError('An unexpected error occurred');
}

// Central error handling middleware
function errorMiddleware(err, req, res, next) {
    const logger = require('./logger');
    
    // Log the error
    logger.error({
        error: {
            message: err.message,
            stack: err.stack,
            details: err.details || {},
            name: err.name,
        },
        request: {
            method: req.method,
            url: req.url,
            params: req.params,
            query: req.query,
            body: req.body,
        }
    });

    // Determine status code
    const statusCode = err.statusCode || 500;
    
    // Send response
    res.status(statusCode).json({
        success: false,
        error: {
            message: err.message,
            code: statusCode,
            ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
            ...(err.details && { details: err.details })
        }
    });
}

module.exports = {
    CustomError,
    ValidationError,
    AuthenticationError,
    AuthorizationError,
    NotFoundError,
    OpenAIServiceError,
    handleOpenAIError,
    errorMiddleware
};
