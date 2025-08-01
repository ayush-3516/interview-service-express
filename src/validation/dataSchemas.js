const { body } = require('express-validator');
const mongoose = require('mongoose');

// Common validation patterns
const patterns = {
    objectId: /^[0-9a-fA-F]{24}$/,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    password: /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d@$!%*#?&]{8,}$/
};

// Validation schemas
const validationSchemas = {
    // Interview session validation
    createSession: [
        body('userId')
            .matches(patterns.objectId)
            .withMessage('Invalid userId format')
            .custom(value => mongoose.Types.ObjectId.isValid(value))
            .withMessage('Invalid userId'),
        body('institutionId')
            .matches(patterns.objectId)
            .withMessage('Invalid institutionId format'),
        body('metadata.difficulty')
            .optional()
            .isIn(['easy', 'medium', 'hard'])
            .withMessage('Invalid difficulty level'),
        body('metadata.topics')
            .optional()
            .isArray()
            .withMessage('Topics must be an array')
    ],

    // User validation
    createUser: [
        body('email')
            .matches(patterns.email)
            .withMessage('Invalid email format')
            .normalizeEmail(),
        body('name')
            .trim()
            .isLength({ min: 2, max: 100 })
            .withMessage('Name must be between 2 and 100 characters'),
        body('password')
            .matches(patterns.password)
            .withMessage('Password must be at least 8 characters and contain letters and numbers')
    ],

    // Message validation
    createMessage: [
        body('sessionId')
            .matches(patterns.objectId)
            .withMessage('Invalid sessionId format'),
        body('role')
            .isIn(['system', 'user', 'assistant'])
            .withMessage('Invalid role'),
        body('content')
            .trim()
            .notEmpty()
            .withMessage('Content cannot be empty')
    ],

    // API call validation
    createApiCall: [
        body('sessionId')
            .matches(patterns.objectId)
            .withMessage('Invalid sessionId format'),
        body('endpoint')
            .trim()
            .notEmpty()
            .withMessage('Endpoint cannot be empty'),
        body('status')
            .isInt({ min: 100, max: 599 })
            .withMessage('Invalid status code')
    ]
};

// Custom validation middleware
const validateObjectId = (value) => {
    if (!mongoose.Types.ObjectId.isValid(value)) {
        throw new Error('Invalid ObjectId');
    }
    return true;
};

// Data sanitization middleware
const sanitizeData = (data) => {
    const sanitized = { ...data };
    
    // Remove any null or undefined values
    Object.keys(sanitized).forEach(key => {
        if (sanitized[key] === null || sanitized[key] === undefined) {
            delete sanitized[key];
        }
    });

    // Trim string values
    Object.keys(sanitized).forEach(key => {
        if (typeof sanitized[key] === 'string') {
            sanitized[key] = sanitized[key].trim();
        }
    });

    return sanitized;
};

module.exports = {
    patterns,
    validationSchemas,
    validateObjectId,
    sanitizeData
};
