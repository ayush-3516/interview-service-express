const express = require('express');
const historyController = require('../controllers/historyController');

const router = express.Router();

// Interview history endpoints
router.get('/user/:userId', historyController.getInterviewsByUserId);
router.get('/transcript/:sessionId', historyController.getInterviewTranscript);
router.get('/analytics/:userId', historyController.getPerformanceAnalytics);
router.put('/feedback/:sessionId', historyController.updateInterviewFeedback);
router.post('/migrate/:userId', historyController.migrateInterviewData);

module.exports = router;
