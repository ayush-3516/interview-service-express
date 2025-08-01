const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { jwtSecret } = require('../config/jwt');
const interviewService = require('./interviewService');
const openaiService = require('./openaiService');
const { OpenAIServiceError } = require('../utils/errorHandler');

class SocketService {
    constructor() {
        this.io = null;
        this.connectedUsers = new Map(); // userId -> Set of socket ids
        this.socketAuth = new Map(); // socket id -> user data
        this.cleanupInterval = null;
        this.activeInterviews = new Map(); // threadId -> interview session data
    }

    initialize(server) {
        this.io = new Server(server, {
            cors: {
                origin: process.env.CORS_ORIGIN || '*',
                methods: ['GET', 'POST']
            },
            pingTimeout: 60000,
            pingInterval: 25000
        });

        // Set up authentication middleware
        this.io.use(this.authenticateConnection.bind(this));

        // Set up connection handling
        this.io.on('connection', this.handleConnection.bind(this));

        // Start cleanup interval
        this.cleanupInterval = setInterval(this.cleanupStaleConnections.bind(this), 300000); // Every 5 minutes

        return this.io;
    }

    async authenticateConnection(socket, next) {
        try {
            const token = socket.handshake.auth.token || socket.handshake.headers.authorization;
            
            if (!token) {
                return next(new Error('Authentication token missing'));
            }

            // Verify JWT token
            const decoded = jwt.verify(token.replace('Bearer ', ''), jwtSecret);
            
            if (!decoded || !decoded.userId) {
                return next(new Error('Invalid authentication token'));
            }

            // Store user data in socket
            socket.user = {
                userId: decoded.userId,
                role: decoded.role || 'user'
            };

            next();
        } catch (error) {
            return next(new Error('Authentication failed'));
        }
    }

    handleConnection(socket) {
        const userId = socket.user.userId;

        // Add to connected users map
        if (!this.connectedUsers.has(userId)) {
            this.connectedUsers.set(userId, new Set());
        }
        this.connectedUsers.get(userId).add(socket.id);
        this.socketAuth.set(socket.id, socket.user);

        // Log connection
        console.log(`User ${userId} connected with socket ${socket.id}`);

        // Set up disconnect handler
        socket.on('disconnect', () => this.handleDisconnect(socket));

        // Set up error handler
        socket.on('error', (error) => {
            console.error(`Socket ${socket.id} error:`, error);
            this.cleanupSocket(socket.id);
        });

        // Set up interview-specific event handlers
        this.setupInterviewEventHandlers(socket);

        // Notify user of successful connection
        socket.emit('connection_success', {
            message: 'Successfully connected to socket server',
            socketId: socket.id
        });
    }

    setupInterviewEventHandlers(socket) {
        // Handle interview start
        socket.on('start_interview', async (data) => {
            try {
                const { userId, institutionId, agentName, jdId, topic } = data;
                
                // Send processing status
                socket.emit('interview_status', { status: 'starting', message: 'Starting interview session...' });
                
                // Start the interview
                const result = await interviewService.startInterview(
                    userId,
                    institutionId,
                    agentName,
                    jdId,
                    topic
                );

                // Store active interview data
                this.activeInterviews.set(result.threadId, {
                    sessionId: result.sessionId,
                    userId,
                    socketId: socket.id
                });

                // Stream the initial messages
                await this.streamMessages(socket, result.messages);

                socket.emit('interview_status', { 
                    status: 'ready',
                    sessionId: result.sessionId,
                    threadId: result.threadId
                });
            } catch (error) {
                this.handleError(socket, 'start_interview_error', error);
            }
        });

        // Handle interview continuation
        socket.on('continue_interview', async (data) => {
            try {
                const { threadId, userResponse, userId, institutionId } = data;
                
                // Validate active interview session
                if (!this.activeInterviews.has(threadId)) {
                    throw new Error('Interview session not found or expired');
                }

                // Send processing status
                socket.emit('interview_status', { 
                    status: 'processing',
                    message: 'Processing your response...'
                });

                // Continue the interview
                const result = await interviewService.continueInterview(
                    threadId,
                    userResponse,
                    userId,
                    institutionId
                );

                // Stream new messages
                await this.streamMessages(socket, result.messages);

                socket.emit('interview_status', { 
                    status: 'ready',
                    sessionId: result.sessionId,
                    threadId: result.threadId
                });
            } catch (error) {
                this.handleError(socket, 'continue_interview_error', error);
            }
        });

        // Handle interview finish
        socket.on('finish_interview', async (data) => {
            try {
                const { threadId, interviewId, userId, institutionId } = data;
                
                // Validate active interview session
                if (!this.activeInterviews.has(threadId)) {
                    throw new Error('Interview session not found or expired');
                }

                socket.emit('interview_status', { 
                    status: 'finishing',
                    message: 'Generating final evaluation...'
                });

                // Finish the interview
                const result = await interviewService.finishInterview(
                    threadId,
                    interviewId,
                    userId,
                    institutionId
                );

                // Stream evaluation message
                await this.streamMessages(socket, [result.messages[0]]);

                // Clean up interview session
                this.activeInterviews.delete(threadId);

                socket.emit('interview_completed', {
                    sessionId: result.sessionId,
                    evaluation: result.evaluation
                });
            } catch (error) {
                this.handleError(socket, 'finish_interview_error', error);
            }
        });

        // Handle interview cancellation
        socket.on('cancel_interview', async (data) => {
            try {
                const { threadId } = data;
                if (this.activeInterviews.has(threadId)) {
                    this.activeInterviews.delete(threadId);
                    socket.emit('interview_cancelled', { threadId });
                }
            } catch (error) {
                this.handleError(socket, 'cancel_interview_error', error);
            }
        });
    }

    async streamMessages(socket, messages) {
        for (const message of messages) {
            // Skip system messages
            if (message.role === 'system') continue;
            
            // Stream the message content
            const chunks = this.chunkMessage(message.content);
            for (const chunk of chunks) {
                socket.emit('message_chunk', {
                    role: message.role,
                    content: chunk,
                    isComplete: false
                });
                
                // Add a small delay between chunks for realistic streaming
                await new Promise(resolve => setTimeout(resolve, 50));
            }

            // Send completion signal
            socket.emit('message_chunk', {
                role: message.role,
                content: '',
                isComplete: true,
                metadata: {
                    timestamp: message.timestamp,
                    id: message.id
                }
            });
        }
    }

    chunkMessage(content, chunkSize = 100) {
        if (typeof content !== 'string') return [content];
        
        const chunks = [];
        for (let i = 0; i < content.length; i += chunkSize) {
            chunks.push(content.slice(i, i + chunkSize));
        }
        return chunks;
    }

    handleError(socket, eventName, error) {
        console.error(`${eventName}:`, error);
        
        let errorMessage = 'An unexpected error occurred';
        let statusCode = 500;

        if (error instanceof OpenAIServiceError) {
            errorMessage = error.message;
            statusCode = error.statusCode;
        }

        socket.emit('error_event', {
            type: eventName,
            message: errorMessage,
            statusCode
        });
    }

    handleDisconnect(socket) {
        const userId = socket.user.userId;
        console.log(`User ${userId} disconnected from socket ${socket.id}`);
        
        // Clean up any active interviews for this socket
        for (const [threadId, data] of this.activeInterviews.entries()) {
            if (data.socketId === socket.id) {
                this.activeInterviews.delete(threadId);
            }
        }

        this.cleanupSocket(socket.id);
    }

    cleanupSocket(socketId) {
        // Get user data before cleanup
        const userData = this.socketAuth.get(socketId);
        
        if (userData) {
            const userSockets = this.connectedUsers.get(userData.userId);
            if (userSockets) {
                userSockets.delete(socketId);
                
                // If no more sockets, remove user entry
                if (userSockets.size === 0) {
                    this.connectedUsers.delete(userData.userId);
                }
            }
        }

        // Remove socket authentication data
        this.socketAuth.delete(socketId);
    }

    cleanupStaleConnections() {
        const staleTimeout = 3600000; // 1 hour
        const now = Date.now();

        for (const [socketId, socket] of this.io.sockets.sockets) {
            const lastPing = socket.lastPing || now;
            if (now - lastPing > staleTimeout) {
                console.log(`Cleaning up stale socket: ${socketId}`);
                socket.disconnect(true);
                this.cleanupSocket(socketId);
            }
        }
    }

    // Utility methods
    isUserOnline(userId) {
        return this.connectedUsers.has(userId) && 
               this.connectedUsers.get(userId).size > 0;
    }

    getUserSockets(userId) {
        return Array.from(this.connectedUsers.get(userId) || []);
    }

    broadcastToUser(userId, event, data) {
        const userSockets = this.connectedUsers.get(userId);
        if (userSockets) {
            userSockets.forEach(socketId => {
                this.io.to(socketId).emit(event, data);
            });
        }
    }

    // Cleanup on service shutdown
    shutdown() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
        }
        
        // Disconnect all sockets
        if (this.io) {
            this.io.close();
        }

        // Clear all maps
        this.connectedUsers.clear();
        this.socketAuth.clear();
    }
}

// Create and export singleton instance
const socketService = new SocketService();
module.exports = socketService;
