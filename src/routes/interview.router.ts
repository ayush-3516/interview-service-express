import { Router } from 'express';
import { startInterview, continueInterview, finishInterview } from '../controllers/interview.controller';

const router = Router();

// Start a new interview
router.post('/start', startInterview);

// Continue an interview
router.post('/continue', continueInterview);

// Finish an interview
router.post('/finish', finishInterview);

export default router;
