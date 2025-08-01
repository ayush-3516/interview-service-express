require('dotenv').config();
const server = require('./server');

server.initialize().catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
});
