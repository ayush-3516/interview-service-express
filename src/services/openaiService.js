const openai = require('../config/openai');
const { OpenAIServiceError, handleOpenAIError } = require('../utils/errorHandler');
const { APICall } = require('../models/models');
const analyticsService = require('./analyticsService');

class OpenAIService {
    /**
     * Creates a new thread for conversation
     * @returns {Promise<string>} The created thread ID
     */
    async createThread() {
        try {
            const thread = await openai.beta.threads.create();
            return thread.id;
        } catch (error) {
            throw handleOpenAIError(error);
        }
    }

    /**
     * Creates a new assistant
     * @param {Object} options - Assistant configuration options
     * @returns {Promise<string>} The created assistant ID
     */
    async createAssistant(options = {}) {
        try {
            const defaultOptions = {
                name: "Interview Assistant",
                model: "gpt-4-turbo-preview",
                instructions: "You are a helpful coding interview assistant.",
                tools: [{ type: "code_interpreter" }]
            };

            const assistant = await openai.beta.assistants.create({
                ...defaultOptions,
                ...options
            });

            return assistant.id;
        } catch (error) {
            throw handleOpenAIError(error);
        }
    }

    /**
     * Adds a message to an existing thread
     * @param {string} threadId - The ID of the thread
     * @param {string} content - The message content
     * @param {string} sessionId - The interview session ID for tracking
     * @returns {Promise<Object>} The created message
     */
    async addMessageToThread(threadId, content, sessionId) {
        try {
            const message = await openai.beta.threads.messages.create(threadId, {
                role: "user",
                content: content
            });

            // Track API usage
            await this.trackApiCall(sessionId, "threads.messages.create", {
                threadId,
                content
            }, message);

            return message;
        } catch (error) {
            throw handleOpenAIError(error);
        }
    }

    /**
     * Runs the assistant on a thread
     * @param {string} threadId - The ID of the thread
     * @param {string} assistantId - The ID of the assistant
     * @param {string} sessionId - The interview session ID for tracking
     * @returns {Promise<Object>} The run result
     */
    async runAssistant(threadId, assistantId, sessionId) {
        try {
            // Start the run
            const run = await openai.beta.threads.runs.create(threadId, {
                assistant_id: assistantId
            });

            // Track API usage
            await this.trackApiCall(sessionId, "threads.runs.create", {
                threadId,
                assistantId
            }, run);

            // Wait for completion
            let runStatus = await this.waitForRunCompletion(threadId, run.id, sessionId);
            return runStatus;
        } catch (error) {
            throw handleOpenAIError(error);
        }
    }

    /**
     * Waits for a run to complete and returns the final status
     * @private
     */
    async waitForRunCompletion(threadId, runId, sessionId, maxAttempts = 50, delayMs = 1000) {
        for (let i = 0; i < maxAttempts; i++) {
            const run = await openai.beta.threads.runs.retrieve(threadId, runId);
            
            if (run.status === 'completed') {
                await this.trackApiCall(sessionId, "threads.runs.retrieve", {
                    threadId,
                    runId
                }, run);
                return run;
            }
            
            if (run.status === 'failed' || run.status === 'cancelled') {
                throw new OpenAIServiceError(`Run ${runId} ${run.status}`, 500, run);
            }

            await new Promise(resolve => setTimeout(resolve, delayMs));
        }
        throw new OpenAIServiceError('Run timed out', 408);
    }

    /**
     * Gets messages from a thread
     * @param {string} threadId - The ID of the thread
     * @param {string} sessionId - The interview session ID for tracking
     * @returns {Promise<Array>} Array of messages
     */
    async getMessages(threadId, sessionId) {
        try {
            const messages = await openai.beta.threads.messages.list(threadId);
            
            // Track API usage
            await this.trackApiCall(sessionId, "threads.messages.list", {
                threadId
            }, messages);

            return messages.data;
        } catch (error) {
            throw handleOpenAIError(error);
        }
    }

    /**
     * Calculates the total cost for token usage
     * @param {number} inputTokens - Number of input tokens
     * @param {number} outputTokens - Number of output tokens
     * @returns {Object} Token usage summary
     */
    calculateTokenUsage(inputTokens, outputTokens) {
        const INPUT_COST_PER_1K = 0.01;  // $0.01 per 1K tokens
        const OUTPUT_COST_PER_1K = 0.03;  // $0.03 per 1K tokens

        const inputCost = (inputTokens / 1000) * INPUT_COST_PER_1K;
        const outputCost = (outputTokens / 1000) * OUTPUT_COST_PER_1K;

        return {
            inputTokens,
            outputTokens,
            totalTokens: inputTokens + outputTokens,
            inputCost,
            outputCost,
            totalCost: inputCost + outputCost
        };
    }

    /**
     * Tracks API calls and token usage
     * @private
     */
    async trackApiCall(sessionId, endpoint, requestPayload, responsePayload) {
        try {
            const startTime = process.hrtime();
            const duration = process.hrtime(startTime)[1] / 1000000; // Convert to milliseconds
            
            return await analyticsService.trackApiCall(
                sessionId,
                endpoint,
                requestPayload,
                responsePayload,
                duration
            );
        } catch (error) {
            console.error('Error tracking API call:', error);
            // Don't throw here as it's not critical to the main operation
        }
    }
}

module.exports = new OpenAIService();
