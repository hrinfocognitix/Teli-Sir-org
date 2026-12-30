// server/server.js
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const crypto = require('crypto');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;
let databaseConnected = false;
const normalizeOrigin = value => String(value || '').trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '');
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:5174')
  .split(',')
  .map(normalizeOrigin)
  .filter(Boolean);

function isOriginAllowed(origin) {
  const normalized = normalizeOrigin(origin);
  return allowedOrigins.some(allowed => {
    if (allowed === '*') return true;
    if (allowed.includes('*')) {
      const pattern = new RegExp(`^${allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
      return pattern.test(normalized);
    }
    return allowed === normalized;
  });
}

// Middleware
app.use(cors({
  origin(origin, callback) {
    // Allow non-browser clients and only the configured browser origins.
    if (!origin || isOriginAllowed(origin)) return callback(null, true);
    console.warn(`[CORS] Blocked origin: ${origin}. Allowed: ${allowedOrigins.join(', ')}`);
    return callback(null, false);
  }
}));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.status(databaseConnected ? 200 : 503).json({ success: databaseConnected, status: databaseConnected ? 'ok' : 'database-unavailable' });
});

// Keep authentication available when Atlas is temporarily unreachable; all data routes
// return an explicit service status instead of causing the frontend proxy to fail.
app.use('/api', (req, res, next) => {
  if (req.path === '/login' || req.path === '/health' || databaseConnected) return next();
  return res.status(503).json({ success: false, message: 'Database unavailable. The server is retrying its MongoDB connection.' });
});

const schemaOptions = { versionKey: false };
const PAYMENT_MODES = ['GPay', 'PhonePe', 'Bank Transfer', 'Cash'];
const PAYMENT_STATUSES = ['Paid', 'Pending', 'Overdue'];
const paymentHistoryEntrySchema = new mongoose.Schema({
  entryId: { type: String, required: true },
  feesRs: { type: Number, required: true, min: 0 },
  paymentMode: { type: String, enum: PAYMENT_MODES, required: true },
  paymentStatus: { type: String, enum: PAYMENT_STATUSES, required: true },
  paymentDate: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
}, { _id: false, versionKey: false });

function paymentValidationError(source, { requireFees = false } = {}) {
  if (!source) return requireFees ? 'Fees (Rs.) is required.' : null;
  const rawFees = source.feesRs ?? source.amount;
  const hasFees = rawFees !== undefined && rawFees !== null && String(rawFees).trim() !== '';
  if (requireFees && !hasFees) return 'Fees (Rs.) is required.';
  if (hasFees) {
    const parsedFees = Number(rawFees);
    if (!Number.isFinite(parsedFees) || parsedFees < 0) {
      return 'Fees (Rs.) must be a non-negative number.';
    }
  }
  if (source.paymentMode && !PAYMENT_MODES.includes(source.paymentMode)) {
    return `Payment Mode must be one of: ${PAYMENT_MODES.join(', ')}.`;
  }
  if (source.paymentStatus && !PAYMENT_STATUSES.includes(source.paymentStatus)) {
    return `Payment Status must be one of: ${PAYMENT_STATUSES.join(', ')}.`;
  }
  if (source.paymentDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(String(source.paymentDate).trim())) {
    return 'Payment Date must use DD/MM/YYYY format.';
  }
  return null;
}

function normalizePaymentUpdate(source) {
  const result = {};
  if (source.feesRs !== undefined && source.feesRs !== null && String(source.feesRs).trim() !== '') {
    result.feesRs = Number(source.feesRs);
  }
  if (source.paymentMode !== undefined) result.paymentMode = source.paymentMode;
  if (source.paymentStatus !== undefined) result.paymentStatus = source.paymentStatus;
  if (source.paymentDate !== undefined) result.paymentDate = String(source.paymentDate || '').trim();
  return result;
}

const clientSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  name: String, phone: String, email: String, panGst: String, pangst: String,
  applicantName: String, firmName: String, address: String, mobileNo: String,
  emailId: String, aadharNo: String, panNo: String, gstNo: String,
  fssaiUserId: String, fssaiPassword: String, issueDate: String, validUptoDate: String, renewalDate: String, udyamNo: String,
  mpcbUserId: String, mpcbPassword: String, mpcbType: String, mpcbCategory: String,
  bankGuaranteeNo: String, bgAmount: String, bgExpiryDate: String, maitriId: String, maitriPassword: String, psiEcNumber: String,
  gstIpsClaim: String, interestClaim: String, powerTariffClaim: String, pmfmeId: String, pmfmePassword: String, cmegpPmegpId: String, cmegpPmegpPassword: String, status: String,
  serviceType: String, service: String,
  dueDate: String, amount: { type: Number, default: 0 },
  feesRs: { type: Number, default: 0, min: 0 },
  paymentMode: { type: String, default: '' },
  paymentStatus: { type: String, default: 'Pending' },
  paymentDate: { type: String, default: '' },
  paymentHistory: { type: [paymentHistoryEntrySchema], default: [] },
  notes: String, sentLogs: { type: [mongoose.Schema.Types.Mixed], default: [] },
  isDeleted: { type: Boolean, default: false, index: true },
  deletedAt: { type: Date, default: null }
}, schemaOptions);
const fssaiSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  firmName: String, applicantName: String, address: String, activity: String,
  emailId: String, emailPassword: String,
  oldFssaiUserId: String, licenseNoUserId: String, userId: String, password: String, mobNo: String,
  issueDate: String, validDate: String, validUpto: String, renewalDate: String,
  registrationType: String, village: String, taluka: String, district: String, addedDate: String,
  feesRs: { type: Number, default: 0, min: 0 },
  paymentMode: { type: String, default: '' },
  paymentStatus: { type: String, default: 'Pending' },
  paymentDate: { type: String, default: '' },
  paymentHistory: { type: [paymentHistoryEntrySchema], default: [] },
  notes: { type: String, default: '' },
  isDeleted: { type: Boolean, default: false, index: true },
  deletedAt: { type: Date, default: null }
}, schemaOptions);
const whatsappLogSchema = new mongoose.Schema({
  id: { type: Number, required: true, unique: true, index: true },
  clientId: Number, clientName: String, phone: String, serviceType: String,
  stageLabel: String, timestamp: String
}, schemaOptions);

const Client = mongoose.model('Client', clientSchema);
const FssaiRecord = mongoose.model('FssaiRecord', fssaiSchema);
const WhatsappLog = mongoose.model('WhatsappLog', whatsappLogSchema);

// Dynamic licence register.  The module list is data, not a collection of routes/pages.
const MODULE_SEED = [
  ['A','FSSAI CERTIFICATES','FIRM NAME|APPLICANT NAME|ADDRESS|ACTIVITY|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|ISSUE DATE|VALID DATE|REGISTRATION TYPE'],
  ['A','POLLUTION','FIRM NAME|APPLICANT NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|DATE|TYPE|CATEGORY'],
  ['A','UDYAM','FIRM NAME|APPLICANT NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|UDYAM NO.|USER ID|PASSWORD|DATE|REGISTRATION TYPE'],
  ['A','BANK GUARANTEE','FIRM NAME|APPLICANT NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|BG NO.|BG AMOUNT|ISSUE DATE|VALID DATE'],
  ['A','SHOP ACT','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|VALIDITY'],
  ['A','FACTORY LICENSE LIST','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|VALIDITY'],
  ['A','GST LIST','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|GST NUMBER|USER ID|PASSWORD'],
  ['A','MAITRI OLD','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD'],
  ['A','MAITRI NEW','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|MOBILE NO.|USER ID|PASSWORD'],
  ['B','PSI-2019 FINAL','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|YEAR|TYPE'],
  ['B','PSI EC LIST','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|EC NO./DATE|YEAR'],
  ['B','GST, IT, PT CLAIM','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|EC NO./DATE|YEAR|CLAIM TYPE|AMOUNT|SANCTION DATE'],
  ['B','MIDC LIST','APPLICANT NAME|FIRM NAME|ACTIVITY|EMAIL ID|MOBILE NO.|COMMUNICATION ADDRESS|BUSINESS ADDRESS|DATE OF APPLICATION'],
  ['B','CMEGP','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|BANK NAME|CURRENT STATUS'],
  ['B','PMEGP','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|BANK NAME|CURRENT STATUS'],
  ['B','PMFME','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|BANK NAME|CURRENT STATUS'],
  ['B','AIF','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD'],
  ['B','CM FOOD','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|BANK NAME|CURRENT STATUS'],
  ['B','ANNSAHEB PATIL MAHAMANDAL','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|CURRENT STATUS'],
  ['B','OBC MAHAMANDAL','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|CURRENT STATUS'],
  ['B','VJNT MAHAMANDAL','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|PASSWORD|YEAR|CURRENT STATUS'],
  ['B','NLM','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|CURRENT STATUS'],
  ['B','AHIDF','APPLICANT NAME|FIRM NAME|ACTIVITY|ADDRESS|EMAIL ID|MOBILE NO.|USER ID|CURRENT STATUS'],
  ['C','PENDING WORK','APPLICANT NAME|FIRM NAME|ACTIVITY|WORK TYPE|ADDRESS|EMAIL ID|MOBILE NO.|STATUS']
];
const keyFor = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const isSensitive = column => /USER ID|PASSWORD/i.test(column);
const fieldType = column => /OTHER|NOTES|REMARKS/i.test(column) ? 'textarea' : /DATE|VALIDITY/i.test(column) ? 'date' : /EMAIL/i.test(column) ? 'email' : /MOBILE|PHONE/i.test(column) ? 'phone' : /AMOUNT/i.test(column) ? 'number' : isSensitive(column) ? 'password' : 'text';
const moduleSchema = new mongoose.Schema({ key: { type: String, unique: true }, name: String, group: String, description: String, icon: String, isSystemProtected: { type: Boolean, default: true }, isArchived: { type: Boolean, default: false } }, schemaOptions);
const fieldSchema = new mongoose.Schema({ moduleId: mongoose.Schema.Types.ObjectId, fieldKey: String, excelColumnName: String, label: String, type: String, placeholder: String, required: Boolean, options: [String], order: Number, enabled: { type: Boolean, default: true }, isSensitive: Boolean }, schemaOptions);
const recordSchema = new mongoose.Schema({ recordId: { type: String, unique: true, index: true }, clientId: Number, moduleId: mongoose.Schema.Types.ObjectId, values: mongoose.Schema.Types.Mixed, rawExcelData: mongoose.Schema.Types.Mixed, credentialsEncrypted: mongoose.Schema.Types.Mixed, computedStatus: String, archived: { type: Boolean, default: false }, isDeleted: { type: Boolean, default: false, index: true }, deletedAt: { type: Date, default: null }, feesRs: { type: Number, default: 0, min: 0 }, paymentMode: { type: String, default: '' }, paymentStatus: { type: String, default: 'Pending' }, paymentDate: { type: String, default: '' }, paymentHistory: { type: [paymentHistoryEntrySchema], default: [] }, auditMeta: mongoose.Schema.Types.Mixed }, { ...schemaOptions, timestamps: true });
const notDeletedFilter = { isDeleted: { $ne: true } };
const renewalSchema = new mongoose.Schema({ recordId: String, previousValidDate: String, renewalDate: String, notes: String }, { ...schemaOptions, timestamps: true });
const notificationSchema = new mongoose.Schema({ recordId: String, threshold: String, channel: String, status: String, message: String }, { ...schemaOptions, timestamps: true });
const activitySchema = new mongoose.Schema({ action: String, entity: String, entityId: String, actor: String, meta: mongoose.Schema.Types.Mixed }, { ...schemaOptions, timestamps: true });
const LicenceModule = mongoose.model('LicenceModule', moduleSchema);
const CustomFieldDefinition = mongoose.model('CustomFieldDefinition', fieldSchema);
const LicenceRecord = mongoose.model('LicenceRecord', recordSchema);
const RenewalHistory = mongoose.model('RenewalHistory', renewalSchema);
const Notification = mongoose.model('Notification', notificationSchema);
const ActivityLog = mongoose.model('ActivityLog', activitySchema);
const User = mongoose.model('User', new mongoose.Schema({ username: { type: String, unique: true }, name: String, role: String, passwordHash: String, isActive: { type: Boolean, default: true } }, { ...schemaOptions, timestamps: true }));
const Attachment = mongoose.model('Attachment', new mongoose.Schema({ recordId: String, clientId: Number, fileName: String, mimeType: String, storageKey: String, uploadedBy: String }, { ...schemaOptions, timestamps: true }));
const encryptionKey = () => crypto.createHash('sha256').update(process.env.CREDENTIAL_ENCRYPTION_KEY || process.env.MONGODB_URI || 'change-me').digest();
function encrypt(value) { const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv); const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]); return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), value: encrypted.toString('base64') }; }
function decrypt(payload) { const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(payload.iv, 'base64')); decipher.setAuthTag(Buffer.from(payload.tag, 'base64')); return Buffer.concat([decipher.update(Buffer.from(payload.value, 'base64')), decipher.final()]).toString('utf8'); }
function parseDateValue(value) { if (!value) return null; if (value instanceof Date) return value; const text = String(value).trim(); const match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return match ? new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1])) : new Date(text); }
function statusFor(values) { const date = Object.entries(values).find(([k]) => /VALID DATE|VALIDITY/i.test(k))?.[1]; if (!date) return 'ACTIVE'; const parsed = parseDateValue(date); const diff = Math.ceil((parsed.setHours(0,0,0,0) - new Date().setHours(0,0,0,0)) / 86400000); return Number.isNaN(diff) ? 'ACTIVE' : diff < 0 ? 'EXPIRED' : diff <= 30 ? 'EXPIRING' : 'ACTIVE'; }
function publicRecord(record, fields) { const values = { ...(record.values || {}) }; fields.filter(f => f.isSensitive).forEach(f => { if (record.credentialsEncrypted?.[f.fieldKey]) values[f.excelColumnName] = '••••••••'; }); return { ...record.toObject(), values, rawExcelData: values, credentialsEncrypted: undefined }; }
async function audit(action, entity, entityId, meta = {}) { await ActivityLog.create({ action, entity, entityId: String(entityId), actor: 'authenticated-user', meta }); }
function mobileValidationError(fields, values) { const mobile = fields.find(field => field.type === 'phone' || /MOBILE|PHONE/i.test(field.excelColumnName)); if (!mobile || !values[mobile.excelColumnName]) return null; return /^\d{10}$/.test(String(values[mobile.excelColumnName]).replace(/\s|-/g, '')) ? null : `${mobile.label} must be exactly 10 digits.`; }
function dateValidationError(fields, values) { const date = fields.find(field => field.type === 'date' && values[field.excelColumnName] && !/^\d{2}\/\d{2}\/\d{4}$/.test(String(values[field.excelColumnName]).trim())); return date ? `${date.label} must use DD/MM/YYYY format.` : null; }
const fieldOverrides = {
  fssai: { 'REGISTRATION TYPE': { type: 'dropdown', options: ['Registration', 'State', 'Central'] } },
  udyam: { 'REGISTRATION TYPE': { type: 'dropdown', options: ['Registration', 'State', 'Central'] } },
  pollution: { TYPE: { type: 'dropdown', options: ['Establish', 'Operate', 'Renewal'] }, CATEGORY: { type: 'dropdown', options: ['Red', 'Orange', 'Green', 'White'] } },
  psi_2019_final: { TYPE: { type: 'dropdown', options: ['New', 'Expansion'] } },
  gst_it_pt: { 'CLAIM TYPE': { type: 'dropdown', options: ['GST', 'IT', 'PT'] } }
};
const moduleKeyAliases = { fssai_certificates: 'fssai', factory_license_list: 'factory_list', gst_list: 'gst', gst_it_pt_claim: 'gst_it_pt', midc_list: 'midc', annsaheb_patil_mahamandal: 'annasaheb_patil', obc_mahamandal: 'obc', vjnt_mahamandal: 'vjnt' };
async function queueExpiryNotifications(record, values) { const date = Object.entries(values).find(([key]) => /VALID DATE|VALIDITY/i.test(key))?.[1]; if (!date) return; const parsed = parseDateValue(date); if (!parsed || Number.isNaN(parsed.getTime())) return; const days = Math.ceil((parsed.setHours(0,0,0,0) - new Date().setHours(0,0,0,0)) / 86400000); const threshold = days < 0 ? 'expired' : String(days); if (!['30', '15', '7', '1', 'expired'].includes(threshold)) return; for (const channel of ['email', 'whatsapp']) await Notification.updateOne({ recordId: record.recordId, threshold, channel }, { $setOnInsert: { recordId: record.recordId, threshold, channel, status: 'pending', message: `${record.computedStatus} licence alert` } }, { upsert: true }); }
async function seedModules() { for (const [group, name, source] of MODULE_SEED) { const key = moduleKeyAliases[keyFor(name)] || keyFor(name); const module = await LicenceModule.findOneAndUpdate({ key }, { $set: { name, group, description: `${name} register`, isArchived: false }, $setOnInsert: { key, icon: 'FileSpreadsheet', isSystemProtected: true } }, { upsert: true, returnDocument: 'after' }); const baseColumns = source.split('|'); const columns = baseColumns.some(col => /OTHER|NOTES/i.test(col)) ? baseColumns : [...baseColumns, 'OTHER / NOTES']; for (const [order, excelColumnName] of columns.entries()) { const override = fieldOverrides[key]?.[excelColumnName] || {}; await CustomFieldDefinition.findOneAndUpdate({ moduleId: module._id, excelColumnName }, { $set: { moduleId: module._id, fieldKey: keyFor(excelColumnName), excelColumnName, label: excelColumnName, type: override.type || fieldType(excelColumnName), placeholder: /OTHER|NOTES/i.test(excelColumnName) ? 'Add any additional notes (optional)' : '', required: false, options: override.options || [], order, enabled: true, isSensitive: isSensitive(excelColumnName) } }, { upsert: true }); } await CustomFieldDefinition.updateMany({ moduleId: module._id, excelColumnName: { $nin: columns } }, { $set: { enabled: false } }); } }

function getWhatsAppRecipient(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
}

function buildDueReminderMessage(client) {
  const service = client.service || client.serviceType || 'service';
  return `Dear ${client.name}, your ${service} due date is approaching on ${client.dueDate}. Please contact Maruti Teli & Associates to complete the required process.\n\nप्रिय ${client.name}, आपल्या ${service} ची अंतिम तारीख ${client.dueDate} रोजी आहे. कृपया आवश्यक प्रक्रिया पूर्ण करण्यासाठी Maruti Teli & Associates यांच्याशी संपर्क साधा.`;
}

async function sendWhatsAppTextMessage(to, body) {
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId) {
    const missingSettings = [
      !accessToken && 'WHATSAPP_ACCESS_TOKEN',
      !phoneNumberId && 'WHATSAPP_PHONE_NUMBER_ID'
    ].filter(Boolean);
    console.warn(`[WhatsApp] Send blocked: missing environment variable(s): ${missingSettings.join(', ')}`);
    const error = new Error(`WhatsApp Cloud API is not configured. Missing: ${missingSettings.join(', ')}.`);
    error.status = 503;
    throw error;
  }

  const apiVersion = process.env.WHATSAPP_GRAPH_API_VERSION || 'v22.0';
  console.info(`[WhatsApp] Sending text message via Graph API ${apiVersion} using phone-number ID ending in ${phoneNumberId.slice(-4)}.`);
  const response = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'text', text: { preview_url: false, body }
    })
  });
  const payload = await response.json();
  if (!response.ok) {
    console.error(`[WhatsApp] Meta API rejected message (HTTP ${response.status}, code: ${payload?.error?.code || 'unknown'}): ${payload?.error?.message || 'No error message returned'}`);
    const error = new Error(payload?.error?.message || 'WhatsApp Cloud API rejected the message.');
    error.status = response.status;
    throw error;
  }
  console.info(`[WhatsApp] Message accepted by Meta. Message ID: ${payload?.messages?.[0]?.id || 'not returned'}`);
  return payload;
}

// ================= AUTHENTICATION =================
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  if (username === 'marutiteli' && password === 'admin123') {
    audit('login', 'user', username).catch(error => console.error('Audit log failed:', error.message));
    return res.json({
      success: true,
      user: { name: 'Maruti Teli', role: 'Owner / Senior Consultant' },
      token: 'demo-jwt-token-maruti-teli'
    });
  }
  return res.status(401).json({ success: false, message: 'Invalid credentials' });
});

// ================= CLIENT MANAGEMENT APIs =================
app.get('/api/clients', async (req, res, next) => {
  try {
    const clients = await Client.find(notDeletedFilter).sort({ id: 1 }).lean();
    res.json({ success: true, count: clients.length, data: clients });
  } catch (error) { next(error); }
});

app.post('/api/clients', async (req, res, next) => {
  try {
    const { id: submittedId, ...clientData } = req.body;
    const requiredFields = ['applicantName', 'firmName', 'address', 'mobileNo'];
    const missingField = requiredFields.find(field => !String(clientData[field] || '').trim());
    if (missingField) return res.status(400).json({ success: false, message: `${missingField} is required.` });
    if (!/^\d{10}$/.test(String(clientData.mobileNo).replace(/\s|-/g, ''))) return res.status(400).json({ success: false, message: 'Mobile number must be exactly 10 digits.' });
    const paymentError = paymentValidationError(clientData);
    if (paymentError) return res.status(400).json({ success: false, message: paymentError });
    const feesValue = clientData.feesRs !== undefined && clientData.feesRs !== '' ? Number(clientData.feesRs) : parseFloat(clientData.amount || 0);
    const newClient = await Client.create({
      ...clientData,
      id: submittedId ? Number(submittedId) : Date.now(),
      amount: feesValue,
      feesRs: feesValue,
      paymentMode: clientData.paymentMode || '',
      paymentStatus: clientData.paymentStatus || 'Pending',
      paymentDate: clientData.paymentDate || '',
      paymentHistory: Array.isArray(clientData.paymentHistory) ? clientData.paymentHistory : [],
      sentLogs: []
    });
    res.status(201).json({ success: true, message: 'Client added successfully', data: newClient.toObject() });
  } catch (error) { next(error); }
});

app.put('/api/clients/:id', async (req, res, next) => {
  try {
  const clientId = parseInt(req.params.id);
  const requiredFields = ['applicantName', 'firmName', 'address', 'mobileNo'];
  const missingField = requiredFields.find(field => !String(req.body[field] || '').trim());
  if (missingField) return res.status(400).json({ success: false, message: `${missingField} is required.` });
  if (!/^\d{10}$/.test(String(req.body.mobileNo).replace(/\s|-/g, ''))) return res.status(400).json({ success: false, message: 'Mobile number must be exactly 10 digits.' });
  const paymentError = paymentValidationError(req.body);
  if (paymentError) return res.status(400).json({ success: false, message: paymentError });
  const updateData = { ...req.body, ...normalizePaymentUpdate(req.body) };
  if (updateData.feesRs !== undefined) updateData.amount = updateData.feesRs;
  const client = await Client.findOneAndUpdate({ id: clientId }, updateData, { returnDocument: 'after', runValidators: true }).lean();
  if (client) {
    return res.json({ success: true, message: 'Client updated', data: client });
  }
  res.status(404).json({ success: false, message: 'Client not found' });
  } catch (error) { next(error); }
});

app.delete('/api/clients/:id', async (req, res, next) => {
  try {
  const clientId = parseInt(req.params.id);
  const client = await Client.findOneAndUpdate(
    { id: clientId, ...notDeletedFilter },
    { $set: { isDeleted: true, deletedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!client) return res.status(404).json({ success: false, message: 'Client not found' });
  await audit('soft-delete', 'client', clientId);
  res.json({ success: true, message: 'Client moved to Recycle Bin' });
  } catch (error) { next(error); }
});

// ================= FSSAI LICENSE APIs =================
app.get('/api/fssai', async (req, res, next) => {
  try {
    const fssaiRecords = await FssaiRecord.find(notDeletedFilter).sort({ addedDate: -1, id: -1 }).lean();
    res.json({ success: true, count: fssaiRecords.length, data: fssaiRecords });
  } catch (error) { next(error); }
});

app.post('/api/fssai', async (req, res, next) => {
  try {
  const { id: submittedId, ...fssaiData } = req.body;
  const paymentError = paymentValidationError(fssaiData);
  if (paymentError) return res.status(400).json({ success: false, message: paymentError });
  const newRecord = await FssaiRecord.create({
    ...fssaiData,
    ...normalizePaymentUpdate(fssaiData),
    id: submittedId ? Number(submittedId) : Date.now(),
    addedDate: fssaiData.addedDate || new Date().toISOString().split('T')[0],
    paymentHistory: Array.isArray(fssaiData.paymentHistory) ? fssaiData.paymentHistory : []
  });
  res.status(201).json({ success: true, message: 'FSSAI License record saved', data: newRecord.toObject() });
  } catch (error) { next(error); }
});

app.put('/api/fssai/:id', async (req, res, next) => {
  try {
  const id = parseInt(req.params.id);
  const paymentError = paymentValidationError(req.body);
  if (paymentError) return res.status(400).json({ success: false, message: paymentError });
  const updateData = { ...req.body, ...normalizePaymentUpdate(req.body) };
  const record = await FssaiRecord.findOneAndUpdate({ id }, updateData, { returnDocument: 'after', runValidators: true }).lean();
  if (record) {
    return res.json({ success: true, message: 'FSSAI Record updated', data: record });
  }
  res.status(404).json({ success: false, message: 'Record not found' });
  } catch (error) { next(error); }
});

app.delete('/api/fssai/:id', async (req, res, next) => {
  try {
  const id = parseInt(req.params.id);
  const record = await FssaiRecord.findOneAndUpdate(
    { id, ...notDeletedFilter },
    { $set: { isDeleted: true, deletedAt: new Date() } },
    { returnDocument: 'after' }
  );
  if (!record) return res.status(404).json({ success: false, message: 'Record not found' });
  await audit('soft-delete', 'fssaiRecord', id);
  res.json({ success: true, message: 'FSSAI Record moved to Recycle Bin' });
  } catch (error) { next(error); }
});

// ================= WHATSAPP & LOGS =================
app.post('/api/whatsapp/log', async (req, res, next) => {
  try {
  const { clientId, clientName, phone, serviceType, stageLabel } = req.body;
  const logEntry = await WhatsappLog.create({
    id: Date.now(),
    clientId,
    clientName,
    phone,
    serviceType,
    stageLabel,
    timestamp: new Date().toISOString()
  });
  res.json({ success: true, log: logEntry.toObject() });
  } catch (error) { next(error); }
});

app.post('/api/whatsapp/send-reminder', async (req, res, next) => {
  try {
    const client = await Client.findOne({ id: Number(req.body.clientId) }).lean();
    if (!client) return res.status(404).json({ success: false, message: 'Client not found' });

    const recipient = getWhatsAppRecipient(client.phone);
    if (recipient.length < 10) {
      return res.status(400).json({ success: false, message: 'Client phone number is not valid for WhatsApp.' });
    }

    console.info(`[WhatsApp] Starting due-date reminder for client ID ${client.id}.`);
    const whatsappResponse = await sendWhatsAppTextMessage(recipient, buildDueReminderMessage(client));
    const log = await WhatsappLog.create({
      id: Date.now(), clientId: client.id, clientName: client.name, phone: recipient,
      serviceType: client.service || client.serviceType, stageLabel: 'Due date reminder sent',
      timestamp: new Date().toISOString()
    });
    res.json({ success: true, message: 'WhatsApp reminder sent successfully.', log: log.toObject(), whatsappResponse });
  } catch (error) { next(error); }
});

app.get('/api/whatsapp/logs', async (req, res, next) => {
  try {
    const logs = await WhatsappLog.find().sort({ timestamp: -1 }).lean();
    res.json({ success: true, logs });
  } catch (error) { next(error); }
});

// ================= DYNAMIC LICENCE REGISTER APIs =================
app.get('/api/forms', async (req, res, next) => {
  try {
    const modules = await LicenceModule.find({ isArchived: req.query.archived === 'true' }).sort({ group: 1, name: 1 }).lean();
    const counts = await LicenceRecord.aggregate([{ $match: { archived: false, ...notDeletedFilter } }, { $group: { _id: '$moduleId', count: { $sum: 1 } } }]);
    const countMap = new Map(counts.map(item => [String(item._id), item.count]));
    res.json({ success: true, data: modules.map(item => ({ ...item, recordCount: countMap.get(String(item._id)) || 0 })) });
  } catch (error) { next(error); }
});
app.get('/api/global-search', async (req, res, next) => {
  try {
    const query = String(req.query.q || '').trim();
    if (!query) return res.json({ success: true, data: [] });
    const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const results = await LicenceRecord.aggregate([
      { $match: { archived: false, ...notDeletedFilter, $expr: { $anyElementTrue: { $map: { input: { $objectToArray: '$values' }, as: 'entry', in: { $regexMatch: { input: { $convert: { input: '$$entry.v', to: 'string', onError: '', onNull: '' } }, regex: pattern } } } } } } },
      { $lookup: { from: 'licencemodules', localField: 'moduleId', foreignField: '_id', as: 'module' } },
      { $unwind: '$module' },
      { $match: { 'module.group': { $in: ['A', 'B', 'C'] }, 'module.isArchived': false } },
      { $project: { recordId: 1, values: 1, moduleKey: '$module.key', moduleName: '$module.name', group: '$module.group' } },
      { $limit: 30 }
    ]);
    res.json({ success: true, data: results });
  } catch (error) { next(error); }
});
app.get('/api/all-records', async (req, res, next) => {
  try {
    const records = await LicenceRecord.aggregate([
      { $match: { archived: false, ...notDeletedFilter } },
      { $lookup: { from: 'licencemodules', localField: 'moduleId', foreignField: '_id', as: 'module' } },
      { $unwind: '$module' },
      { $match: { 'module.isArchived': false } },
      { $sort: { updatedAt: -1 } },
      { $project: { _id: 0, recordId: 1, values: 1, computedStatus: 1, updatedAt: 1, feesRs: 1, paymentMode: 1, paymentStatus: 1, paymentDate: 1, paymentHistory: 1, moduleKey: '$module.key', moduleName: '$module.name', group: '$module.group' } }
    ]);
    res.json({ success: true, data: records });
  } catch (error) { next(error); }
});
app.post('/api/forms', async (req, res, next) => {
  try {
    const { name, group = 'Custom', description = '', fields = [] } = req.body;
    if (!name || !Array.isArray(fields) || !fields.length) return res.status(400).json({ success: false, message: 'A form name and at least one field are required.' });
    const key = keyFor(name);
    if (await LicenceModule.exists({ key })) return res.status(409).json({ success: false, message: 'A form with this name already exists.' });
    const module = await LicenceModule.create({ key, name, group, description, isSystemProtected: false });
    const finalFields = fields.some(f => /OTHER|NOTES/i.test(f.excelColumnName || f.label || ''))
      ? fields
      : [...fields, { label: 'OTHER / NOTES', excelColumnName: 'OTHER / NOTES', type: 'textarea', placeholder: 'Add any additional notes (optional)', required: false, options: [], isSensitive: false }];
    await CustomFieldDefinition.insertMany(finalFields.map((field, order) => ({ moduleId: module._id, fieldKey: field.fieldKey || keyFor(field.excelColumnName || field.label), excelColumnName: field.excelColumnName || field.label, label: field.label || field.excelColumnName, type: field.type || 'text', placeholder: field.placeholder || '', required: Boolean(field.required), options: Array.isArray(field.options) ? field.options : [], order, enabled: field.enabled !== false, isSensitive: Boolean(field.isSensitive) })));
    await audit('create', 'licenceModule', module._id);
    res.status(201).json({ success: true, data: module });
  } catch (error) { next(error); }
});
app.get('/api/forms/:key/schema', async (req, res, next) => {
  try { const module = await LicenceModule.findOne({ key: req.params.key }).lean(); if (!module) return res.status(404).json({ success: false, message: 'Form not found.' }); const fields = await CustomFieldDefinition.find({ moduleId: module._id, enabled: true }).sort({ order: 1 }).lean(); res.json({ success: true, data: { ...module, fields } }); } catch (error) { next(error); }
});
app.put('/api/forms/:key/archive', async (req, res, next) => { try { const module = await LicenceModule.findOneAndUpdate({ key: req.params.key }, { isArchived: true }, { returnDocument: 'after' }); if (!module) return res.status(404).json({ success: false, message: 'Form not found.' }); await audit('archive', 'licenceModule', module._id); res.json({ success: true, data: module }); } catch (error) { next(error); } });
app.put('/api/forms/:key/restore', async (req, res, next) => { try { const module = await LicenceModule.findOneAndUpdate({ key: req.params.key }, { isArchived: false }, { returnDocument: 'after' }); if (!module) return res.status(404).json({ success: false, message: 'Form not found.' }); await audit('restore', 'licenceModule', module._id); res.json({ success: true, data: module }); } catch (error) { next(error); } });
app.get('/api/forms/:key/records', async (req, res, next) => {
  try { const module = await LicenceModule.findOne({ key: req.params.key }); if (!module) return res.status(404).json({ success: false, message: 'Form not found.' }); const fields = await CustomFieldDefinition.find({ moduleId: module._id }).sort({ order: 1 }).lean(); const query = { moduleId: module._id, archived: req.query.archived === 'true', ...notDeletedFilter }; if (req.query.status) query.computedStatus = req.query.status; if (req.query.q) query.$or = [{ 'values.FIRM NAME': new RegExp(req.query.q, 'i') }, { 'values.APPLICANT NAME': new RegExp(req.query.q, 'i') }]; const page = Math.max(Number(req.query.page) || 1, 1); const limit = Math.min(Number(req.query.limit) || 50, 200); const [records, total] = await Promise.all([LicenceRecord.find(query).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit), LicenceRecord.countDocuments(query)]); res.json({ success: true, data: records.map(r => publicRecord(r, fields)), total, page, limit }); } catch (error) { next(error); }
});
app.get('/api/forms/:key/records/:recordId/reveal/:fieldKey', async (req, res, next) => {
  try { const module = await LicenceModule.findOne({ key: req.params.key }); if (!module) return res.status(404).json({ success: false, message: 'Form not found.' }); const field = await CustomFieldDefinition.findOne({ moduleId: module._id, fieldKey: req.params.fieldKey, isSensitive: true }).lean(); if (!field) return res.status(404).json({ success: false, message: 'Protected field not found.' }); const record = await LicenceRecord.findOne({ recordId: req.params.recordId, moduleId: module._id }).lean(); const encrypted = record?.credentialsEncrypted?.[field.fieldKey]; if (!encrypted) return res.status(404).json({ success: false, message: 'No saved value for this field.' }); const value = decrypt(encrypted); await audit('reveal', 'licenceCredential', record.recordId, { module: module.key, field: field.fieldKey }); res.json({ success: true, data: { value } }); } catch (error) { next(error); }
});
app.post('/api/forms/:key/records', async (req, res, next) => {
  try {
    const module = await LicenceModule.findOne({ key: req.params.key });
    if (!module) return res.status(404).json({ success: false, message: 'Form not found.' });
    const fields = await CustomFieldDefinition.find({ moduleId: module._id, enabled: true }).lean();
    const values = req.body.values || req.body;
    const missing = fields.find(f => f.required && !String(values[f.excelColumnName] || '').trim());
    if (missing) return res.status(400).json({ success: false, message: `${missing.label} is required.` });
    const validationError = mobileValidationError(fields, values) || dateValidationError(fields, values) || paymentValidationError(req.body);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    const credentialsEncrypted = {};
    fields.filter(f => f.isSensitive && values[f.excelColumnName]).forEach(f => { credentialsEncrypted[f.fieldKey] = encrypt(values[f.excelColumnName]); values[f.excelColumnName] = undefined; });
    const paymentFields = normalizePaymentUpdate(req.body);
    const record = await LicenceRecord.create({
      recordId: crypto.randomUUID(),
      clientId: req.body.clientId || undefined,
      moduleId: module._id,
      values,
      rawExcelData: { ...values },
      credentialsEncrypted,
      computedStatus: statusFor(values),
      ...paymentFields,
      paymentHistory: Array.isArray(req.body.paymentHistory) ? req.body.paymentHistory : [],
      auditMeta: { source: req.body.source || 'manual' }
    });
    await queueExpiryNotifications(record, values);
    await audit('create', 'licenceRecord', record.recordId, { module: module.key });
    res.status(201).json({ success: true, data: publicRecord(record, fields) });
  } catch (error) { next(error); }
});
app.put('/api/forms/:key/records/:recordId', async (req, res, next) => {
  try {
    const module = await LicenceModule.findOne({ key: req.params.key });
    const fields = await CustomFieldDefinition.find({ moduleId: module?._id }).lean();
    if (!module) return res.status(404).json({ success: false, message: 'Form not found.' });
    const record = await LicenceRecord.findOne({ recordId: req.params.recordId, moduleId: module._id });
    if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });
    const values = { ...(record.values || {}), ...(req.body.values || req.body) };
    const validationError = mobileValidationError(fields, values) || dateValidationError(fields, values) || paymentValidationError(req.body);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    record.credentialsEncrypted = record.credentialsEncrypted || {};
    let credentialsChanged = false;
    fields.filter(f => f.isSensitive).forEach(f => {
      const nextValue = (req.body.values || req.body)[f.excelColumnName];
      if (nextValue && nextValue !== '••••••••') {
        record.credentialsEncrypted[f.fieldKey] = encrypt(nextValue);
        values[f.excelColumnName] = undefined;
        credentialsChanged = true;
      }
    });
    if (credentialsChanged) record.markModified('credentialsEncrypted');
    record.values = values;
    record.rawExcelData = { ...values };
    record.computedStatus = statusFor(values);
    record.clientId = req.body.clientId ?? record.clientId;
    const paymentFields = normalizePaymentUpdate(req.body);
    Object.assign(record, paymentFields);
    await record.save();
    await audit('update', 'licenceRecord', record.recordId);
    res.json({ success: true, data: publicRecord(record, fields) });
  } catch (error) { next(error); }
});
app.put('/api/forms/:key/records/:recordId/:action', async (req, res, next) => { try { if (!['archive', 'restore'].includes(req.params.action)) return res.status(400).json({ success: false, message: 'Action must be archive or restore.' }); const record = await LicenceRecord.findOneAndUpdate({ recordId: req.params.recordId }, { archived: req.params.action === 'archive' }, { returnDocument: 'after' }); if (!record) return res.status(404).json({ success: false, message: 'Record not found.' }); await audit(req.params.action, 'licenceRecord', record.recordId); res.json({ success: true, data: record }); } catch (error) { next(error); } });
app.delete('/api/forms/:key/records/:recordId', async (req, res, next) => {
  try {
    const module = await LicenceModule.findOne({ key: req.params.key });
    if (!module) return res.status(404).json({ success: false, message: 'Form not found.' });
    const record = await LicenceRecord.findOneAndUpdate(
      { recordId: req.params.recordId, moduleId: module._id, ...notDeletedFilter },
      { $set: { isDeleted: true, deletedAt: new Date() } },
      { returnDocument: 'after' }
    );
    if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });
    await audit('soft-delete', 'licenceRecord', record.recordId, { module: module.key });
    res.json({ success: true, message: 'Record moved to Recycle Bin.' });
  } catch (error) { next(error); }
});

// ================= PAYMENT HISTORY APIs =================
app.post('/api/payments/:entityType/:id/history', async (req, res, next) => {
  try {
    const { entityType, id } = req.params;
    const validationError = paymentValidationError(req.body, { requireFees: true });
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    if (!PAYMENT_MODES.includes(req.body.paymentMode)) {
      return res.status(400).json({ success: false, message: 'Payment Mode is required.' });
    }
    if (!PAYMENT_STATUSES.includes(req.body.paymentStatus)) {
      return res.status(400).json({ success: false, message: 'Payment Status is required.' });
    }
    const entry = {
      entryId: crypto.randomUUID(),
      feesRs: Number(req.body.feesRs),
      paymentMode: req.body.paymentMode,
      paymentStatus: req.body.paymentStatus,
      paymentDate: String(req.body.paymentDate || '').trim(),
      createdAt: new Date()
    };
    const update = {
      $push: { paymentHistory: { $each: [entry], $position: 0 } },
      $set: {
        feesRs: entry.feesRs,
        paymentMode: entry.paymentMode,
        paymentStatus: entry.paymentStatus,
        paymentDate: entry.paymentDate,
        ...(entityType === 'client' ? { amount: entry.feesRs } : {})
      }
    };
    let updated = null;
    if (entityType === 'client') {
      updated = await Client.findOneAndUpdate({ id: Number(id), ...notDeletedFilter }, update, { returnDocument: 'after' }).lean();
    } else if (entityType === 'fssai') {
      updated = await FssaiRecord.findOneAndUpdate({ id: Number(id), ...notDeletedFilter }, update, { returnDocument: 'after' }).lean();
    } else if (entityType === 'licence') {
      const record = await LicenceRecord.findOneAndUpdate({ recordId: id, ...notDeletedFilter }, update, { returnDocument: 'after' });
      if (record) {
        const fields = await CustomFieldDefinition.find({ moduleId: record.moduleId }).lean();
        updated = publicRecord(record, fields);
      }
    } else {
      return res.status(400).json({ success: false, message: 'Invalid entity type.' });
    }
    if (!updated) return res.status(404).json({ success: false, message: 'Record not found.' });
    await audit('add-payment', entityType, id, { feesRs: entry.feesRs, paymentStatus: entry.paymentStatus });
    res.status(201).json({ success: true, message: 'Payment entry added.', entry, data: updated });
  } catch (error) { next(error); }
});

app.delete('/api/payments/:entityType/:id/history/:entryId', async (req, res, next) => {
  try {
    const { entityType, id, entryId } = req.params;
    const pullUpdate = { $pull: { paymentHistory: { entryId } } };
    let updated = null;
    if (entityType === 'client') {
      updated = await Client.findOneAndUpdate({ id: Number(id), ...notDeletedFilter }, pullUpdate, { returnDocument: 'after' }).lean();
    } else if (entityType === 'fssai') {
      updated = await FssaiRecord.findOneAndUpdate({ id: Number(id), ...notDeletedFilter }, pullUpdate, { returnDocument: 'after' }).lean();
    } else if (entityType === 'licence') {
      const record = await LicenceRecord.findOneAndUpdate({ recordId: id, ...notDeletedFilter }, pullUpdate, { returnDocument: 'after' });
      if (record) {
        const fields = await CustomFieldDefinition.find({ moduleId: record.moduleId }).lean();
        updated = publicRecord(record, fields);
      }
    } else {
      return res.status(400).json({ success: false, message: 'Invalid entity type.' });
    }
    if (!updated) return res.status(404).json({ success: false, message: 'Record not found.' });
    await audit('delete-payment', entityType, id, { entryId });
    res.json({ success: true, message: 'Payment entry deleted.', data: updated });
  } catch (error) { next(error); }
});

// ================= RECYCLE BIN APIs =================
app.get('/api/recycle-bin', async (req, res, next) => {
  try {
    const [deletedClients, deletedFssai, deletedLicences] = await Promise.all([
      Client.find({ isDeleted: true }).sort({ deletedAt: -1 }).lean(),
      FssaiRecord.find({ isDeleted: true }).sort({ deletedAt: -1 }).lean(),
      LicenceRecord.aggregate([
        { $match: { isDeleted: true } },
        { $lookup: { from: 'licencemodules', localField: 'moduleId', foreignField: '_id', as: 'module' } },
        { $unwind: { path: '$module', preserveNullAndEmptyArrays: true } },
        { $sort: { deletedAt: -1 } },
        { $project: { _id: 0, recordId: 1, values: 1, deletedAt: 1, moduleKey: '$module.key', moduleName: '$module.name', group: '$module.group' } }
      ])
    ]);

    const items = [
      ...deletedClients.map(c => ({
        entityType: 'client',
        id: String(c.id),
        title: c.firmName || c.name || c.applicantName || 'Unnamed Client',
        subtitle: c.applicantName || c.name || '—',
        contact: c.mobileNo || c.phone || '—',
        category: c.service || c.serviceType || 'Client Directory',
        deletedAt: c.deletedAt
      })),
      ...deletedFssai.map(r => ({
        entityType: 'fssai',
        id: String(r.id),
        title: r.firmName || 'Unnamed FSSAI Record',
        subtitle: r.applicantName || r.licenseNoUserId || '—',
        contact: r.mobNo || '—',
        category: 'Group A · FSSAI CERTIFICATES',
        deletedAt: r.deletedAt
      })),
      ...deletedLicences.map(r => {
        const v = r.values || {};
        return {
          entityType: 'licence',
          id: String(r.recordId),
          moduleKey: r.moduleKey || '',
          title: v['FIRM NAME'] || v['APPLICANT NAME'] || Object.values(v).find(Boolean) || 'Unnamed Record',
          subtitle: v['APPLICANT NAME'] || '—',
          contact: v['MOBILE NO.'] || '—',
          category: r.moduleName ? `Group ${r.group || ''} · ${r.moduleName}` : 'Licence Register',
          deletedAt: r.deletedAt
        };
      })
    ].sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0));

    res.json({ success: true, count: items.length, data: items });
  } catch (error) { next(error); }
});

app.put('/api/recycle-bin/:entityType/:id/restore', async (req, res, next) => {
  try {
    const { entityType, id } = req.params;
    const update = { $set: { isDeleted: false, deletedAt: null } };
    let restored = null;
    if (entityType === 'client') {
      restored = await Client.findOneAndUpdate({ id: Number(id), isDeleted: true }, update, { returnDocument: 'after' });
    } else if (entityType === 'fssai') {
      restored = await FssaiRecord.findOneAndUpdate({ id: Number(id), isDeleted: true }, update, { returnDocument: 'after' });
    } else if (entityType === 'licence') {
      restored = await LicenceRecord.findOneAndUpdate({ recordId: id, isDeleted: true }, update, { returnDocument: 'after' });
    } else {
      return res.status(400).json({ success: false, message: 'Invalid entity type.' });
    }
    if (!restored) return res.status(404).json({ success: false, message: 'Deleted record not found in Recycle Bin.' });
    await audit('restore-deleted', entityType, id);
    res.json({ success: true, message: 'Record restored successfully.' });
  } catch (error) { next(error); }
});

app.delete('/api/recycle-bin/:entityType/:id/permanent', async (req, res, next) => {
  try {
    const { entityType, id } = req.params;
    let deleted = null;
    if (entityType === 'client') {
      deleted = await Client.findOneAndDelete({ id: Number(id), isDeleted: true });
    } else if (entityType === 'fssai') {
      deleted = await FssaiRecord.findOneAndDelete({ id: Number(id), isDeleted: true });
    } else if (entityType === 'licence') {
      deleted = await LicenceRecord.findOneAndDelete({ recordId: id, isDeleted: true });
    } else {
      return res.status(400).json({ success: false, message: 'Invalid entity type.' });
    }
    if (!deleted) return res.status(404).json({ success: false, message: 'Deleted record not found in Recycle Bin.' });
    await audit('permanent-delete', entityType, id);
    res.json({ success: true, message: 'Record permanently deleted.' });
  } catch (error) { next(error); }
});
app.post('/api/forms/:key/import', async (req, res, next) => { try { const module = await LicenceModule.findOne({ key: req.params.key }); if (!module || !Array.isArray(req.body.rows)) return res.status(400).json({ success: false, message: 'A valid form and rows are required.' }); const fields = await CustomFieldDefinition.find({ moduleId: module._id }).lean(); const results = []; for (const [index, row] of req.body.rows.entries()) { const duplicate = await LicenceRecord.exists({ moduleId: module._id, rawExcelData: row }); if (duplicate) { results.push({ row: index + 2, status: 'duplicate' }); continue; } const values = { ...row }, credentialsEncrypted = {}; fields.filter(f => f.isSensitive && values[f.excelColumnName]).forEach(f => { credentialsEncrypted[f.fieldKey] = encrypt(values[f.excelColumnName]); values[f.excelColumnName] = undefined; }); await LicenceRecord.create({ recordId: crypto.randomUUID(), moduleId: module._id, values, rawExcelData: row, credentialsEncrypted, computedStatus: statusFor(values), auditMeta: { source: 'excel-import' } }); results.push({ row: index + 2, status: 'imported' }); } await audit('create', 'excelImport', module.key, { results }); res.json({ success: true, results }); } catch (error) { next(error); } });
app.get('/api/dashboard/licences', async (req, res, next) => { try { const activeFilter = { archived: false, ...notDeletedFilter }; const [total, active, expired, expiring, distribution, activity] = await Promise.all([LicenceRecord.countDocuments(activeFilter), LicenceRecord.countDocuments({ ...activeFilter, computedStatus: 'ACTIVE' }), LicenceRecord.countDocuments({ ...activeFilter, computedStatus: 'EXPIRED' }), LicenceRecord.countDocuments({ ...activeFilter, computedStatus: 'EXPIRING' }), LicenceRecord.aggregate([{ $match: activeFilter }, { $group: { _id: '$moduleId', count: { $sum: 1 } } }]), ActivityLog.find().sort({ createdAt: -1 }).limit(8).lean()]); res.json({ success: true, data: { total, active, expired, expiring, distribution, activity } }); } catch (error) { next(error); } });
app.get('/api/notifications', async (req, res, next) => { try { res.json({ success: true, data: await Notification.find({ status: { $ne: 'sent' } }).sort({ createdAt: -1 }).lean() }); } catch (error) { next(error); } });

app.use((error, req, res, next) => {
  console.error(error);
  if (error.name === 'ValidationError') {
    return res.status(400).json({ success: false, message: error.message });
  }
  if (error.code === 11000) {
    return res.status(409).json({ success: false, message: 'A record with this ID already exists. Please try saving again.' });
  }
  res.status(error.status || 500).json({ success: false, message: error.message || 'Server operation failed' });
});

// Start Server
async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is required. Add it to server/.env before starting the server.');
    return;
  }
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
    await seedModules();
    databaseConnected = true;
    console.log(`MongoDB connected: ${mongoose.connection.name}`);
  } catch (error) {
    databaseConnected = false;
    console.error(`MongoDB unavailable: ${error.message}. Retrying in 30 seconds.`);
    setTimeout(connectDatabase, 30000);
  }
}

function startServer() {
  const whatsappConfigured = Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
  console.log(`WhatsApp Cloud API configuration: ${whatsappConfigured ? 'ready' : 'not configured'}`);
  app.listen(PORT, () => {
    console.log(`Maruti Teli Backend Server Running on http://localhost:${PORT}`);
  });
  connectDatabase();
}

startServer();
