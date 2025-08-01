# Interview Service Node.js

A robust Node.js service for managing interviews with features like real-time communication, file handling, and AI integration.

## Features

- RESTful API endpoints for interview management
- Real-time communication using Socket.IO
- OpenAI integration for AI-powered features
- MongoDB database integration
- JWT authentication
- File upload capabilities
- CORS support
- Environment variable configuration

## Prerequisites

- Node.js (v14 or higher)
- MongoDB
- npm or yarn

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and update the values:
   ```bash
   cp .env.example .env
   ```
4. Start the server:
   ```bash
   npm start
   ```

## Project Structure

```
interview-service-nodejs/
├── src/
│   ├── controllers/    # Route controllers
│   ├── services/      # Business logic
│   ├── models/        # Database models
│   ├── middleware/    # Custom middleware
│   ├── utils/         # Utility functions
│   ├── routes/        # API routes
│   └── config/        # Configuration files
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

## Environment Variables

- `PORT`: Server port (default: 3000)
- `NODE_ENV`: Environment (development/production)
- `MONGODB_URI`: MongoDB connection string
- `JWT_SECRET`: Secret key for JWT
- `JWT_EXPIRES_IN`: JWT expiration time
- `OPENAI_API_KEY`: OpenAI API key
- `MAX_FILE_SIZE`: Maximum file upload size
- `UPLOAD_PATH`: Path for file uploads

## License

ISC
