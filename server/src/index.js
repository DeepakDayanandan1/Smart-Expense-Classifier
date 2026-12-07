const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

dotenv.config();

const receiptsRouter = require('./routes/receipts');
const { getDbType } = require('./db/pool');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded images and samples statically
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.use('/samples', express.static(path.join(__dirname, '../samples')));

// API Routes
app.use('/api/receipts', receiptsRouter);

// System Health & Info
app.get('/api/health', (req, res) => {
  const hasGroq = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.startsWith('gsk_'));
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'YOUR_GEMINI_API_KEY');
  
  res.json({
    status: 'ok',
    service: 'Smart Expense Classifier API',
    database: getDbType(),
    hasGroqKey: hasGroq,
    hasGeminiKey: hasGemini,
    primaryEngine: hasGroq ? 'Groq LPU (GPT-OSS 120B)' : hasGemini ? 'Gemini 3.5 Flash' : 'Smart Heuristic Engine',
    timestamp: new Date().toISOString()
  });
});

// Serve production frontend if built
const clientDistPath = path.resolve(__dirname, '../../client/dist');
console.log(`📦 Serving static client build from: ${clientDistPath} (exists: ${fs.existsSync(clientDistPath)})`);
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/samples')) {
      return next();
    }
    res.sendFile(path.resolve(clientDistPath, 'index.html'));
  });
}

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error'
  });
});

app.listen(PORT, '0.0.0.0', () => {
  const hasGroq = Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.startsWith('gsk_'));
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'YOUR_GEMINI_API_KEY');
  console.log(`=======================================================`);
  console.log(`🚀 Smart Expense Classifier Backend running on http://localhost:${PORT}`);
  console.log(`📊 Database Active: ${getDbType().toUpperCase()}`);
  console.log(`⚡ Primary Engine: ${hasGroq ? 'Groq LPU (GPT-OSS 120B)' : hasGemini ? 'Gemini 3.5 Flash' : 'Local Heuristic'}`);
  console.log(`🤖 Backup Engine: ${hasGemini ? 'Gemini Flash Configured' : 'Local Heuristic'}`);
  console.log(`=======================================================`);
});

