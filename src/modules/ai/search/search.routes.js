const express = require('express');
const router = express.Router();
const searchController = require('./search.controller');
const { apiLimiter } = require('../../../middleware/rateLimiter');

router.get('/search', apiLimiter, searchController.search);

module.exports = router;
