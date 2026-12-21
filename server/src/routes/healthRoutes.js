const express = require('express');
const { getDBHealth } = require('../config/db');
const { env } = require('../config/env');

const router = express.Router();

router.get('/', (_req, res) => {
  const db = getDBHealth();
  const statusCode = db.connected ? 200 : 503;

  res.status(statusCode).json({
    success: db.connected,
    data: {
      service: 'studioflow-api',
      environment: env.NODE_ENV,
      timezone: env.TIMEZONE,
      timestamp: new Date().toISOString(),
      database: {
        connected: db.connected,
        state: db.state,
        name: db.name,
      },
    },
  });
});

module.exports = router;
