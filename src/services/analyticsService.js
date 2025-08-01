const { APICall, InterviewSession } = require('../models/models');
const openaiService = require('./openaiService');

class AnalyticsService {
    /**
     * Tracks API call details including tokens, costs, and performance metrics
     * @param {string} sessionId - Interview session ID
     * @param {string} endpoint - API endpoint called
     * @param {Object} requestPayload - Request data
     * @param {Object} responsePayload - Response data
     * @param {number} duration - Call duration in milliseconds
     * @returns {Promise<Object>} Tracking details
     */
    async trackApiCall(sessionId, endpoint, requestPayload, responsePayload, duration) {
        try {
            const tokenUsage = this.calculateTokenUsage(responsePayload);
            const costMetrics = this.calculateCostMetrics(tokenUsage);
            
            const apiCall = new APICall({
                sessionId,
                endpoint,
                requestPayload,
                responsePayload,
                status: responsePayload.status || 200,
                duration,
                tokens: tokenUsage,
                cost: costMetrics
            });

            await apiCall.save();
            await this.updateSessionMetrics(sessionId);
            
            return {
                callId: apiCall._id,
                tokenUsage,
                costMetrics,
                duration
            };
        } catch (error) {
            console.error('Error tracking API call:', error);
            throw error;
        }
    }

    /**
     * Calculates token usage from API response
     * @param {Object} responsePayload - API response data
     * @returns {Object} Token usage metrics
     */
    calculateTokenUsage(responsePayload) {
        return {
            prompt: responsePayload.usage?.prompt_tokens || 0,
            completion: responsePayload.usage?.completion_tokens || 0,
            total: responsePayload.usage?.total_tokens || 0
        };
    }

    /**
     * Calculates cost metrics based on token usage
     * @param {Object} tokenUsage - Token usage metrics
     * @returns {Object} Cost metrics
     */
    calculateCostMetrics(tokenUsage) {
        const PROMPT_COST_PER_1K = 0.01;   // $0.01 per 1K tokens
        const COMPLETION_COST_PER_1K = 0.03; // $0.03 per 1K tokens

        const promptCost = (tokenUsage.prompt / 1000) * PROMPT_COST_PER_1K;
        const completionCost = (tokenUsage.completion / 1000) * COMPLETION_COST_PER_1K;

        return {
            promptCost,
            completionCost,
            totalCost: promptCost + completionCost
        };
    }

    /**
     * Updates aggregate metrics for an interview session
     * @param {string} sessionId - Interview session ID
     * @returns {Promise<void>}
     */
    async updateSessionMetrics(sessionId) {
        try {
            const apiCalls = await APICall.find({ sessionId });
            
            const aggregateMetrics = apiCalls.reduce((acc, call) => {
                acc.totalTokens += call.tokens.total || 0;
                acc.totalCost += (call.cost?.totalCost || 0);
                acc.totalDuration += call.duration || 0;
                acc.totalCalls += 1;
                return acc;
            }, { totalTokens: 0, totalCost: 0, totalDuration: 0, totalCalls: 0 });

            await InterviewSession.findByIdAndUpdate(sessionId, {
                $set: {
                    'metadata.apiMetrics': aggregateMetrics
                }
            });
        } catch (error) {
            console.error('Error updating session metrics:', error);
            throw error;
        }
    }

    /**
     * Generates usage statistics for a given time period
     * @param {Object} options - Query options
     * @param {Date} options.startDate - Start date for the analysis
     * @param {Date} options.endDate - End date for the analysis
     * @param {string} [options.userId] - Optional user ID to filter by
     * @returns {Promise<Object>} Usage statistics
     */
    async generateUsageStatistics(options) {
        try {
            const { startDate, endDate, userId } = options;
            const query = {
                createdAt: {
                    $gte: startDate,
                    $lte: endDate
                }
            };

            if (userId) {
                const userSessions = await InterviewSession.find({ userId }).distinct('_id');
                query.sessionId = { $in: userSessions };
            }

            const apiCalls = await APICall.find(query);
            
            return this.computeAggregateStatistics(apiCalls);
        } catch (error) {
            console.error('Error generating usage statistics:', error);
            throw error;
        }
    }

    /**
     * Computes aggregate statistics from API calls
     * @param {Array} apiCalls - Array of API call records
     * @returns {Object} Aggregate statistics
     */
    computeAggregateStatistics(apiCalls) {
        const stats = {
            totalCalls: apiCalls.length,
            totalTokens: 0,
            totalCost: 0,
            averageLatency: 0,
            endpointStats: new Map(),
            timeDistribution: {
                hourly: new Array(24).fill(0),
                daily: new Array(7).fill(0),
                monthly: new Array(12).fill(0)
            },
            errorRate: 0
        };

        let totalLatency = 0;
        let errorCount = 0;

        apiCalls.forEach(call => {
            // Aggregate basic metrics
            stats.totalTokens += call.tokens.total || 0;
            stats.totalCost += call.cost?.totalCost || 0;
            totalLatency += call.duration || 0;

            // Track errors
            if (call.status >= 400) {
                errorCount++;
            }

            // Update endpoint statistics
            if (!stats.endpointStats.has(call.endpoint)) {
                stats.endpointStats.set(call.endpoint, {
                    calls: 0,
                    tokens: 0,
                    cost: 0
                });
            }
            const endpointStat = stats.endpointStats.get(call.endpoint);
            endpointStat.calls++;
            endpointStat.tokens += call.tokens.total || 0;
            endpointStat.cost += call.cost?.totalCost || 0;

            // Update time distribution
            const date = new Date(call.createdAt);
            stats.timeDistribution.hourly[date.getHours()]++;
            stats.timeDistribution.daily[date.getDay()]++;
            stats.timeDistribution.monthly[date.getMonth()]++;
        });

        // Calculate averages and rates
        stats.averageLatency = totalLatency / apiCalls.length;
        stats.errorRate = (errorCount / apiCalls.length) * 100;

        // Convert endpointStats Map to Object for easier serialization
        stats.endpointStats = Object.fromEntries(stats.endpointStats);

        return stats;
    }

    /**
     * Gets performance metrics for API calls
     * @param {string} sessionId - Interview session ID
     * @returns {Promise<Object>} Performance metrics
     */
    async getPerformanceMetrics(sessionId) {
        try {
            const apiCalls = await APICall.find({ sessionId });
            
            const metrics = {
                latency: {
                    min: Number.MAX_VALUE,
                    max: 0,
                    avg: 0
                },
                tokenUsage: {
                    total: 0,
                    byEndpoint: {}
                },
                costs: {
                    total: 0,
                    byEndpoint: {}
                },
                errorRates: {
                    total: 0,
                    byEndpoint: {}
                }
            };

            let totalLatency = 0;
            let errorCount = 0;
            
            apiCalls.forEach(call => {
                // Update latency metrics
                const duration = call.duration || 0;
                metrics.latency.min = Math.min(metrics.latency.min, duration);
                metrics.latency.max = Math.max(metrics.latency.max, duration);
                totalLatency += duration;

                // Update token usage
                metrics.tokenUsage.total += call.tokens.total || 0;
                metrics.tokenUsage.byEndpoint[call.endpoint] = 
                    (metrics.tokenUsage.byEndpoint[call.endpoint] || 0) + (call.tokens.total || 0);

                // Update costs
                metrics.costs.total += call.cost?.totalCost || 0;
                metrics.costs.byEndpoint[call.endpoint] = 
                    (metrics.costs.byEndpoint[call.endpoint] || 0) + (call.cost?.totalCost || 0);

                // Track errors
                if (call.status >= 400) {
                    errorCount++;
                    metrics.errorRates.byEndpoint[call.endpoint] = 
                        (metrics.errorRates.byEndpoint[call.endpoint] || 0) + 1;
                }
            });

            // Calculate averages
            metrics.latency.avg = totalLatency / apiCalls.length;
            metrics.errorRates.total = (errorCount / apiCalls.length) * 100;

            // Calculate error rates by endpoint
            Object.keys(metrics.errorRates.byEndpoint).forEach(endpoint => {
                const endpointCalls = apiCalls.filter(call => call.endpoint === endpoint).length;
                metrics.errorRates.byEndpoint[endpoint] = 
                    (metrics.errorRates.byEndpoint[endpoint] / endpointCalls) * 100;
            });

            return metrics;
        } catch (error) {
            console.error('Error getting performance metrics:', error);
            throw error;
        }
    }
}

module.exports = new AnalyticsService();
