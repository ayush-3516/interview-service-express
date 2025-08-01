const helmet = require('helmet');

// Security middleware configuration
const securityMiddleware = [
    // Basic security headers using helmet
    helmet(),
    
    // Custom security headers
    (req, res, next) => {
        // Strict Transport Security
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        
        // Prevent clickjacking
        res.setHeader('X-Frame-Options', 'DENY');
        
        // XSS Protection
        res.setHeader('X-XSS-Protection', '1; mode=block');
        
        // Disable content-type sniffing
        res.setHeader('X-Content-Type-Options', 'nosniff');
        
        // Referrer Policy
        res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        
        // Content Security Policy
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline';");
        
        next();
    }
];

module.exports = securityMiddleware;
