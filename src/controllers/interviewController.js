const interviewService = require('../services/interviewService');

const startInterview = async (req, res) => {
    try {
        const { userId, institutionId, agentName, jdId, topic } = req.body;

        // Input validation
        if (!userId || !institutionId) {
            return res.status(400).json({
                error: 'Missing required fields: userId and institutionId are required'
            });
        }

        const result = await interviewService.startInterview(
            userId,
            institutionId,
            agentName,
            jdId,
            topic
        );

        res.status(201).json(result);
    } catch (error) {
        res.status(error.statusCode || 500).json({
            error: error.message,
            details: error.details
        });
    }
};

const continueInterview = async (req, res) => {
    try {
        const { threadId, userResponse, userId, institutionId } = req.body;

        // Input validation
        if (!threadId || !userResponse || !userId || !institutionId) {
            return res.status(400).json({
                error: 'Missing required fields: threadId, userResponse, userId, and institutionId are required'
            });
        }

        const result = await interviewService.continueInterview(
            threadId,
            userResponse,
            userId,
            institutionId
        );

        res.status(200).json(result);
    } catch (error) {
        res.status(error.statusCode || 500).json({
            error: error.message,
            details: error.details
        });
    }
};

const finishInterview = async (req, res) => {
    try {
        const { threadId, interviewId, userId, institutionId } = req.body;

        // Input validation
        if (!threadId || !interviewId || !userId || !institutionId) {
            return res.status(400).json({
                error: 'Missing required fields: threadId, interviewId, userId, and institutionId are required'
            });
        }

        const result = await interviewService.finishInterview(
            threadId,
            interviewId,
            userId,
            institutionId
        );

        res.status(200).json(result);
    } catch (error) {
        res.status(error.statusCode || 500).json({
            error: error.message,
            details: error.details
        });
    }
};

const startVoiceInterview = async (req, res) => {
    try {
        const { userId, institutionId, agentName, jdId, topic, voiceConfig } = req.body;

        // Input validation
        if (!userId || !institutionId || !voiceConfig) {
            return res.status(400).json({
                error: 'Missing required fields: userId, institutionId, and voiceConfig are required'
            });
        }

        // Voice interviews would need additional setup here
        // This is a placeholder for the voice interview setup
        // You would likely integrate with a voice service here

        // For now, we'll use the same flow as text interviews
        const result = await interviewService.startInterview(
            userId,
            institutionId,
            agentName,
            jdId,
            topic
        );

        // Additional voice-specific setup would go here
        // For example, initializing WebSocket connection for voice streaming

        res.status(201).json({
            ...result,
            voiceEnabled: true,
            voiceConfig
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            error: error.message,
            details: error.details
        });
    }
};

const continueVoiceInterview = async (req, res) => {
    try {
        const { threadId, audioData, userId, institutionId } = req.body;

        // Input validation
        if (!threadId || !audioData || !userId || !institutionId) {
            return res.status(400).json({
                error: 'Missing required fields: threadId, audioData, userId, and institutionId are required'
            });
        }

        // Here you would:
        // 1. Process the audio data (convert to text)
        // 2. Pass the text to the interview service
        // This is a placeholder for audio processing
        const userResponse = "Placeholder: Convert audio to text here";

        const result = await interviewService.continueInterview(
            threadId,
            userResponse,
            userId,
            institutionId
        );

        // Convert assistant's response to speech if needed
        // This is a placeholder for text-to-speech conversion

        res.status(200).json({
            ...result,
            voiceEnabled: true
        });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            error: error.message,
            details: error.details
        });
    }
};

module.exports = {
    startInterview,
    continueInterview,
    finishInterview,
    startVoiceInterview,
    continueVoiceInterview
};
