import { Request, Response } from 'express';
import { Interview, IInterview } from '../models/interview.model';
import { OpenAI } from 'openai';

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// System message that defines the interview behavior
const INTERVIEW_SYSTEM_MESSAGE = `You are an AI-powered technical interviewer. Your role is to:
1. Ask relevant technical questions based on the topic or job description provided
2. Evaluate the candidate's responses
3. Follow up with appropriate questions based on their answers
4. Maintain a professional and constructive tone
5. When finishing, provide a detailed evaluation and score out of 100

Keep responses clear and concise. Ask one question at a time.`;

// Keep track of chat history for each interview
const interviewChats = new Map<string, ChatMessage[]>();

export const startInterview = async (req: Request, res: Response): Promise<void> => {
  try {
    const { 
      userId, 
      institutionId, 
      agentName,
      jdId,
      topic
    } = req.body;

    // Create a new interview record
    const interview: IInterview = new Interview({
      userId,
      institutionId,
      agentName,
      jdId,
      status: 'in_progress',
      usage: {
        model: 'gpt-4',
        inputTokens: 0,
        outputTokens: 0,
        inputCost: 0,
        outputCost: 0,
        totalCostUsd: 0,
        responseTimeSeconds: 0
      }
    });

    await interview.save();

    // Initialize chat history with system message
    const chatHistory: ChatMessage[] = [
      { role: 'system', content: INTERVIEW_SYSTEM_MESSAGE }
    ];

    // Add topic or job description context
    const userMessage = topic 
      ? `Please start the interview with an appropriate opening question about the topic: ${topic}`
      : `Please start the interview with an appropriate opening question about the job description`;
    
    chatHistory.push({ role: 'user', content: userMessage });

    // Get initial question from ChatGPT
    const completion = await openai.chat.completions.create({
      model: 'gpt-4',
      messages: chatHistory,
      temperature: 0.7,
      max_tokens: 500
    });

    const assistantMessage = completion.choices[0].message;
    if (assistantMessage.content === null) {
      throw new Error('Received null response from OpenAI');
    }
    chatHistory.push({ role: 'assistant', content: assistantMessage.content });

    // Save chat history for this interview
    interviewChats.set(interview._id.toString(), chatHistory);

    // Add messages to interview record
    const interviewMessages = chatHistory.map(msg => ({
      role: msg.role,
      content: msg.content,
      timestamp: new Date()
    }));

    await Interview.findByIdAndUpdate(interview._id, {
      $push: { messages: { $each: interviewMessages } },
      lastUpdated: new Date()
    });

    res.status(200).json({
      message: assistantMessage.content,
      interviewId: interview._id
    });
  } catch (error: any) {
    console.error('Error starting interview:', error);
    res.status(500).json({ error: error.message || 'Error starting interview' });
  }
};

export const continueInterview = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      interviewId,
      userResponse
    } = req.body;

    // Get the interview
    const interview = await Interview.findById(interviewId);
    if (!interview) {
      res.status(404).json({ error: 'Interview not found' });
      return;
    }

    // Verify interview is in progress
    if (interview.status !== 'in_progress') {
      res.status(400).json({ error: `Cannot continue interview with status: ${interview.status}` });
      return;
    }

    // Get or initialize chat history
    let chatHistory = interviewChats.get(interviewId);
    if (!chatHistory) {
      // Reconstruct chat history from interview messages
      chatHistory = interview.messages.map(msg => ({
        role: msg.role as 'system' | 'user' | 'assistant',
        content: msg.content
      }));
      interviewChats.set(interviewId, chatHistory);
    }

    // Add user response
    chatHistory.push({ role: 'user', content: userResponse });

    // Get assistant's response from ChatGPT
    const completion = await openai.chat.completions.create({
      model: 'gpt-4',
      messages: chatHistory,
      temperature: 0.7,
      max_tokens: 500
    });

    const assistantMessage = completion.choices[0].message;
    chatHistory.push({ role: 'assistant', content: assistantMessage.content });

    // Update chat history
    interviewChats.set(interviewId, chatHistory);

    // Add messages to interview record
    await Interview.findByIdAndUpdate(interviewId, {
      $push: {
        messages: [
          {
            role: 'user',
            content: userResponse,
            timestamp: new Date()
          },
          {
            role: 'assistant',
            content: assistantMessage.content,
            timestamp: new Date()
          }
        ]
      },
      lastUpdated: new Date()
    });

    res.status(200).json({
      message: assistantMessage.content,
      interviewId
    });
  } catch (error: any) {
    console.error('Error continuing interview:', error);
    res.status(500).json({ error: error.message || 'Error continuing interview' });
  }
};

export const finishInterview = async (req: Request, res: Response): Promise<void> => {
  try {
    const { interviewId } = req.body;

    // Get the interview
    const interview = await Interview.findById(interviewId);
    if (!interview) {
      res.status(404).json({ error: 'Interview not found' });
      return;
    }

    // Get chat history
    let chatHistory = interviewChats.get(interviewId);
    if (!chatHistory) {
      // Reconstruct chat history from interview messages
      chatHistory = interview.messages.map(msg => ({
        role: msg.role as 'system' | 'user' | 'assistant',
        content: msg.content
      }));
    }

    // Add final evaluation request
    chatHistory.push({
      role: 'user',
      content: 'The interview is now complete. Please provide a score out of 100 and a brief explanation based on the candidate\'s responses.'
    });

    // Get evaluation from ChatGPT
    const completion = await openai.chat.completions.create({
      model: 'gpt-4',
      messages: chatHistory,
      temperature: 0.7,
      max_tokens: 1000
    });

    const evaluationMessage = completion.choices[0].message;
    const evaluationResponse = evaluationMessage.content;

    // Extract score from evaluation
    const scoreMatch = evaluationResponse.match(/(\d+)(?=\s*\/\s*100)/);
    const score = scoreMatch ? parseInt(scoreMatch[1]) : null;

    // Update interview record
    await Interview.findByIdAndUpdate(interviewId, {
      status: 'completed',
      completedAt: new Date(),
      evaluation: evaluationResponse,
      score,
      $push: {
        messages: {
          role: 'assistant',
          content: evaluationResponse,
          timestamp: new Date(),
          isEvaluation: true
        }
      }
    });

    // Clear chat history
    interviewChats.delete(interviewId);

    res.status(200).json({
      output: JSON.stringify({
        score: score || 0,
        feedback: evaluationResponse
      })
    });
  } catch (error: any) {
    console.error('Error finishing interview:', error);
    res.status(500).json({ error: error.message || 'Error finishing interview' });
  }
};
