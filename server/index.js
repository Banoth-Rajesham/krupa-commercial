const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));

if (!MONGODB_URI) {
  console.error('❌ MongoDB Connection Error: MONGODB_URI is not configured.');
} else {
  mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
    .then(() => console.log('✅ MongoDB Connected Successfully'))
    .catch(err => console.error('❌ MongoDB Connection Error:', err.message));
}

// --- Schemas & Models ---
const historySchema = new mongoose.Schema({
  date: String,
  id: String,
  type: String,
  amount: Number,
  customerName: String,
  createdAt: { type: Date, default: Date.now }
});

const caBillSchema = new mongoose.Schema({
  id: String,
  type: String, // 'Sales' | 'Purchase'
  month: String,
  gstin: String,
  name: String,
  invoiceNo: String,
  date: String,
  hsn: String,
  rate: Number,
  taxableValue: Number,
  cgst: Number,
  sgst: Number,
  igst: Number,
  totalValue: Number,
  platform: String,
  buyerInvoiceId: String,
  orderId: String,
  beneficiaryName: String,
  state: String,
  usualPrice: Number,
  createdAt: { type: Date, default: Date.now }
});

const ecomBillSchema = new mongoose.Schema({
  id: { type: String, required: true },
  platform: { type: String, required: true },
  beneficiaryName: String,
  monthOfSupply: String,
  buyerInvoiceId: String,
  orderId: String,
  hsnCode: String,
  quantity: Number,
  usualPrice: Number,
  rate: Number,
  cgst: Number,
  sgst: Number,
  igst: Number,
  total: Number,
  state: String,
  createdAt: { type: Date, default: Date.now }
});

const draftSchema = new mongoose.Schema({
  key: { type: String, unique: true },
  data: mongoose.Schema.Types.Mixed
});

const History = mongoose.model('History', historySchema);
const CaBill = mongoose.model('CaBill', caBillSchema);
const EcomBill = mongoose.model('EcomBill', ecomBillSchema);
const Draft = mongoose.model('Draft', draftSchema);

// --- Routes ---
app.get('/', (req, res) => {
  res.send('GST Invoice API is running...');
});

app.get('/api/health', (req, res) => {
  const connected = mongoose.connection.readyState === 1;
  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'unavailable',
    database: connected ? 'connected' : 'disconnected',
    ...(!connected && { error: 'Database is unavailable. Check the MongoDB connection.' })
  });
});

app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({ error: 'Database is unavailable. Check the MongoDB connection.' });
  }
  next();
});

// History API
app.get('/api/history', async (req, res) => {
  try {
    const history = await History.find().sort({ createdAt: -1 });
    res.json(history);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/history', async (req, res) => {
  try {
    const exists = await History.findOne({ id: req.body.id });
    if (!exists) {
      const newHistory = new History(req.body);
      await newHistory.save();
      res.json(newHistory);
    } else {
      res.json(exists);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CA Bills API
app.get('/api/cabills', async (req, res) => {
  try {
    const bills = await CaBill.find().sort({ createdAt: 1 });
    res.json(bills);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/cabills', async (req, res) => {
  try {
    const exists = await CaBill.findOne({ id: req.body.id });
    if (!exists) {
      const newBill = new CaBill(req.body);
      await newBill.save();
      res.json(newBill);
    } else {
      res.json(exists);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/cabills/:id', async (req, res) => {
  try {
    await CaBill.findOneAndDelete({ id: req.params.id });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// E-commerce Bills API
app.get('/api/ecombills', async (req, res) => {
  try {
    const bills = await EcomBill.find().sort({ createdAt: 1 });
    res.json(bills);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ecombills', async (req, res) => {
  try {
    const exists = await EcomBill.findOne({ id: req.body.id });
    if (!exists) {
      const newBill = new EcomBill(req.body);
      await newBill.save();
      res.json(newBill);
    } else {
      res.json(exists);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/ecombills/:id', async (req, res) => {
  try {
    await EcomBill.findOneAndDelete({ id: req.params.id });
    res.json({ message: 'Deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Draft State API
app.get('/api/draft', async (req, res) => {
  try {
    const draft = await Draft.findOne({ key: 'invoice_draft' });
    res.json(draft ? draft.data : null);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/draft', async (req, res) => {
  try {
    await Draft.findOneAndUpdate(
      { key: 'invoice_draft' }, 
      { data: req.body }, 
      { upsert: true, new: true }
    );
    res.json({ message: 'Draft saved' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
});
