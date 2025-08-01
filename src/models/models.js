const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const interviewSessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  startTime: { type: Date, default: Date.now, index: true },
  endTime: { type: Date, index: true },
  status: { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active', index: true },
  score: { type: Number, min: 0, max: 100, index: true },
  feedback: { type: String },
  messages: [{ type: Schema.Types.ObjectId, ref: 'Message' }],
  apiCalls: [{ type: Schema.Types.ObjectId, ref: 'APICall' }],
  metadata: {
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'] },
    topics: [String],
    duration: Number,
    apiMetrics: {
      totalTokens: { type: Number, default: 0 },
      totalCost: { type: Number, default: 0 },
      totalDuration: { type: Number, default: 0 },
      totalCalls: { type: Number, default: 0 }
    }
  },
  evaluation: {
    technicalScore: { type: Number, min: 0, max: 100 },
    communicationScore: { type: Number, min: 0, max: 100 },
    problemSolvingScore: { type: Number, min: 0, max: 100 },
    overallFeedback: String
  }
}, { 
  timestamps: true,
  // Compound indexes for common query patterns
  indexes: [
    { userId: 1, status: 1 },
    { userId: 1, startTime: -1 },
    { metadata: 'text' } // Text index for searching topics and metadata
  ]
});

const messageSchema = new Schema({
  sessionId: { type: Schema.Types.ObjectId, ref: 'InterviewSession', required: true, index: true },
  role: { type: String, enum: ['system', 'user', 'assistant'], required: true, index: true },
  content: { type: String, required: true },
  timestamp: { type: Date, default: Date.now, index: true }
}, { 
  timestamps: true,
  indexes: [
    { sessionId: 1, timestamp: -1 }
  ]
});

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
  sessions: [{ type: Schema.Types.ObjectId, ref: 'InterviewSession' }],
  usage: {
    totalSessions: { type: Number, default: 0 },
    totalApiCalls: { type: Number, default: 0 },
    lastActive: { type: Date, index: true },
    subscriptionStatus: { type: String, enum: ['free', 'premium'], default: 'free', index: true }
  },
  preferences: {
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], default: 'medium' },
    topics: [String],
    notifications: { type: Boolean, default: true }
  }
}, { timestamps: true });

const apiCallSchema = new Schema({
  sessionId: { type: Schema.Types.ObjectId, ref: 'InterviewSession', required: true, index: true },
  endpoint: { type: String, required: true, index: true },
  requestPayload: Object,
  responsePayload: Object,
  status: { type: Number, index: true },
  duration: { type: Number },
  timestamp: { type: Date, default: Date.now, index: true },
  tokens: {
    prompt: { type: Number, default: 0 },
    completion: { type: Number, default: 0 },
    total: { type: Number, default: 0 }
  },
  cost: {
    promptCost: { type: Number, default: 0 },
    completionCost: { type: Number, default: 0 },
    totalCost: { type: Number, default: 0 }
  }
}, { 
  timestamps: true,
  indexes: [
    { sessionId: 1, timestamp: -1 },
    { endpoint: 1, status: 1 }
  ]
});

const InterviewSession = mongoose.model('InterviewSession', interviewSessionSchema);
const Message = mongoose.model('Message', messageSchema);
const User = mongoose.model('User', userSchema);
const APICall = mongoose.model('APICall', apiCallSchema);

module.exports = {
  InterviewSession,
  Message,
  User,
  APICall
};