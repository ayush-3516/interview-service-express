const { InterviewSession, User } = require('../models/models');
const { ValidationError, NotFoundError } = require('../utils/errorHandler');
const { success, error, paginated } = require('../utils/responseUtils');
const { validateObject, schemas } = require('../utils/validationUtils');

/**
 * Get interview history for a specific user
 */
const getInterviewsByUserId = async (req, res) => {
    try {
        // Validate parameters
        const { userId } = req.params;
        const { page = 1, limit = 10 } = req.query;

        validateObject({ userId }, { userId: schemas.objectId });

        // Query interviews with pagination
        const totalInterviews = await InterviewSession.countDocuments({ userId });
        const interviews = await InterviewSession.find({ userId })
            .sort({ startTime: -1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .select({
                startTime: 1,
                endTime: 1,
                status: 1,
                score: 1,
                metadata: 1,
                evaluation: 1
            });

        return paginated(res, {
            data: interviews,
            page,
            limit,
            total: totalInterviews,
            message: 'Interview history retrieved successfully'
        });
    } catch (error) {
        if (error instanceof ValidationError) {
            return error(res, error.message, 400, error.details);
        }
        return error(res, error.message);
    }
};

/**
 * Get detailed interview transcript by session ID
 */
const getInterviewTranscript = async (req, res) => {
    try {
        const { sessionId } = req.params;
        validateObject({ sessionId }, { sessionId: schemas.objectId });

        const session = await InterviewSession.findById(sessionId)
            .populate('messages');

        if (!session) {
            throw new NotFoundError('Interview session not found');
        }

        return success(res, {
            sessionId: session._id,
            startTime: session.startTime,
            endTime: session.endTime,
            status: session.status,
            messages: session.messages,
            metadata: session.metadata
        });
    } catch (error) {
        if (error instanceof ValidationError) {
            return error(res, error.message, 400, error.details);
        }
        if (error instanceof NotFoundError) {
            return error(res, error.message, 404);
        }
        return error(res, error.message);
    }
};

/**
 * Get aggregated performance metrics for a user
 */
const getPerformanceAnalytics = async (req, res) => {
    try {
        const { userId } = req.params;
        const { startDate, endDate } = req.query;

        validateObject({ userId }, { userId: schemas.objectId });

        // Build query
        const query = { userId };
        if (startDate || endDate) {
            query.startTime = {};
            if (startDate) query.startTime.$gte = new Date(startDate);
            if (endDate) query.startTime.$lte = new Date(endDate);
        }

        const sessions = await InterviewSession.find(query)
            .select('score evaluation metadata');

        // Calculate analytics
        const analytics = {
            totalSessions: sessions.length,
            completedSessions: sessions.filter(s => s.status === 'completed').length,
            averageScores: {
                overall: calculateAverage(sessions.map(s => s.score)),
                technical: calculateAverage(sessions.map(s => s.evaluation?.technicalScore)),
                communication: calculateAverage(sessions.map(s => s.evaluation?.communicationScore)),
                problemSolving: calculateAverage(sessions.map(s => s.evaluation?.problemSolvingScore))
            },
            topicBreakdown: calculateTopicBreakdown(sessions),
            progressOverTime: calculateProgressOverTime(sessions),
            averageDuration: calculateAverageDuration(sessions)
        };

        return success(res, analytics);
    } catch (error) {
        if (error instanceof ValidationError) {
            return error(res, error.message, 400, error.details);
        }
        return error(res, error.message);
    }
};

/**
 * Update interview feedback and scores
 */
const updateInterviewFeedback = async (req, res) => {
    try {
        const { sessionId } = req.params;
        const { score, feedback, evaluation } = req.body;

        validateObject({ sessionId }, { sessionId: schemas.objectId });
        validateObject({
            score,
            feedback
        }, {
            score: { type: 'number', required: true, validate: val => val >= 0 && val <= 100 },
            feedback: { type: 'string', required: true }
        });

        const session = await InterviewSession.findById(sessionId);
        if (!session) {
            throw new NotFoundError('Interview session not found');
        }

        // Update session
        session.score = score;
        session.feedback = feedback;
        if (evaluation) {
            session.evaluation = {
                ...session.evaluation,
                ...evaluation
            };
        }
        await session.save();

        return success(res, session, 'Interview feedback updated successfully');
    } catch (error) {
        if (error instanceof ValidationError) {
            return error(res, error.message, 400, error.details);
        }
        if (error instanceof NotFoundError) {
            return error(res, error.message, 404);
        }
        return error(res, error.message);
    }
};

/**
 * Data migration utility for interview history
 */
const migrateInterviewData = async (req, res) => {
    try {
        const { userId } = req.params;
        const { targetFormat, includeMessages } = req.body;

        validateObject({ userId }, { userId: schemas.objectId });

        // Fetch all user's interview sessions
        const sessions = await InterviewSession.find({ userId })
            .populate(includeMessages ? 'messages' : '');

        // Transform data according to target format
        const migratedData = sessions.map(session => {
            const baseData = {
                id: session._id,
                startTime: session.startTime,
                endTime: session.endTime,
                status: session.status,
                score: session.score,
                feedback: session.feedback,
                metadata: session.metadata,
                evaluation: session.evaluation
            };

            if (includeMessages && session.messages) {
                baseData.messages = session.messages;
            }

            return baseData;
        });

        return success(res, {
            userId,
            totalSessions: migratedData.length,
            data: migratedData
        }, 'Interview data migrated successfully');
    } catch (error) {
        if (error instanceof ValidationError) {
            return error(res, error.message, 400, error.details);
        }
        return error(res, error.message);
    }
};

// Helper functions
const calculateAverage = (numbers) => {
    const validNumbers = numbers.filter(n => n != null);
    return validNumbers.length > 0
        ? validNumbers.reduce((a, b) => a + b, 0) / validNumbers.length
        : 0;
};

const calculateTopicBreakdown = (sessions) => {
    const breakdown = {};
    sessions.forEach(session => {
        session.metadata.topics?.forEach(topic => {
            breakdown[topic] = (breakdown[topic] || 0) + 1;
        });
    });
    return breakdown;
};

const calculateProgressOverTime = (sessions) => {
    return sessions
        .sort((a, b) => a.startTime - b.startTime)
        .map(session => ({
            date: session.startTime,
            score: session.score,
            technicalScore: session.evaluation?.technicalScore,
            communicationScore: session.evaluation?.communicationScore,
            problemSolvingScore: session.evaluation?.problemSolvingScore
        }));
};

const calculateAverageDuration = (sessions) => {
    const completedSessions = sessions.filter(s => 
        s.startTime && s.endTime && s.status === 'completed'
    );
    
    if (completedSessions.length === 0) return 0;
    
    const totalDuration = completedSessions.reduce((sum, session) => 
        sum + (session.endTime - session.startTime), 0);
    
    return totalDuration / completedSessions.length;
};

module.exports = {
    getInterviewsByUserId,
    getInterviewTranscript,
    getPerformanceAnalytics,
    updateInterviewFeedback,
    migrateInterviewData
};
