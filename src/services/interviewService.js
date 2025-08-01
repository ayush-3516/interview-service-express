const openaiService = require('./openaiService');
const { InterviewSession, User, Message } = require('../models/models');
const { OpenAIServiceError } = require('../utils/errorHandler');

class InterviewService {
    /**
     * Starts a new interview session
     * @param {string} userId - User ID
     * @param {string} institutionId - Institution ID
     * @param {string} agentName - Name of the interview agent
     * @param {string} [jdId] - Optional job description ID
     * @param {string} [topic] - Optional interview topic
     * @returns {Promise<Object>} Interview session details
     */
    async startInterview(userId, institutionId, agentName, jdId, topic) {
        try {
            // Load user profile
            const profile = await this.loadUserProfile(userId, institutionId);
            
            // Create OpenAI thread
            const threadId = await openaiService.createThread();
            
            // Create interview assistant
            const assistantId = await openaiService.createAssistant({
                name: agentName || "Technical Interview Assistant",
                instructions: await this.generateInitialPrompt(profile, jdId, topic),
                tools: [{ type: "code_interpreter" }]
            });
            
            // Create interview session
            const session = new InterviewSession({
                userId,
                metadata: {
                    topics: topic ? [topic] : [],
                    jobDescriptionId: jdId
                },
                threadId,
                assistantId
            });
            await session.save();

            // Send initial message
            const welcomeMessage = await openaiService.addMessageToThread(
                threadId,
                "Hello! I'm your interviewer today. Let's begin with your first question.",
                session._id
            );

            // Run assistant to get first question
            const run = await openaiService.runAssistant(threadId, assistantId, session._id);
            
            // Get assistant's response
            const messages = await openaiService.getMessages(threadId, session._id);
            
            return {
                sessionId: session._id,
                threadId,
                messages
            };
        } catch (error) {
            throw new OpenAIServiceError('Failed to start interview', 500, error);
        }
    }

    /**
     * Continues an ongoing interview session
     * @param {string} threadId - OpenAI thread ID
     * @param {string} userResponse - User's response
     * @param {string} userId - User ID
     * @param {string} institutionId - Institution ID
     * @returns {Promise<Object>} Updated interview session
     */
    async continueInterview(threadId, userResponse, userId, institutionId) {
        try {
            // Find active session
            const session = await InterviewSession.findOne({
                userId,
                threadId,
                status: 'active'
            });

            if (!session) {
                throw new OpenAIServiceError('Interview session not found', 404);
            }

            // Add user's response to thread
            await openaiService.addMessageToThread(
                threadId,
                userResponse,
                session._id
            );

            // Run assistant to get next response
            await openaiService.runAssistant(threadId, session.assistantId, session._id);
            
            // Get updated messages
            const messages = await openaiService.getMessages(threadId, session._id);
            
            return {
                sessionId: session._id,
                threadId,
                messages
            };
        } catch (error) {
            throw new OpenAIServiceError('Failed to continue interview', 500, error);
        }
    }

    /**
     * Finishes an interview session and generates evaluation
     * @param {string} threadId - OpenAI thread ID
     * @param {string} interviewId - Interview session ID
     * @param {string} userId - User ID
     * @param {string} institutionId - Institution ID
     * @returns {Promise<Object>} Final evaluation and feedback
     */
    async finishInterview(threadId, interviewId, userId, institutionId) {
        try {
            const session = await InterviewSession.findOne({
                _id: interviewId,
                userId,
                threadId,
                status: 'active'
            });

            if (!session) {
                throw new OpenAIServiceError('Interview session not found', 404);
            }

            // Add evaluation request to thread
            await openaiService.addMessageToThread(
                threadId,
                "Please provide a detailed evaluation of this interview including technical score, communication score, problem-solving score, and overall feedback.",
                session._id
            );

            // Run assistant to generate evaluation
            await openaiService.runAssistant(threadId, session.assistantId, session._id);
            
            // Get evaluation message
            const messages = await openaiService.getMessages(threadId, session._id);
            const evaluationMessage = messages[0]; // Most recent message

            // Parse evaluation (assuming structured response from the AI)
            const evaluation = this.parseEvaluation(evaluationMessage.content);
            
            // Update session with evaluation and mark as completed
            session.status = 'completed';
            session.endTime = new Date();
            session.evaluation = evaluation;
            await session.save();

            return {
                sessionId: session._id,
                evaluation,
                messages
            };
        } catch (error) {
            throw new OpenAIServiceError('Failed to finish interview', 500, error);
        }
    }

    /**
     * Loads user profile data
     * @param {string} userId - User ID
     * @param {string} institutionId - Institution ID
     * @returns {Promise<Object>} User profile data
     */
    async loadUserProfile(userId, institutionId) {
        try {
            const user = await User.findById(userId)
                .select('-passwordHash')
                .populate('sessions');

            if (!user) {
                throw new OpenAIServiceError('User not found', 404);
            }

            // Get relevant user data
            const profile = {
                name: user.name,
                preferences: user.preferences,
                previousSessions: user.sessions.length,
                topicsAttempted: [...new Set(user.sessions.flatMap(s => s.metadata.topics))],
                averageScore: this.calculateAverageScore(user.sessions)
            };

            return profile;
        } catch (error) {
            throw new OpenAIServiceError('Failed to load user profile', 500, error);
        }
    }

    /**
     * Generates initial prompt for the interview
     * @param {Object} profile - User profile data
     * @param {string} [jobDescription] - Optional job description
     * @param {string} [topic] - Optional specific topic
     * @returns {Promise<string>} Generated prompt
     */
    async generateInitialPrompt(profile, jobDescription, topic) {
        let prompt = `You are a technical interviewer conducting an interview. 
Your role is to:
1. Ask clear, focused technical questions
2. Evaluate the candidate's responses
3. Provide appropriate follow-up questions
4. Give constructive feedback
5. Maintain a professional and encouraging tone

Candidate Profile:
- Name: ${profile.name}
- Previous interview sessions: ${profile.previousSessions}
- Preferred difficulty: ${profile.preferences.difficulty}
- Topics previously covered: ${profile.topicsAttempted.join(', ')}`;

        if (jobDescription) {
            prompt += `\n\nJob Description Context: ${jobDescription}`;
        }

        if (topic) {
            prompt += `\n\nFocus Area: The interview should focus on ${topic}`;
        }

        prompt += `\n\nPlease start the interview with an appropriate technical question.`;

        return prompt;
    }

    /**
     * Parses evaluation message to structured format
     * @private
     */
    parseEvaluation(evaluationContent) {
        // This is a simple implementation - you might want to use more sophisticated parsing
        const evaluation = {
            technicalScore: 0,
            communicationScore: 0,
            problemSolvingScore: 0,
            overallFeedback: ''
        };

        try {
            // Assuming AI returns evaluation in a somewhat structured format
            if (typeof evaluationContent === 'string') {
                // Extract scores (assuming they're mentioned in the format "Score: XX")
                const technicalMatch = evaluationContent.match(/technical.*?(\d+)/i);
                const communicationMatch = evaluationContent.match(/communication.*?(\d+)/i);
                const problemSolvingMatch = evaluationContent.match(/problem.*?solving.*?(\d+)/i);

                if (technicalMatch) evaluation.technicalScore = parseInt(technicalMatch[1]);
                if (communicationMatch) evaluation.communicationScore = parseInt(communicationMatch[1]);
                if (problemSolvingMatch) evaluation.problemSolvingScore = parseInt(problemSolvingMatch[1]);

                // Extract overall feedback (assuming it's the last paragraph)
                const paragraphs = evaluationContent.split('\n\n');
                evaluation.overallFeedback = paragraphs[paragraphs.length - 1];
            }
        } catch (error) {
            console.error('Error parsing evaluation:', error);
        }

        return evaluation;
    }

    /**
     * Calculates average score from previous sessions
     * @private
     */
    calculateAverageScore(sessions) {
        if (!sessions || sessions.length === 0) return null;

        const scores = sessions
            .filter(s => s.score !== undefined)
            .map(s => s.score);

        if (scores.length === 0) return null;

        return scores.reduce((a, b) => a + b, 0) / scores.length;
    }
}

module.exports = new InterviewService();
