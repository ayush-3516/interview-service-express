import { Schema, model, Document } from 'mongoose';

export interface IInterviewMessage {
  role: 'system' | 'assistant' | 'user';
  content: string;
  timestamp: Date;
  isEvaluation?: boolean;
}

export interface IUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  inputCost: number;
  outputCost: number;
  totalCostUsd: number;
  responseTimeSeconds: number;
}

export interface IInterview extends Document {
  userId: string;
  institutionId: string;
  threadId: string;
  assistantId: string;
  agentName: string;
  jdId?: string;
  status: 'in_progress' | 'completed';
  startTime: Date;
  messages: IInterviewMessage[];
  usage: IUsage;
  lastUpdated: Date;
  completedAt?: Date;
  evaluation?: string;
  score?: number;
}

const interviewSchema = new Schema<IInterview>({
  userId: { type: String, required: true },
  institutionId: { type: String, required: true },
  threadId: { type: String, required: true },
  assistantId: { type: String, required: true },
  agentName: { type: String, required: true },
  jdId: { type: String },
  status: { 
    type: String, 
    required: true,
    enum: ['in_progress', 'completed'],
    default: 'in_progress'
  },
  startTime: { type: Date, default: Date.now },
  messages: [{
    role: {
      type: String,
      required: true,
      enum: ['system', 'assistant', 'user']
    },
    content: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    isEvaluation: { type: Boolean }
  }],
  usage: {
    model: String,
    inputTokens: Number,
    outputTokens: Number,
    inputCost: Number,
    outputCost: Number,
    totalCostUsd: Number,
    responseTimeSeconds: Number
  },
  lastUpdated: { type: Date, default: Date.now },
  completedAt: Date,
  evaluation: String,
  score: Number
}, {
  timestamps: true
});

// Create indexes
interviewSchema.index({ userId: 1 });
interviewSchema.index({ threadId: 1 });
interviewSchema.index({ jdId: 1 });
interviewSchema.index({ status: 1 });

export const Interview = model<IInterview>('Interview', interviewSchema);
