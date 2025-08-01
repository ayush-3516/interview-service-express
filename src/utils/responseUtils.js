/**
 * Standard response utility functions for consistent API responses
 */

// Success response
function success(res, data = null, message = 'Success', statusCode = 200) {
    return res.status(statusCode).json({
        success: true,
        message,
        data
    });
}

// Error response
function error(res, message = 'Internal Server Error', statusCode = 500, details = null) {
    return res.status(statusCode).json({
        success: false,
        message,
        ...(details && { details })
    });
}

// Paginated response
function paginated(res, {
    data,
    page,
    limit,
    total,
    message = 'Success'
}) {
    return res.status(200).json({
        success: true,
        message,
        data,
        pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            totalPages: Math.ceil(total / limit)
        }
    });
}

// No content response
function noContent(res) {
    return res.status(204).send();
}

// Created response
function created(res, data = null, message = 'Resource created successfully') {
    return res.status(201).json({
        success: true,
        message,
        data
    });
}

module.exports = {
    success,
    error,
    paginated,
    noContent,
    created
};
