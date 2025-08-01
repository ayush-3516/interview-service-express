const { validationResult } = require('express-validator');
const { ValidationError } = require('./errorHandler');

/**
 * Middleware to validate request data using express-validator
 * Throws ValidationError if validation fails
 */
const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        throw new ValidationError('Validation failed', {
            errors: errors.array()
        });
    }
    next();
};

/**
 * Common validation patterns
 */
const patterns = {
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    password: /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[!@#$%^&*]).{8,}$/,
    phone: /^\+?[\d\s-]{10,}$/,
    url: /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/,
    objectId: /^[0-9a-fA-F]{24}$/
};

/**
 * Sanitize and validate object properties
 * @param {Object} data - Object to validate
 * @param {Object} schema - Validation schema
 * @returns {Object} - Validated and sanitized data
 * @throws {ValidationError} - If validation fails
 */
const validateObject = (data, schema) => {
    const errors = [];
    const sanitized = {};

    for (const [key, rules] of Object.entries(schema)) {
        const value = data[key];

        // Check required fields
        if (rules.required && (value === undefined || value === null || value === '')) {
            errors.push({ field: key, message: `${key} is required` });
            continue;
        }

        // Skip validation for optional empty fields
        if (!rules.required && (value === undefined || value === null || value === '')) {
            continue;
        }

        // Type validation
        if (rules.type && typeof value !== rules.type) {
            errors.push({ field: key, message: `${key} must be of type ${rules.type}` });
            continue;
        }

        // Pattern validation
        if (rules.pattern && !rules.pattern.test(value)) {
            errors.push({ field: key, message: rules.message || `${key} has invalid format` });
            continue;
        }

        // Custom validation
        if (rules.validate && !rules.validate(value)) {
            errors.push({ field: key, message: rules.message || `${key} is invalid` });
            continue;
        }

        // Add to sanitized object
        sanitized[key] = value;
    }

    if (errors.length > 0) {
        throw new ValidationError('Validation failed', { errors });
    }

    return sanitized;
};

/**
 * Common validation schemas
 */
const schemas = {
    email: {
        required: true,
        type: 'string',
        pattern: patterns.email,
        message: 'Invalid email format'
    },
    password: {
        required: true,
        type: 'string',
        pattern: patterns.password,
        message: 'Password must contain at least 8 characters, including uppercase, lowercase, number and special character'
    },
    phone: {
        required: false,
        type: 'string',
        pattern: patterns.phone,
        message: 'Invalid phone number format'
    },
    url: {
        required: false,
        type: 'string',
        pattern: patterns.url,
        message: 'Invalid URL format'
    },
    objectId: {
        required: true,
        type: 'string',
        pattern: patterns.objectId,
        message: 'Invalid ObjectId format'
    }
};

module.exports = {
    validate,
    validateObject,
    patterns,
    schemas
};
