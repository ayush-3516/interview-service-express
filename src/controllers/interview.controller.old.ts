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
      threadId,
      assistantId,
      jdId,
      topic
    } = req.body;

    // Create a new interview record
    const interview = new Interview({
      userId,
      institutionId,
      threadId,
      assistantId,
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

    // Prepare chat message for starting interview
    const userMessage = topic 
      ? `Please start the interview with an appropriate opening question about the topic: ${topic}`
      : `Please start the interview with an appropriate opening question about the job description`;

    // Get initial question from ChatGPT
    const completion = await openai.chat.completions.create({
      model: 'gpt-4',
      messages: [
        { role: 'system', content: INTERVIEW_SYSTEM_MESSAGE },
        { role: 'user', content: userMessage }
      ],
      temperature: 0.7,
      max_tokens: 500
    });

    const assistantMessage = completion.choices[0].message;

    if (!assistantMessage) {
      throw new Error('No assistant response found');
    }

    // Add messages to interview record
    const interviewMessages = [
      {
        role: 'system',
        content: systemMessage,
        timestamp: new Date()
      },
      {
        role: 'assistant',
        content: assistantMessage.content[0].text.value,
        timestamp: new Date()
      }
    ];

    await Interview.findByIdAndUpdate(interview._id, {
      $push: { messages: { $each: interviewMessages } },
      lastUpdated: new Date()
    });

    res.status(200).json({
      message: assistantMessage.content[0].text.value,
      threadId,
      interviewId: interview._id,
      assistantId
    });
  } catch (error: any) {
    console.error('Error starting interview:', error);
    res.status(500).json({ error: error.message || 'Error starting interview' });
  }
};

export const continueInterview = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      threadId,
      interviewId,
      userResponse,
      userId,
      institutionId,
      agentName,
      assistantId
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

    // Add user response to interview record
    const userMessage = {
      role: 'user' as const,
      content: userResponse,
      timestamp: new Date()
    };

    await Interview.findByIdAndUpdate(interviewId, {
      $push: { messages: userMessage },
      lastUpdated: new Date()
    });

    // Send user response to OpenAI
    await openai.beta.threads.messages.create(
      threadId,
      {
        role: 'user',
        content: userResponse
      }
    );

    // Create run
    const run = await openai.beta.threads.runs.create(
      threadId,
      {
        assistant_id: assistantId
      }
    );

    // Wait for run to complete
    while (true) {
      const updatedRun = await openai.beta.threads.runs.retrieve(
        threadId,
        run.id
      );
      if (updatedRun.status === 'completed') {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Get assistant's response
    const messages = await openai.beta.threads.messages.list(threadId);
    const assistantMessage = messages.data.find(msg => msg.role === 'assistant');

    if (!assistantMessage) {
      throw new Error('No assistant response found');
    }

    // Add assistant message to interview record
    const assistantReply = {
      role: 'assistant' as const,
      content: assistantMessage.content[0].text.value,
      timestamp: new Date()
    };

    await Interview.findByIdAndUpdate(interviewId, {
      $push: { messages: assistantReply },
      lastUpdated: new Date()
    });

    res.status(200).json({
      message: assistantMessage.content[0].text.value,
      threadId,
      interviewId,
      assistantId
    });
  } catch (error: any) {
    console.error('Error continuing interview:', error);
    res.status(500).json({ error: error.message || 'Error continuing interview' });
  }
};

export const finishInterview = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      threadId,
      interviewId,
      userId,
      institutionId,
      agentName,
      assistantId
    } = req.body;

    // Get the interview
    const interview = await Interview.findById(interviewId);
    if (!interview) {
      res.status(404).json({ error: 'Interview not found' });
      return;
    }

    // Send final prompt to get evaluation
    await openai.beta.threads.messages.create(
      threadId,
      {
        role: 'user',
        content: 'The interview is now complete. Please provide a score out of 100 and a brief explanation based on the candidate\'s responses.'
      }
    );

    // Create run
    const run = await openai.beta.threads.runs.create(
      threadId,
      {
        assistant_id: assistantId
      }
    );

    // Wait for run to complete
    while (true) {
      const updatedRun = await openai.beta.threads.runs.retrieve(
        threadId,
        run.id
      );
      if (updatedRun.status === 'completed') {
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    }

    // Get evaluation
    const messages = await openai.beta.threads.messages.list(threadId);
    const evaluationMessage = messages.data.find(msg => msg.role === 'assistant');

    if (!evaluationMessage) {
      throw new Error('No evaluation response found');
    }

    const evaluationResponse = evaluationMessage.content[0].text.value;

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
