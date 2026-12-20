require('dotenv').config();
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');

const { ensureReady } = require('./backend/config/seed');

const publicRoutes = require('./backend/routes/publicRoutes');
const adminRoutes = require('./backend/routes/adminRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com", "https://cdn.jsdelivr.net"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", "https://www.google.com"]
    }
  }
}));

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Block direct HTTP access to sensitive backend/database/config files
app.use((req, res, next) => {
  const blocked = ['/backend', '/database', '/.env', '/package.json', '/package-lock.json', '/server.js'];
  if (blocked.some(prefix => req.path.toLowerCase().startsWith(prefix))) {
    return res.status(403).send('Forbidden');
  }
  next();
});

// Ensure DB schema & initial data are ready before handling API requests
app.use('/api', async (req, res, next) => {
  try {
    await ensureReady();
    next();
  } catch (err) {
    next(err);
  }
});

// API Routes
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);

// Static assets & HTML pages
app.use('/assets', express.static(path.join(__dirname, 'assets')));
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use(express.static(__dirname, {
  extensions: ['html'],
  index: 'index.html'
}));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'حدث خطأ غير متوقع في الخادم.'
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`KIKATI | كيكتي server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
