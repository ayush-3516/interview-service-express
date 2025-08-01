const express = require('express');
const interviewController = require('../controllers/interviewController');

const router = express.Router();

// Interview endpoints
router.post('/start', interviewController.startInterview);
router.post('/continue', interviewController.continueInterview);
router.post('/finish', interviewController.finishInterview);

// Voice interview endpoints
router.post('/start-voice-interview', interviewController.startVoiceInterview);
router.post('/continue-voice-interview', interviewController.continueVoiceInterview);

module.exports = router;
