import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import * as XLSX from 'xlsx-js-style';
import {
  Users,
  Clock,
  IndianRupee,
  MessageSquare,
  Plus,
  FileSpreadsheet,
  Search,
  Trash2,
  Edit,
  Send,
  Calendar,
  AlertTriangle,
  Lock,
  User,
  Eye,
  EyeOff,
  LogOut,
  ChevronRight,
  X,
  ShieldAlert,
  BellRing,
  LoaderCircle,
  ShieldCheck,
  MapPin
} from 'lucide-react';
import { api, subscribeToApiLoading } from './api';
import heroImage from './assets/hero.png';

const CLIENT_COLUMNS = [
  ['applicantName', 'APPLICANT NAME', true], ['firmName', 'FIRM NAME', true], ['address', 'ADDRESS', true], ['mobileNo', 'MOBILE NO.', true],
  ['emailId', 'EMAIL-ID'], ['aadharNo', 'AADHAR NO.'], ['panNo', 'PAN NO'], ['gstNo', 'GST NO.'], ['fssaiUserId', 'FSSAI USER ID'], ['fssaiPassword', 'FSSAI PASSWORD'],
  ['issueDate', 'ISSUE DATE', false, 'date'], ['validUptoDate', 'VALID UPTO DATE', false, 'date'], ['renewalDate', 'RENEWAL DATE', false, 'date'], ['udyamNo', 'UDYAM NO'],
  ['mpcbUserId', 'MPCB USER ID'], ['mpcbPassword', 'MPCB PASSWORD'], ['mpcbType', 'MPCB TYPE- ORANGE, GREEN, WHITE'], ['mpcbCategory', 'MPCB CATEGORY - ESTABLISH OPERATE RENEWAL'],
  ['bankGuaranteeNo', 'BANK GURANTEE NO.'], ['bgAmount', 'BG AMOUNT'], ['bgExpiryDate', 'BG EXPIRY DATE', false, 'date'], ['maitriId', 'MAITRI ID'], ['maitriPassword', 'MAITRI PASSWORD'],
  ['psiEcNumber', 'PSI EC NUMBER'], ['gstIpsClaim', 'GST IPS CLAIM'], ['interestClaim', 'INTEREST CLAIM'], ['powerTariffClaim', 'POWER TARIFF CLAIM'], ['pmfmeId', 'PMFME ID'],
  ['pmfmePassword', 'PMFME PASSWORD'], ['cmegpPmegpId', 'CMEGP/PMEGP ID'], ['cmegpPmegpPassword', 'CMEGP/PMEGP PASSWORD'], ['status', 'STATUS']
];

const EXCEL_TITLE_STYLE = {
  fill: { patternType: 'solid', fgColor: { rgb: '0F172A' } },
  font: { bold: true, sz: 13, color: { rgb: 'FBBF24' } },
  alignment: { horizontal: 'center', vertical: 'center' }
};

const EXCEL_HEADER_STYLE = {
  fill: { patternType: 'solid', fgColor: { rgb: '1E3A5F' } },
  font: { bold: true, color: { rgb: 'FFFFFF' } },
  alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
  border: { bottom: { style: 'thin', color: { rgb: '0F172A' } } }
};

function buildExcelSheet(sheetTitle, headers, rows = []) {
  const aoa = [
    [sheetTitle],
    headers,
    ...rows.map(row => headers.map(header => row?.[header] ?? ''))
  ];
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  if (headers.length > 1) {
    sheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } }];
  }
  const titleCell = sheet[XLSX.utils.encode_cell({ r: 0, c: 0 })];
  if (titleCell) titleCell.s = EXCEL_TITLE_STYLE;
  headers.forEach((_, column) => {
    const cell = sheet[XLSX.utils.encode_cell({ r: 1, c: column })];
    if (cell) cell.s = EXCEL_HEADER_STYLE;
  });
  sheet['!cols'] = headers.map((header) => {
    const headerLength = String(header || '').length;
    const maxCellLength = rows.reduce((max, row) => {
      const val = row?.[header];
      return Math.max(max, val == null ? 0 : String(val).length);
    }, 0);
    return { wch: Math.min(50, Math.max(16, headerLength + 6, maxCellLength + 3)) };
  });
  sheet['!rows'] = [{ hpt: 30 }, { hpt: 32 }];
  return sheet;
}

function parseDateValue(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date) return Number.isNaN(dateStr.getTime()) ? null : dateStr;
  const text = String(dateStr).trim();
  if (!text) return null;
  const ddmmyyyy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (ddmmyyyy) {
    const parsed = new Date(Number(ddmmyyyy[3]), Number(ddmmyyyy[2]) - 1, Number(ddmmyyyy[1]));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const yyyymmdd = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (yyyymmdd) {
    const parsed = new Date(Number(yyyymmdd[1]), Number(yyyymmdd[2]) - 1, Number(yyyymmdd[3]));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const fallback = new Date(text);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function formatToDDMMYYYY(value) {
  if (!value) return '';
  const text = String(value).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return text;
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  return text;
}

function formatToYYYYMMDD(value) {
  if (!value) return '';
  const dmy = String(value).trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const ymd = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return ymd ? `${ymd[1]}-${ymd[2]}-${ymd[3]}` : '';
}

function autoFormatDDMMYYYY(raw, prev) {
  const isDeleting = prev && raw.length < prev.length;
  if (isDeleting && prev.endsWith('/')) {
    return raw.slice(0, -1);
  }
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length < 2) return digits;
  if (digits.length === 2) return isDeleting ? digits : `${digits}/`;
  if (digits.length < 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  if (digits.length === 4) return isDeleting ? `${digits.slice(0, 2)}/${digits.slice(2)}` : `${digits.slice(0, 2)}/${digits.slice(2)}/`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function DateInputDDMMYYYY({ name, value, defaultValue = '', onChange, required = false, className = '' }) {
  const [internal, setInternal] = useState(() => formatToDDMMYYYY(value ?? defaultValue));
  const currentVal = value !== undefined ? formatToDDMMYYYY(value) : internal;

  const handleTextChange = (e) => {
    const next = autoFormatDDMMYYYY(e.target.value, currentVal);
    if (value === undefined) setInternal(next);
    if (onChange) onChange(next);
  };

  const handlePickerChange = (e) => {
    const formatted = formatToDDMMYYYY(e.target.value);
    if (value === undefined) setInternal(formatted);
    if (onChange) onChange(formatted);
  };

  return (
    <div className="relative flex items-center">
      <input
        type="text"
        name={name}
        required={required}
        value={currentVal}
        onChange={handleTextChange}
        placeholder="DD/MM/YYYY"
        maxLength={10}
        pattern="\d{2}/\d{2}/\d{4}"
        title="Enter or select date in DD/MM/YYYY format"
        className={`${className} pr-10`}
      />
      <input
        type="date"
        tabIndex={-1}
        aria-label="Pick date"
        value={formatToYYYYMMDD(currentVal)}
        onChange={handlePickerChange}
        className="absolute right-2 h-7 w-7 cursor-pointer opacity-70 hover:opacity-100"
      />
    </div>
  );
}

const PAYMENT_MODES = ['GPay', 'PhonePe', 'Bank Transfer', 'Cash'];
const PAYMENT_STATUSES = ['Paid', 'Pending', 'Overdue'];

function PaymentFieldsSection({ payment, onChange }) {
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <IndianRupee className="h-4 w-4 text-emerald-700" />
        <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">Payment Details</h4>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block font-bold text-slate-700 mb-1">Fees (Rs.) *</label>
          <input
            type="number"
            min="0"
            step="any"
            required
            value={payment.feesRs}
            onChange={(e) => onChange({ ...payment, feesRs: e.target.value })}
            placeholder="0"
            className="w-full px-3 py-2 border border-slate-300 bg-white rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Payment Mode</label>
          <select
            value={payment.paymentMode}
            onChange={(e) => onChange({ ...payment, paymentMode: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 bg-white rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          >
            <option value="">Select mode…</option>
            {PAYMENT_MODES.map(mode => (
              <option key={mode} value={mode}>{mode}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Payment Status</label>
          <select
            value={payment.paymentStatus}
            onChange={(e) => onChange({ ...payment, paymentStatus: e.target.value })}
            className="w-full px-3 py-2 border border-slate-300 bg-white rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          >
            {PAYMENT_STATUSES.map(statusOption => (
              <option key={statusOption} value={statusOption}>{statusOption}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">Payment Date (DD/MM/YYYY)</label>
          <DateInputDDMMYYYY
            value={payment.paymentDate}
            onChange={(val) => onChange({ ...payment, paymentDate: val })}
            className="w-full px-3 py-2 border border-slate-300 bg-white rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}

function PaymentHistorySection({ entityType, recordId, history = [], onUpdated, notify }) {
  const [entry, setEntry] = useState({ feesRs: '', paymentMode: 'GPay', paymentStatus: 'Paid', paymentDate: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleAddEntry = async () => {
    const parsedFees = Number(entry.feesRs);
    if (entry.feesRs === '' || !Number.isFinite(parsedFees) || parsedFees < 0) {
      return notify?.('Enter a valid non-negative Fees (Rs.) amount.', 'error');
    }
    if (!entry.paymentMode) {
      return notify?.('Select a Payment Mode.', 'error');
    }
    if (entry.paymentDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(entry.paymentDate.trim())) {
      return notify?.('Payment Date must use DD/MM/YYYY format.', 'error');
    }
    setSubmitting(true);
    try {
      const result = await api.addPaymentHistory(entityType, recordId, {
        feesRs: parsedFees,
        paymentMode: entry.paymentMode,
        paymentStatus: entry.paymentStatus,
        paymentDate: entry.paymentDate.trim()
      });
      onUpdated?.(result.data);
      setEntry({ feesRs: '', paymentMode: 'GPay', paymentStatus: 'Paid', paymentDate: '' });
      notify?.('Payment history entry added', 'success');
    } catch (error) {
      notify?.(error.message || 'Could not add payment entry.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (entryId) => {
    if (!window.confirm('Delete this payment history entry?')) return;
    try {
      const result = await api.deletePaymentHistory(entityType, recordId, entryId);
      onUpdated?.(result.data);
      notify?.('Payment history entry deleted', 'info');
    } catch (error) {
      notify?.(error.message || 'Could not delete payment entry.', 'error');
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">Payment History ({history.length})</h4>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 items-end text-xs">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 mb-1">Fees (Rs.) *</label>
          <input
            type="number"
            min="0"
            step="any"
            value={entry.feesRs}
            onChange={(e) => setEntry({ ...entry, feesRs: e.target.value })}
            placeholder="Amount"
            className="w-full px-2.5 py-2 border border-slate-300 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 mb-1">Mode</label>
          <select
            value={entry.paymentMode}
            onChange={(e) => setEntry({ ...entry, paymentMode: e.target.value })}
            className="w-full px-2.5 py-2 border border-slate-300 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {PAYMENT_MODES.map(mode => (
              <option key={mode} value={mode}>{mode}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 mb-1">Status</label>
          <select
            value={entry.paymentStatus}
            onChange={(e) => setEntry({ ...entry, paymentStatus: e.target.value })}
            className="w-full px-2.5 py-2 border border-slate-300 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {PAYMENT_STATUSES.map(statusOption => (
              <option key={statusOption} value={statusOption}>{statusOption}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 mb-1">Payment Date</label>
          <DateInputDDMMYYYY
            value={entry.paymentDate}
            onChange={(val) => setEntry({ ...entry, paymentDate: val })}
            className="w-full px-2.5 py-2 border border-slate-300 bg-white rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <button
          type="button"
          disabled={submitting}
          onClick={handleAddEntry}
          className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-3 py-2 text-xs font-bold text-white"
        >
          {submitting ? 'Adding…' : '+ Add Payment'}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-[11px] border-collapse">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 uppercase font-bold">
              <th className="py-2 px-3">Fees (Rs.)</th>
              <th className="py-2 px-3">Mode</th>
              <th className="py-2 px-3">Status</th>
              <th className="py-2 px-3">Payment Date</th>
              <th className="py-2 px-3">Added On</th>
              <th className="py-2 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {history.map(item => (
              <tr key={item.entryId} className="hover:bg-slate-50">
                <td className="py-2 px-3 font-bold text-slate-900">₹{Number(item.feesRs || 0).toLocaleString('en-IN')}</td>
                <td className="py-2 px-3 text-slate-700">{item.paymentMode}</td>
                <td className="py-2 px-3">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    item.paymentStatus === 'Paid'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : item.paymentStatus === 'Overdue'
                      ? 'bg-red-100 text-red-800 border-red-200'
                      : 'bg-amber-100 text-amber-800 border-amber-200'
                  }`}>
                    {item.paymentStatus}
                  </span>
                </td>
                <td className="py-2 px-3 text-slate-700">{item.paymentDate || '—'}</td>
                <td className="py-2 px-3 text-slate-400 font-mono">{item.createdAt ? new Date(item.createdAt).toLocaleDateString('en-IN') : '—'}</td>
                <td className="py-2 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(item.entryId)}
                    className="p-1 text-red-600 hover:bg-red-50 rounded-lg"
                    title="Delete payment entry"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
            {!history.length && (
              <tr>
                <td colSpan="6" className="py-4 px-3 text-center text-slate-400">
                  No payment entries recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --- COLOR MATRIX & URGENCY LOGIC ---
function calculateDueStatus(dueDateStr, paymentStatus) {
  if (paymentStatus === 'Paid') {
    return {
      category: 'PAID',
      daysDiff: 9999,
      label: '🟢 Settled / Paid',
      bgBadge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      rowClass: 'status-row status-paid bg-emerald-50/20'
    };
  }

  const due = parseDateValue(dueDateStr);
  if (!due) {
    return {
      category: 'NONE',
      daysDiff: 9999,
      label: 'No Due Date',
      bgBadge: 'bg-slate-100 text-slate-600 border-slate-200',
      rowClass: ''
    };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);

  const daysDiff = Math.ceil((due.getTime() - today.getTime()) / (1000 * 3600 * 24));

  if (daysDiff < 0) {
    return {
      category: 'OVERDUE',
      daysDiff,
      label: `🔴 Overdue (${Math.abs(daysDiff)}d ago)`,
      bgBadge: 'bg-red-100 text-red-800 border-red-300 font-bold',
      rowClass: 'status-row status-overdue bg-red-50/70 border-l-4 border-l-red-600'
    };
  } else if (daysDiff <= 2) {
    return {
      category: 'EXTREMELY_URGENT',
      daysDiff,
      label: daysDiff === 0 ? '🟠 2 Days (Today)' : `🟠 2 Days (${daysDiff}d)`,
      bgBadge: 'bg-orange-100 text-orange-800 border-orange-300 font-bold',
      rowClass: 'status-row status-extremely-urgent bg-orange-50/60 border-l-4 border-l-orange-500'
    };
  } else if (daysDiff <= 7) {
    return {
      category: 'URGENT',
      daysDiff,
      label: `🟡 1 Week (${daysDiff}d)`,
      bgBadge: 'bg-amber-100 text-amber-800 border-amber-300 font-semibold',
      rowClass: 'status-row status-urgent bg-amber-50/30 border-l-2 border-l-amber-400'
    };
  } else if (daysDiff <= 15) {
    return {
      category: 'WARNING',
      daysDiff,
      label: `🟡 15 Days (${daysDiff}d)`,
      bgBadge: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      rowClass: 'status-row status-warning bg-yellow-50/20'
    };
  } else if (daysDiff <= 30) {
    return {
      category: 'EARLY',
      daysDiff,
      label: `🔵 1 Month (${daysDiff}d)`,
      bgBadge: 'bg-blue-100 text-blue-800 border-blue-300',
      rowClass: 'status-row status-early bg-blue-50/10'
    };
  } else {
    return {
      category: 'SAFE',
      daysDiff,
      label: `🟢 Clear (${daysDiff}d remaining)`,
      bgBadge: 'bg-slate-100 text-slate-700 border-slate-200',
      rowClass: ''
    };
  }
}

export default function App() {
  // --- STATE ---
  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return sessionStorage.getItem('maruti_teli_auth') === 'true';
  });

  const [username, setUsername] = useState('marutiteli');
  const [password, setPassword] = useState('admin123');
  const [showPassword, setShowPassword] = useState(false);

  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard', 'clients', 'fssai', 'expiring', 'payments', 'whatsapp-log'

  const [clients, setClients] = useState([]);
  const [fssaiRecords, setFssaiRecords] = useState([]);
  const [whatsappLogs, setWhatsappLogs] = useState([]);
  const [licenceModules, setLicenceModules] = useState([]);
  const [licenceDashboard, setLicenceDashboard] = useState(null);
  const [allLicenceRecords, setAllLicenceRecords] = useState([]);
  const [recycleBin, setRecycleBin] = useState([]);
  const [recycleBinQuery, setRecycleBinQuery] = useState('');
  const [pendingPermanentDelete, setPendingPermanentDelete] = useState(null);
  const [clientListQuery, setClientListQuery] = useState('');
  const [clientGroupFilter, setClientGroupFilter] = useState('ALL');

  const [showPasswordsMap, setShowPasswordsMap] = useState({});

  const [searchQuery, setSearchQuery] = useState('');
  const [globalRegisterResults, setGlobalRegisterResults] = useState([]);
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [isNewMenuOpen, setIsNewMenuOpen] = useState(false);

  const [isFssaiModalOpen, setIsFssaiModalOpen] = useState(false);
  const [editingFssai, setEditingFssai] = useState(null);

  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const [isApiLoading, setIsApiLoading] = useState(false);
  const importInputRef = useRef(null);

  useEffect(() => subscribeToApiLoading(setIsApiLoading), []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let isCurrent = true;

    // WhatsApp activity is optional and must not block the dashboard or licence register.
    Promise.all([api.getClients(), api.getFssaiRecords()])
      .then(([clientData, fssaiData]) => {
        if (!isCurrent) return;
        setClients(clientData);
        setFssaiRecords(fssaiData);
        setWhatsappLogs([]);
      })
      .catch((error) => {
        if (isCurrent) {
          setToast({ message: `Could not load saved records: ${error.message}`, type: 'error' });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let isCurrent = true;
    const loadAllRecords = async (modules) => {
      try {
        return await api.getAllLicenceRecords();
      } catch {
        const activeModules = modules.filter(m => m.recordCount > 0);
        const perModule = await Promise.all(
          activeModules.map(m =>
            api.getFormRecords(m.key, { limit: 200 })
              .then(res => (res.data || []).map(r => ({ ...r, moduleKey: m.key, moduleName: m.name, group: m.group })))
              .catch(() => [])
          )
        );
        return perModule.flat();
      }
    };
    Promise.all([api.getForms(), api.getLicenceDashboard(), api.getRecycleBin().catch(() => [])])
      .then(async ([modules, dashboard, deletedItems]) => {
        if (!isCurrent) return;
        setLicenceModules(modules);
        setLicenceDashboard(dashboard);
        setRecycleBin(Array.isArray(deletedItems) ? deletedItems : []);
        const allRecords = await loadAllRecords(modules);
        if (isCurrent) setAllLicenceRecords(allRecords);
      })
      .catch(error => {
        if (isCurrent) setToast({ message: `Could not load licence register: ${error.message}`, type: 'error' });
      });
    return () => { isCurrent = false; };
  }, [isAuthenticated, activeTab === 'clients' || activeTab === 'recycle-bin']);

  useEffect(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!isAuthenticated || !query) { setGlobalRegisterResults([]); return undefined; }

    const localMatches = [
      ...allLicenceRecords
        .filter(record => Object.values(record.values || {}).some(val => String(val || '').toLowerCase().includes(query)))
        .map(record => ({
          recordId: record.recordId,
          values: record.values,
          moduleKey: record.moduleKey,
          moduleName: record.moduleName,
          group: record.group
        })),
      ...fssaiRecords
        .filter(record => Object.values(record || {}).some(val => String(val || '').toLowerCase().includes(query)))
        .map(record => ({
          recordId: `fssai-${record.id}`,
          values: { 'FIRM NAME': record.firmName, 'APPLICANT NAME': record.licenseNoUserId, 'MOBILE NO.': record.mobNo },
          moduleKey: 'fssai',
          moduleName: 'FSSAI CERTIFICATES',
          group: 'A'
        }))
    ].slice(0, 30);

    setGlobalRegisterResults(localMatches);

    let isCurrent = true;
    const timer = setTimeout(() => {
      api.globalSearch(searchQuery.trim())
        .then(remoteResults => {
          if (!isCurrent || !Array.isArray(remoteResults)) return;
          setGlobalRegisterResults(current => {
            const seen = new Set(current.map(item => item.recordId));
            const merged = [...current];
            remoteResults.forEach(item => {
              if (!seen.has(item.recordId)) {
                seen.add(item.recordId);
                merged.push(item);
              }
            });
            return merged.slice(0, 30);
          });
        })
        .catch(() => {});
    }, 250);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [isAuthenticated, searchQuery, allLicenceRecords, fssaiRecords]);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  };

  // --- AUTH HANDLERS ---
  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const result = await api.login({ username: username.trim(), password: password.trim() });
      if (!result.success) throw new Error(result.message || 'Invalid credentials');
      sessionStorage.setItem('maruti_teli_auth', 'true');
      setIsAuthenticated(true);
      showToast('Successfully logged in to Maruti Teli & Associates Portal', 'success');
    } catch (error) {
      showToast(error.message || 'Please enter valid credentials', 'error');
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem('maruti_teli_auth');
    setIsAuthenticated(false);
  };

  // --- CLIENT CRUD ---
  const handleSaveClient = async (clientData) => {
    try {
      const savedClient = await api.saveClient(clientData);
      setClients(current => clientData.id
        ? current.map(client => client.id === savedClient.id ? savedClient : client)
        : [savedClient, ...current]);
      showToast(clientData.id ? 'Client record updated successfully' : 'New client added successfully', 'success');
    } catch (error) {
      showToast(`Could not save client: ${error.message}`, 'error');
      return;
    }
    setIsModalOpen(false);
    setEditingClient(null);
  };

  const refreshRecycleBin = useCallback(async () => {
    try {
      const items = await api.getRecycleBin();
      setRecycleBin(Array.isArray(items) ? items : []);
    } catch {
      // Keep existing Recycle Bin state if refresh fails temporarily.
    }
  }, []);

  const refreshActiveRecords = useCallback(async () => {
    try {
      const [clientData, fssaiData, modules, dashboard, deletedItems] = await Promise.all([
        api.getClients(),
        api.getFssaiRecords(),
        api.getForms(),
        api.getLicenceDashboard(),
        api.getRecycleBin().catch(() => [])
      ]);
      setClients(clientData);
      setFssaiRecords(fssaiData);
      setLicenceModules(modules);
      setLicenceDashboard(dashboard);
      setRecycleBin(Array.isArray(deletedItems) ? deletedItems : []);
      try {
        const allRecords = await api.getAllLicenceRecords();
        setAllLicenceRecords(allRecords);
      } catch {
        // Ignore if /all-records is unavailable.
      }
    } catch (error) {
      showToast(`Could not refresh records: ${error.message}`, 'error');
    }
  }, []);

  const handleRestoreFromBin = async (item) => {
    try {
      await api.restoreDeletedRecord(item.entityType, item.id);
      await refreshActiveRecords();
      showToast(`${item.title} restored to active list`, 'success');
    } catch (error) {
      showToast(`Could not restore record: ${error.message}`, 'error');
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!pendingPermanentDelete) return;
    const item = pendingPermanentDelete;
    setPendingPermanentDelete(null);
    try {
      await api.permanentDeleteRecord(item.entityType, item.id);
      setRecycleBin(current => current.filter(entry => !(entry.entityType === item.entityType && entry.id === item.id)));
      showToast(`${item.title} permanently deleted`, 'info');
    } catch (error) {
      showToast(`Could not permanently delete record: ${error.message}`, 'error');
    }
  };

  const handleDeleteClient = async (id) => {
    if (window.confirm('Move this client record to the Recycle Bin?')) {
      try {
        await api.deleteClient(id);
        setClients(current => current.filter(client => client.id !== id));
        await refreshRecycleBin();
        showToast('Client record moved to Recycle Bin', 'info');
      } catch (error) {
        showToast(`Could not delete client: ${error.message}`, 'error');
      }
    }
  };

  const handleTogglePaymentStatus = async (id) => {
    const client = clients.find(record => record.id === id);
    if (!client) return;
    const paymentStatus = client.paymentStatus === 'Pending'
      ? 'Partial'
      : client.paymentStatus === 'Partial' ? 'Paid' : 'Pending';
    try {
      const savedClient = await api.saveClient({ ...client, paymentStatus });
      setClients(current => current.map(record => record.id === id ? savedClient : record));
    } catch (error) {
      showToast(`Could not update payment status: ${error.message}`, 'error');
    }
  };

  // --- FSSAI CRUD ---
  const handleSaveFssai = async (fssaiData) => {
    try {
      const savedRecord = await api.saveFssaiRecord(fssaiData);
      setFssaiRecords(current => fssaiData.id
        ? current.map(record => record.id === savedRecord.id ? savedRecord : record)
        : [savedRecord, ...current]);
      showToast(fssaiData.id ? 'FSSAI record updated successfully' : 'New FSSAI record added successfully', 'success');
    } catch (error) {
      showToast(`Could not save FSSAI record: ${error.message}`, 'error');
      return;
    }
    setIsFssaiModalOpen(false);
    setEditingFssai(null);
  };

  const handleDeleteFssai = async (id) => {
    if (window.confirm('Move this FSSAI record to the Recycle Bin?')) {
      try {
        await api.deleteFssaiRecord(id);
        setFssaiRecords(current => current.filter(record => record.id !== id));
        await refreshRecycleBin();
        showToast('FSSAI record moved to Recycle Bin', 'info');
      } catch (error) {
        showToast(`Could not delete FSSAI record: ${error.message}`, 'error');
      }
    }
  };

  const toggleFssaiPassword = (id) => {
    setShowPasswordsMap(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // --- WHATSAPP DISPATCH LOGIC ---
  const sendWhatsAppReminder = async (client) => {
    try {
      const result = await api.sendWhatsappReminder(client.id);
      setWhatsappLogs(current => [result.log, ...current]);
      showToast(`WhatsApp reminder sent to ${client.name}.`, 'success');
    } catch (error) {
      showToast(`Could not send WhatsApp reminder: ${error.message}`, 'error');
    }
  };

  const handleBatchTriggerReminders = () => {
    const urgentClients = clients.filter(c => {
      if (c.paymentStatus === 'Paid') return false;
      const status = calculateDueStatus(c.dueDate, c.paymentStatus);
      return ['OVERDUE', 'EXTREMELY_URGENT', 'URGENT', 'WARNING', 'EARLY'].includes(status.category);
    });

    if (urgentClients.length === 0) {
      showToast('No urgent reminders required at this time.', 'info');
      return;
    }

    sendWhatsAppReminder(urgentClients[0]);
    showToast(`Triggered WhatsApp notice for ${urgentClients[0].name}. (${urgentClients.length - 1} remaining)`, 'success');
  };

  const exportToExcel = () => {
    const headers = CLIENT_COLUMNS.map(([, label]) => label);
    const rows = clients.map(client => Object.fromEntries(CLIENT_COLUMNS.map(([key, label]) => [label, client[key] || ''])));
    const worksheet = buildExcelSheet('Client Records', headers, rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Client Records');
    XLSX.writeFile(workbook, `Maruti_Teli_Client_Records_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('Client records exported to Excel', 'success');
  };

  const handleExcelImport = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '', raw: false });
      const imported = rows.map(row => {
        const record = Object.fromEntries(CLIENT_COLUMNS.map(([key, label]) => [key, String(row[label] ?? '').trim()]));
        return { ...record, name: record.applicantName, phone: record.mobileNo, pangst: record.gstNo || record.panNo, dueDate: record.renewalDate || record.validUptoDate || record.bgExpiryDate || record.issueDate || '', service: 'Registration', paymentStatus: 'Pending', amount: 0 };
      }).filter(record => record.applicantName && record.firmName && record.address && record.mobileNo);
      if (!imported.length) throw new Error('No valid rows found. Applicant Name, Firm Name, Address, and Mobile No. are required.');
      const saved = [];
      for (const record of imported) saved.push(await api.saveClient(record));
      setClients(current => [...saved, ...current]);
      showToast(`${saved.length} client record${saved.length === 1 ? '' : 's'} imported successfully`, 'success');
    } catch (error) {
      showToast(`Could not import Excel file: ${error.message}`, 'error');
    }
  };

  // --- MEMOIZED CALCULATIONS ---
  const dashboardItems = useMemo(() => {
    const getRecordDate = (values = {}) =>
      Object.entries(values).find(([k]) => /VALID DATE|VALIDITY|BG EXPIRY/i.test(k))?.[1] ||
      Object.entries(values).find(([k]) => /RENEWAL|ISSUE DATE|DATE/i.test(k))?.[1] ||
      '';

    return [
      ...clients.map(c => ({
        id: `client-${c.id}`,
        sourceType: 'client',
        raw: c,
        name: c.firmName || c.name || c.applicantName || '—',
        applicant: c.applicantName || c.name || '—',
        pangst: c.pangst || c.gstNo || c.panNo || 'N/A',
        phone: c.mobileNo || c.phone || '—',
        email: c.emailId || c.email || '',
        service: c.service || c.serviceType || 'Client Directory',
        dueDate: formatToDDMMYYYY(c.dueDate || c.validUptoDate || c.renewalDate || ''),
        amount: Number(c.amount) || 0,
        paymentStatus: c.paymentStatus || 'Pending'
      })),
      ...fssaiRecords.map(r => ({
        id: `fssai-${r.id}`,
        sourceType: 'fssai',
        moduleKey: 'fssai',
        name: r.firmName || '—',
        applicant: r.applicantName || r.licenseNoUserId || 'FSSAI Certificate',
        pangst: r.registrationType || 'FSSAI',
        phone: r.mobNo || '—',
        email: r.emailId || '',
        service: 'Group A · FSSAI CERTIFICATES',
        dueDate: formatToDDMMYYYY(r.validDate || r.validUpto || r.renewalDate || ''),
        amount: 0,
        paymentStatus: 'Pending'
      })),
      ...allLicenceRecords.map(r => {
        const v = r.values || {};
        return {
          id: `record-${r.recordId}`,
          sourceType: 'module',
          moduleKey: r.moduleKey,
          name: v['FIRM NAME'] || v['APPLICANT NAME'] || Object.values(v).find(Boolean) || '—',
          applicant: v['APPLICANT NAME'] || '—',
          pangst: v['GST NUMBER'] || v['UDYAM NO.'] || v['BG NO.'] || v['REGISTRATION TYPE'] || `Group ${r.group}`,
          phone: v['MOBILE NO.'] || '—',
          email: v['EMAIL ID'] || '',
          service: `Group ${r.group} · ${r.moduleName}`,
          dueDate: formatToDDMMYYYY(getRecordDate(v)),
          amount: Number(v['AMOUNT'] || v['BG AMOUNT'] || 0) || 0,
          paymentStatus: 'Pending'
        };
      })
    ];
  }, [clients, fssaiRecords, allLicenceRecords]);

  const stats = useMemo(() => {
    let total = dashboardItems.length;
    let overdue = 0;
    let urgent = 0;
    let dueSoon = 0;
    let pendingAmt = 0;
    let pendingCount = 0;

    dashboardItems.forEach(item => {
      const status = calculateDueStatus(item.dueDate, item.paymentStatus);
      if (item.paymentStatus !== 'Paid') {
        if (item.sourceType === 'client') {
          pendingAmt += Number(item.amount) || 0;
          if (item.amount > 0) pendingCount++;
        }
        if (status.category === 'OVERDUE') overdue++;
        else if (status.category === 'EXTREMELY_URGENT' || status.category === 'URGENT') urgent++;
        else if (status.category === 'WARNING' || status.category === 'EARLY') dueSoon++;
      }
    });

    return { total, overdue, urgent, dueSoon, pendingAmt, pendingCount };
  }, [dashboardItems]);

  const filteredClients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return dashboardItems.filter(item => {
      const searchableValues = [item.name, item.applicant, item.pangst, item.phone, item.email, item.service];
      const matchesSearch = !query || searchableValues.some(value => String(value || '').toLowerCase().includes(query));

      if (!matchesSearch) return false;
      if (serviceFilter !== 'ALL' && item.service !== serviceFilter) return false;

      const status = calculateDueStatus(item.dueDate, item.paymentStatus);
      if (urgencyFilter === 'OVERDUE' && status.category !== 'OVERDUE') return false;
      if (urgencyFilter === 'EXTREMELY_URGENT' && status.category !== 'EXTREMELY_URGENT') return false;
      if (urgencyFilter === 'URGENT' && !['OVERDUE', 'EXTREMELY_URGENT', 'URGENT'].includes(status.category)) return false;
      if (urgencyFilter === 'WARNING' && !['WARNING', 'EARLY'].includes(status.category)) return false;
      if (urgencyFilter === 'EARLY' && status.category !== 'EARLY') return false;
      if (urgencyFilter === 'PAID' && item.paymentStatus !== 'Paid') return false;

      return true;
    }).sort((a, b) => {
      const sa = calculateDueStatus(a.dueDate, a.paymentStatus);
      const sb = calculateDueStatus(b.dueDate, b.paymentStatus);
      return sa.daysDiff - sb.daysDiff;
    });
  }, [dashboardItems, searchQuery, serviceFilter, urgencyFilter]);

  const pageTitle = {
    dashboard: 'Dashboard overview',
    clients: 'Client directory',
    fssai: 'FSSAI certificates',
    expiring: 'Urgent & due soon',
    payments: 'Payment tracker',
    'whatsapp-log': 'WhatsApp activity',
    'recycle-bin': 'Recycle Bin'
  }[activeTab] || licenceModules.find(module => activeTab === `module:${module.key}`)?.name || 'Licence register';


  // ================= 1. LOGIN SCREEN =================
  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-950 p-4 font-sans text-slate-800">
        {isApiLoading && (
          <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/20 backdrop-blur-[1px]" aria-live="polite" aria-label="Loading">
            <LoaderCircle className="h-6 w-6 animate-spin text-amber-400" />
          </div>
        )}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,_rgba(245,158,11,0.19),transparent_34%),radial-gradient(circle_at_bottom_right,_rgba(79,70,229,0.22),transparent_38%)]" />
        <img src={heroImage} alt="" className="absolute -left-20 bottom-[-6rem] w-[26rem] rotate-[-18deg] opacity-15 blur-[1px]" />
        <img src={heroImage} alt="" className="absolute -right-24 -top-20 w-[25rem] rotate-[154deg] opacity-10 blur-[1px]" />

        <div className="relative grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-white/20 bg-white shadow-2xl shadow-slate-950/50 md:grid-cols-[1.08fr_0.92fr]">
          <section className="relative hidden min-h-[34rem] overflow-hidden bg-slate-900 p-10 text-white md:flex md:flex-col md:justify-between">
            <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(15,23,42,0.96),rgba(30,41,59,0.76)),radial-gradient(circle_at_75%_22%,rgba(245,158,11,0.32),transparent_28%)]" />
            <img src={heroImage} alt="Abstract financial data layers" className="absolute right-[-3.5rem] top-16 w-[23rem] rotate-[-10deg] opacity-70" />
            <div className="relative">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-300 text-xl font-black text-slate-950 shadow-lg shadow-amber-500/20">MT</div>
                <div>
                  <p className="text-sm font-black tracking-wide">MARUTI TELI</p>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">& Associates</p>
                </div>
              </div>
            </div>
            <div className="relative max-w-sm">
              <span className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300">Client Management Portal</span>
              <h1 className="text-4xl font-black leading-tight tracking-tight">Clarity for every compliance deadline.</h1>
              <p className="mt-4 text-sm leading-6 text-slate-300">Keep client records, due dates, filings and communication in one secure workspace.</p>
            </div>
            <p className="relative text-[11px] font-medium text-slate-400">Professional tax, compliance & advisory services</p>
          </section>

          <section className="bg-white">
          <div className="border-b border-slate-100 bg-white p-7 text-center md:text-left">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-300 text-2xl font-black text-slate-950 shadow-lg shadow-amber-500/20 md:hidden">
              MT
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-600">Secure access</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-900">Welcome back</h2>
            <p className="mt-1 text-xs text-slate-500">Sign in to manage your client compliance records.</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5 p-7 sm:p-8">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">User ID / Registration</label>
              <div className="relative">
                <User className="absolute left-3 top-3 text-slate-400 w-4 h-4" />
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 text-slate-400 w-4 h-4" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 text-xs font-semibold text-white shadow-lg shadow-slate-900/20 transition duration-200 hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 flex items-center justify-center gap-2"
            >
              <span>Sign In to Dashboard</span>
              <ChevronRight className="w-4 h-4 text-amber-400" />
            </button>

            <div className="border-t border-slate-100 pt-4 text-center">
              <p className="text-[11px] text-slate-500">
                Protected access for authorised staff
              </p>
            </div>
          </form>
          </section>
        </div>
      </div>
    );
  }


  // ================= 2. MAIN DASHBOARD APPLICATION =================
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans text-slate-800">

      {isApiLoading && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/10 backdrop-blur-[1px]" aria-live="polite" aria-label="Loading">
          <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
            <LoaderCircle className="h-4 w-4 animate-spin text-amber-400" />
            Loading…
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="alert"
          className={`fixed top-5 right-5 z-[100] flex max-w-sm items-center gap-2.5 rounded-xl border px-4 py-3 text-xs font-semibold text-white shadow-2xl ${
            toast.type === 'error'
              ? 'border-red-500/60 bg-red-950/95'
              : toast.type === 'success'
              ? 'border-emerald-500/60 bg-emerald-950/95'
              : 'border-slate-700 bg-slate-900/95'
          }`}
        >
          <BellRing className={`h-4 w-4 shrink-0 ${toast.type === 'error' ? 'text-red-400' : toast.type === 'success' ? 'text-emerald-400' : 'text-amber-400'}`} />
          <span className="leading-relaxed">{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="ml-1 rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* SIDEBAR NAVIGATION */}
      <aside className="w-full md:sticky md:top-0 md:h-screen md:w-64 bg-slate-950 text-slate-300 flex-shrink-0 border-r border-slate-800 flex flex-col shadow-2xl shadow-slate-950/10">
        <div className="p-5 border-b border-slate-800 flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-amber-500 to-amber-300 text-slate-950 font-black rounded-xl flex items-center justify-center text-xl shadow-lg shadow-amber-500/20">
            MT
          </div>
          <div>
            <h1 className="font-bold text-white text-base leading-none">MARUTI TELI</h1>
            <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider">& Associates</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-4 space-y-1 text-xs font-medium">
          <button
            onClick={() => setActiveTab('dashboard')}
            className={`w-full px-5 py-3 flex items-center gap-3 text-left transition ${activeTab === 'dashboard' ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <Clock className="w-4 h-4" />
            <span>Dashboard Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('clients')}
            className={`w-full px-5 py-3 flex items-center gap-3 text-left transition ${activeTab === 'clients' ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <Users className="w-4 h-4" />
            <span>All Client Records</span>
          </button>

          {['A', 'B', 'C', 'Custom'].map(group => (
            <div key={group} className="pt-2">
              <p className={`mx-3 mb-1 rounded-lg px-3 py-2 text-[9px] font-bold uppercase tracking-[.16em] ${group === 'A' ? 'bg-indigo-100 text-indigo-800' : group === 'B' ? 'bg-emerald-100 text-emerald-800' : group === 'C' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>{group === 'A' ? 'Group A • Licences & Claims' : group === 'B' ? 'Group B • Subsidies & Work' : group === 'C' ? 'Group C • Pending Work' : 'Custom forms'}</p>
              {licenceModules.filter(module => module.group === group).map(module => (
                <button key={module.key} onClick={() => setActiveTab(module.key === 'fssai' ? 'fssai' : `module:${module.key}`)} className={`w-full px-5 py-2 flex items-center justify-between text-left transition ${(module.key === 'fssai' ? activeTab === 'fssai' : activeTab === `module:${module.key}`) ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
                  <span className="truncate">{module.name}</span><span className="ml-2 rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-mono">{module.key === 'fssai' ? module.recordCount + fssaiRecords.length : module.recordCount}</span>
                </button>
              ))}
            </div>
          ))}

          <button
            onClick={() => setActiveTab('expiring')}
            className={`w-full px-5 py-3 flex items-center justify-between text-left transition ${activeTab === 'expiring' ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <div className="flex items-center gap-3">
              <ShieldAlert className="w-4 h-4 text-amber-400" />
              <span>Urgent & Due Soon</span>
            </div>
            <span className="bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded-full text-[10px]">
              {stats.overdue + stats.urgent + stats.dueSoon}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`w-full px-5 py-3 flex items-center gap-3 text-left transition ${activeTab === 'payments' ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <IndianRupee className="w-4 h-4 text-emerald-400" />
            <span>Payment Tracker</span>
          </button>

          <button
            onClick={() => setActiveTab('whatsapp-log')}
            className={`w-full px-5 py-3 flex items-center justify-between text-left transition ${activeTab === 'whatsapp-log' ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <div className="flex items-center gap-3">
              <MessageSquare className="w-4 h-4 text-emerald-400" />
              <span>WhatsApp Log</span>
            </div>
            <span className="bg-slate-800 text-slate-400 font-mono px-2 py-0.5 rounded-full text-[10px]">
              {whatsappLogs.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('recycle-bin')}
            className={`w-full px-5 py-3 flex items-center justify-between text-left transition ${activeTab === 'recycle-bin' ? 'bg-slate-800 text-amber-400 border-l-4 border-amber-400 font-bold' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
          >
            <div className="flex items-center gap-3">
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span>Recycle Bin</span>
            </div>
            <span className="bg-rose-500/20 text-rose-300 font-mono px-2 py-0.5 rounded-full text-[10px]">
              {recycleBin.length}
            </span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-[11px] font-medium">System Online</span>
          </div>
          <button onClick={handleLogout} className="p-1 hover:text-white" title="Sign Out">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* TOP BAR */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 shadow-sm backdrop-blur-md sm:px-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-600">Maruti Teli & Associates</p>
            <div className="mt-0.5 flex items-center gap-2">
              <h2 className="text-base font-black tracking-tight text-slate-900 sm:text-lg">{pageTitle}</h2>
              <span className="hidden h-1.5 w-1.5 rounded-full bg-emerald-500 sm:inline-block" />
              <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">System live</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-500 lg:flex">
              <Calendar className="w-3.5 h-3.5 text-amber-600" />
              <span>{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
            <button
              onClick={handleBatchTriggerReminders}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-2 transition shadow-sm"
              title="Auto trigger WhatsApp alerts for due clients"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Trigger Reminders</span>
            </button>

            {!activeTab.startsWith('module:') && activeTab !== 'fssai' && activeTab !== 'recycle-bin' && (
              <>
                <input ref={importInputRef} type="file" accept=".xlsx,.xls" onChange={handleExcelImport} className="hidden" />
                <button
                  onClick={() => importInputRef.current?.click()}
                  className="bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold px-3 py-2 rounded-xl border border-amber-200 flex items-center gap-1.5 transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Import Excel</span>
                </button>
                <button
                  onClick={exportToExcel}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3 py-2 rounded-xl border border-slate-300 flex items-center gap-1.5 transition"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Export Excel</span>
                </button>

                <button
                  onClick={() => { setEditingClient(null); setIsModalOpen(true); }}
                  className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span>Add Client</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* BODY VIEWS */}
        <main className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6 lg:p-8">

          {activeTab.startsWith('module:') && <DynamicModuleView moduleKey={activeTab.slice(7)} onRefreshModules={refreshActiveRecords} onNavigate={setActiveTab} notify={showToast} />}

          {/* VIEW 1: DASHBOARD OVERVIEW */}
          {activeTab === 'dashboard' && (
            <div className="space-y-6">
              <section className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-6 text-white shadow-xl shadow-slate-900/10 sm:px-8">
                <div className="absolute -right-10 -top-12 h-48 w-48 rounded-full bg-amber-400/20 blur-3xl" />
                <div className="absolute bottom-0 right-24 h-28 w-28 rounded-full bg-indigo-500/20 blur-2xl" />
                <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400">Compliance command centre</p>
                    <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Stay ahead of every client deadline.</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Monitor {licenceDashboard?.total || 0} live licence records, critical filings, pending payments and client communication from one professional workspace.</p>
                  </div>
                  <button onClick={() => setIsNewMenuOpen(true)} className="relative inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-300">
                    <Plus className="h-4 w-4" /> Add new
                  </button>
                </div>
              </section>

              {/* KPI CARDS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Active Clients</p>
                    <h3 className="text-2xl font-black text-slate-900 mt-1">{stats.total}</h3>
                    <p className="text-[11px] text-slate-500 mt-1">Compliance Records</p>
                  </div>
                  <div className="w-11 h-11 bg-slate-100 text-slate-900 rounded-2xl flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between border-l-4 border-l-yellow-500 transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Expiring (15d - 30d)</p>
                    <h3 className="text-2xl font-black text-yellow-600 mt-1">{stats.dueSoon}</h3>
                    <p className="text-[11px] text-slate-500 mt-1">Advance Notices</p>
                  </div>
                  <div className="w-11 h-11 bg-yellow-50 text-yellow-600 rounded-2xl flex items-center justify-center">
                    <Clock className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between border-l-4 border-l-red-500 transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Urgent & Overdue</p>
                    <h3 className="text-2xl font-black text-red-600 mt-1">{stats.overdue + stats.urgent}</h3>
                    <p className="text-[11px] text-red-500 font-bold mt-1">Action Required</p>
                  </div>
                  <div className="w-11 h-11 bg-red-50 text-red-600 rounded-2xl flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between border-l-4 border-l-emerald-500 transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
                  <div>
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Dues</p>
                    <h3 className="text-2xl font-black text-slate-900 mt-1">₹{stats.pendingAmt.toLocaleString('en-IN')}</h3>
                    <p className="text-[11px] text-slate-500 mt-1">{stats.pendingCount} unpaid invoices</p>
                  </div>
                  <div className="w-11 h-11 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center">
                    <IndianRupee className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* COLOR MATRIX LEGEND BAR */}
              <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-amber-400 font-bold uppercase text-[10px] tracking-wider">Compliance Urgency Matrix:</span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/30 text-[11px] flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-red-500"></span> 🔴 Overdue (&lt;0d)
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30 text-[11px] flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-orange-500"></span> 🟠 2 Days
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-400"></span> 🟡 1 Week
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 text-[11px] flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-yellow-400"></span> 🟡 15 Days
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[11px] flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-blue-400"></span> 🔵 1 Month
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-400"></span> 🟢 Settled / Paid
                  </span>
                </div>
              </div>

              {/* TABLE CONTAINER */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Global search: client, firm, mobile, PAN/GST, email..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={serviceFilter}
                      onChange={(e) => setServiceFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    >
                      <option value="ALL">All Registers &amp; Services</option>
                      {Array.from(new Set(dashboardItems.map(item => item.service))).sort().map(srv => (
                        <option key={srv} value={srv}>{srv}</option>
                      ))}
                    </select>

                    <select
                      value={urgencyFilter}
                      onChange={(e) => setUrgencyFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    >
                      <option value="ALL">All Urgency</option>
                      <option value="OVERDUE">🔴 Overdue (&lt;0d)</option>
                      <option value="EXTREMELY_URGENT">🟠 2 Days</option>
                      <option value="URGENT">🟡 Urgent &amp; Overdue (≤7d)</option>
                      <option value="WARNING">🟡 Expiring (15d - 30d)</option>
                      <option value="EARLY">🔵 1 Month</option>
                      <option value="PAID">🟢 Settled / Paid</option>
                    </select>
                  </div>
                </div>

                {searchQuery.trim() ? (
                  <div className="border-t border-indigo-100 bg-indigo-50/60 px-4 py-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">Group A, B &amp; C register matches ({globalRegisterResults.length})</p>
                      <button onClick={() => setSearchQuery('')} className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900">Clear global search</button>
                    </div>
                    {globalRegisterResults.length ? (
                      <div className="flex flex-wrap gap-2">
                        {globalRegisterResults.map(result => (
                          <button key={result.recordId} onClick={() => setActiveTab(result.moduleKey === 'fssai' ? 'fssai' : `module:${result.moduleKey}`)} className="max-w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-left text-xs text-slate-700 shadow-sm hover:border-indigo-400">
                            <span className="font-bold text-indigo-700">Group {result.group} · {result.moduleName}</span>
                            <span className="ml-2 text-slate-600">{result.values?.['FIRM NAME'] || result.values?.['APPLICANT NAME'] || Object.values(result.values || {}).find(Boolean) || 'Matching record'}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No matching records in Group A, B, or C.</p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-600">
                      <span><strong className="text-slate-900">{filteredClients.length}</strong> of {dashboardItems.length} total records shown</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                            <th className="py-3 px-4">Client / Firm &amp; Contact</th>
                            <th className="py-3 px-4">Register / Service</th>
                            <th className="py-3 px-4">Valid / Due Date &amp; Urgency</th>
                            <th className="py-3 px-4 text-center">WhatsApp Alert</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {filteredClients.map(item => {
                            const status = calculateDueStatus(item.dueDate, item.paymentStatus);
                            return (
                              <tr key={item.id} className={`transition ${status.rowClass}`}>
                                <td className="py-3 px-4">
                                  <div className="font-bold text-slate-900">{item.name}</div>
                                  <div className="text-[10px] text-slate-500 flex items-center gap-2 mt-0.5">
                                    <span>{item.applicant}</span>
                                    <span>•</span>
                                    <span>{item.phone}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <span className="px-2.5 py-1 bg-slate-100 text-slate-700 font-semibold rounded-lg text-[11px] border border-slate-200">
                                    {item.service}
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-slate-800">{item.dueDate || '—'}</div>
                                  <span className={`inline-block mt-0.5 px-2 py-0.5 text-[10px] rounded-full border ${status.bgBadge}`}>
                                    {status.label}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-center">
                                  {item.sourceType === 'client' ? (
                                    <button
                                      onClick={() => sendWhatsAppReminder(item.raw)}
                                      className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" />
                                      <span>Send Alert</span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">—</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-right space-x-1">
                                  {item.sourceType === 'client' ? (
                                    <>
                                      <button onClick={() => { setEditingClient(item.raw); setIsModalOpen(true); }} className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200 rounded-lg">
                                        <Edit className="w-3.5 h-3.5" />
                                      </button>
                                      <button onClick={() => handleDeleteClient(item.raw.id)} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-200 rounded-lg">
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      onClick={() => setActiveTab(item.moduleKey === 'fssai' ? 'fssai' : `module:${item.moduleKey}`)}
                                      className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200"
                                    >
                                      Open
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                          {!filteredClients.length && <tr><td colSpan="5" className="px-4 py-10 text-center text-sm text-slate-500">No records found.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: ALL CLIENTS LIST */}
          {activeTab === 'clients' && (() => {
            const unifiedClients = [
              ...clients.map(c => ({
                id: `client-${c.id}`,
                group: 'Other',
                firmName: c.firmName || c.name || '—',
                applicantName: c.applicantName || c.name || '—',
                category: c.service || c.serviceType || 'Client Directory',
                mobile: c.mobileNo || c.phone || '—',
                email: c.emailId || c.email || '—',
                status: c.paymentStatus || 'Active',
                date: c.dueDate || '—',
                sourceType: 'client',
                raw: c
              })),
              ...fssaiRecords.map(r => ({
                id: `fssai-${r.id}`,
                group: 'A',
                firmName: r.firmName || '—',
                applicantName: r.applicantName || r.licenseNoUserId || 'FSSAI Certificate',
                category: 'Group A · FSSAI CERTIFICATES',
                mobile: r.mobNo || '—',
                email: r.emailId || '—',
                status: r.validDate || r.validUpto ? 'Active' : 'Recorded',
                date: formatToDDMMYYYY(r.validDate || r.validUpto || r.renewalDate || r.issueDate || ''),
                sourceType: 'fssai',
                moduleKey: 'fssai'
              })),
              ...allLicenceRecords.map(r => {
                const v = r.values || {};
                return {
                  id: `record-${r.recordId}`,
                  group: r.group || 'Other',
                  firmName: v['FIRM NAME'] || v['APPLICANT NAME'] || Object.values(v).find(Boolean) || '—',
                  applicantName: v['APPLICANT NAME'] || '—',
                  category: `Group ${r.group} · ${r.moduleName}`,
                  mobile: v['MOBILE NO.'] || '—',
                  email: v['EMAIL ID'] || '—',
                  status: r.computedStatus || 'ACTIVE',
                  date: formatToDDMMYYYY(v['VALID DATE'] || v['VALIDITY'] || v['ISSUE DATE'] || v['DATE'] || ''),
                  sourceType: 'module',
                  moduleKey: r.moduleKey
                };
              })
            ].map(item => ({
              ...item,
              urgency: calculateDueStatus(item.date, item.sourceType === 'client' ? item.raw?.paymentStatus : 'Pending')
            })).sort((a, b) => a.urgency.daysDiff - b.urgency.daysDiff);
            const q = clientListQuery.trim().toLowerCase();
            const visibleClients = unifiedClients.filter(item => {
              if (clientGroupFilter !== 'ALL' && item.group !== clientGroupFilter) return false;
              if (!q) return true;
              return [item.firmName, item.applicantName, item.category, item.mobile, item.email, item.status]
                .some(val => String(val).toLowerCase().includes(q));
            });

            return (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">All Client Records (Group A, B &amp; C)</h2>
                    <p className="text-xs text-slate-500">{visibleClients.length} record{visibleClients.length === 1 ? '' : 's'} displayed</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 text-[11px] font-semibold">
                      {[
                        { key: 'ALL', label: 'All' },
                        { key: 'A', label: 'Group A' },
                        { key: 'B', label: 'Group B' },
                        { key: 'C', label: 'Group C' }
                      ].map(tab => (
                        <button
                          key={tab.key}
                          onClick={() => setClientGroupFilter(tab.key)}
                          className={`rounded-lg px-2.5 py-1 transition ${clientGroupFilter === tab.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4" />
                      <input
                        type="text"
                        placeholder="Filter client list..."
                        value={clientListQuery}
                        onChange={(e) => setClientListQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                          <th className="py-3 px-4">Firm / Client Name</th>
                          <th className="py-3 px-4">Applicant</th>
                          <th className="py-3 px-4">Register / Service</th>
                          <th className="py-3 px-4">Contact</th>
                          <th className="py-3 px-4">Status / Date</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {visibleClients.map(item => (
                          <tr key={item.id} className={`transition ${item.urgency.rowClass}`}>
                            <td className="py-3 px-4 font-bold text-slate-900">{item.firmName}</td>
                            <td className="py-3 px-4 text-slate-700">{item.applicantName}</td>
                            <td className="py-3 px-4">
                              <span className="px-2.5 py-1 bg-slate-100 text-slate-700 font-semibold rounded-lg text-[11px] border border-slate-200">
                                {item.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              <div>{item.mobile}</div>
                              {item.email !== '—' && <div className="text-[11px] text-slate-400">{item.email}</div>}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`inline-block px-2 py-0.5 text-[10px] rounded-full border ${item.urgency.bgBadge}`}>
                                {item.urgency.label}
                              </span>
                              {item.date && item.date !== '—' && <div className="text-[11px] text-slate-500 mt-0.5">{item.date}</div>}
                            </td>
                            <td className="py-3 px-4 text-right space-x-1">
                              {item.sourceType === 'client' ? (
                                <>
                                  <button onClick={() => sendWhatsAppReminder(item.raw)} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg" title="Send WhatsApp Reminder">
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => { setEditingClient(item.raw); setIsModalOpen(true); }} className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200 rounded-lg" title="Edit Client">
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button onClick={() => handleDeleteClient(item.raw.id)} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-slate-200 rounded-lg" title="Delete Client">
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setActiveTab(item.moduleKey === 'fssai' ? 'fssai' : `module:${item.moduleKey}`)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200"
                                >
                                  Open
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                        {!visibleClients.length && (
                          <tr>
                            <td colSpan="6" className="px-4 py-10 text-center text-sm text-slate-500">
                              No client records found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* VIEW 3: FSSAI LICENSE CERTIFICATES */}
          {activeTab === 'fssai' && (() => {
            const registerFssai = allLicenceRecords.filter(r => r.moduleKey === 'fssai');
            const totalFssaiCount = fssaiRecords.length + registerFssai.length;
            const directExpiring = fssaiRecords.filter(r => {
              const s = calculateDueStatus(r.validUpto || r.renewalDate, 'Pending');
              return s.daysDiff >= 0 && s.daysDiff <= 30;
            }).length;
            const directExpired = fssaiRecords.filter(r => {
              const s = calculateDueStatus(r.validUpto || r.renewalDate, 'Pending');
              return s.daysDiff < 0;
            }).length;
            const fssaiExpiring = directExpiring + registerFssai.filter(r => r.computedStatus === 'EXPIRING').length;
            const fssaiExpired = directExpired + registerFssai.filter(r => r.computedStatus === 'EXPIRED').length;
            return (
            <div className="space-y-4">
              <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white shadow-xl">
                <div className="flex flex-wrap items-start justify-between gap-5">
                  <div>
                    <span className="rounded-full bg-indigo-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-indigo-200">Group A · licence register</span>
                    <h2 className="mt-3 text-2xl font-black tracking-tight">FSSAI License Certificates Issued List</h2>
                    <p className="mt-1 text-sm text-slate-300">Manage firm FSSAI registrations, renewal tracking, login credentials, and location details.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setActiveTab('module:fssai')}
                      className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20"
                    >
                      Open Register Table
                    </button>
                    <button
                      onClick={() => { setEditingFssai(null); setIsFssaiModalOpen(true); }}
                      className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
                    >
                      <Plus className="mr-1 inline h-3.5 w-3.5" />
                      Add FSSAI Record
                    </button>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-3 gap-3">
                  <Metric label="Records" value={totalFssaiCount} />
                  <Metric label="Expiring" value={fssaiExpiring} tone="amber" />
                  <Metric label="Expired" value={fssaiExpired} tone="red" />
                </div>
              </section>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    FSSAI License Records ({totalFssaiCount})
                  </span>
                  <button onClick={() => setActiveTab('module:fssai')} className="text-xs font-semibold text-indigo-700 hover:text-indigo-900">
                    Import / Export Excel →
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider bg-white whitespace-nowrap">
                        <th className="py-3 px-4">FIRM NAME</th>
                        <th className="py-3 px-4">APPLICANT NAME</th>
                        <th className="py-3 px-4">ADDRESS</th>
                        <th className="py-3 px-4">ACTIVITY</th>
                        <th className="py-3 px-4">EMAIL ID</th>
                        <th className="py-3 px-4">MOBILE NO.</th>
                        <th className="py-3 px-4">USER ID</th>
                        <th className="py-3 px-4">PASSWORD</th>
                        <th className="py-3 px-4">ISSUE DATE</th>
                        <th className="py-3 px-4">VALID DATE</th>
                        <th className="py-3 px-4">REGISTRATION TYPE</th>
                        <th className="py-3 px-4">URGENCY</th>
                        <th className="py-3 px-4 text-right">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        ...fssaiRecords.map(record => {
                          const validDate = formatToDDMMYYYY(record.validDate || record.validUpto || record.renewalDate || '');
                          return {
                            key: `fssai-${record.id}`,
                            kind: 'direct',
                            record,
                            firmName: record.firmName || '—',
                            applicantName: record.applicantName || '—',
                            address: record.address || '—',
                            activity: record.activity || '—',
                            emailId: record.emailId || '—',
                            mobNo: record.mobNo || '—',
                            userId: record.userId || record.licenseNoUserId || '—',
                            password: record.password || '—',
                            issueDate: formatToDDMMYYYY(record.issueDate || ''),
                            validDate,
                            registrationType: record.registrationType || '—',
                            status: calculateDueStatus(validDate, 'Pending')
                          };
                        }),
                        ...registerFssai.map(r => {
                          const v = r.values || {};
                          const validDate = formatToDDMMYYYY(v['VALID DATE'] || '');
                          return {
                            key: `reg-${r.recordId}`,
                            kind: 'register',
                            firmName: v['FIRM NAME'] || '—',
                            applicantName: v['APPLICANT NAME'] || '—',
                            address: v['ADDRESS'] || '—',
                            activity: v['ACTIVITY'] || '—',
                            emailId: v['EMAIL ID'] || '—',
                            mobNo: v['MOBILE NO.'] || '—',
                            userId: v['USER ID'] || '—',
                            password: '••••••••',
                            issueDate: formatToDDMMYYYY(v['ISSUE DATE'] || ''),
                            validDate,
                            registrationType: v['REGISTRATION TYPE'] || '—',
                            status: calculateDueStatus(validDate, 'Pending')
                          };
                        })
                      ]
                        .sort((a, b) => a.status.daysDiff - b.status.daysDiff)
                        .map(row => {
                          const isVisible = row.kind === 'direct' && showPasswordsMap[row.record.id];
                          return (
                            <tr key={row.key} className={`transition ${row.status.rowClass}`}>
                              <td className="py-3 px-4 font-bold text-slate-900">{row.firmName}</td>
                              <td className="py-3 px-4 text-slate-700">{row.applicantName}</td>
                              <td className="py-3 px-4 text-slate-600 max-w-48 truncate">{row.address}</td>
                              <td className="py-3 px-4 text-slate-600">{row.activity}</td>
                              <td className="py-3 px-4 text-slate-600">{row.emailId}</td>
                              <td className="py-3 px-4 font-semibold text-slate-800">{row.mobNo}</td>
                              <td className="py-3 px-4 font-mono text-slate-900">{row.userId}</td>
                              <td className="py-3 px-4 font-mono">
                                {row.kind === 'direct' ? (
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-slate-800">{isVisible ? row.password : '••••••••'}</span>
                                    <button onClick={() => toggleFssaiPassword(row.record.id)} className="text-slate-400 hover:text-slate-600">
                                      {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-slate-500">••••••••</span>
                                )}
                              </td>
                              <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{row.issueDate || '—'}</td>
                              <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">{row.validDate || '—'}</td>
                              <td className="py-3 px-4">
                                <span className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                                  {row.registrationType}
                                </span>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className={`inline-block px-2 py-0.5 text-[10px] rounded-full border ${row.status.bgBadge}`}>
                                  {row.status.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap space-x-1">
                                {row.kind === 'direct' ? (
                                  <>
                                    <button
                                      onClick={() => { setEditingFssai(row.record); setIsFssaiModalOpen(true); }}
                                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
                                      title="Edit Record"
                                    >
                                      <Edit className="w-4 h-4" />
                                    </button>
                                    <button
                                      onClick={() => handleDeleteFssai(row.record.id)}
                                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                                      title="Delete Record"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    onClick={() => setActiveTab('module:fssai')}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200"
                                  >
                                    Manage
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      {!totalFssaiCount && (
                        <tr>
                          <td colSpan="13" className="px-4 py-8 text-center text-slate-400">
                            No FSSAI records found. Click &ldquo;Add FSSAI Record&rdquo; or import from &ldquo;Open Register Table&rdquo;.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
            );
          })()}

          {/* VIEW 4: URGENT & EXPIRING */}
          {activeTab === 'expiring' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-600 flex-shrink-0" />
                <div>
                  <h3 className="font-bold text-amber-900 text-sm">Expiring Compliance Monitor</h3>
                  <p className="text-xs text-amber-700">Filter showing all compliance items expiring within 30 days or overdue.</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4">Service</th>
                      <th className="py-3 px-4">Status & Days</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {dashboardItems
                      .map(item => ({ ...item, status: calculateDueStatus(item.dueDate, item.paymentStatus) }))
                      .filter(item => item.paymentStatus !== 'Paid' && ['OVERDUE', 'EXTREMELY_URGENT', 'URGENT', 'WARNING', 'EARLY'].includes(item.status.category))
                      .sort((a, b) => a.status.daysDiff - b.status.daysDiff)
                      .map(item => (
                        <tr key={item.id} className={item.status.rowClass}>
                          <td className="py-3 px-4 font-bold text-slate-800">{item.name}</td>
                          <td className="py-3 px-4 text-slate-600">{item.service}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] border ${item.status.bgBadge}`}>
                              {item.status.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold">{item.dueDate || '—'}</td>
                          <td className="py-3 px-4 text-center">
                            {item.sourceType === 'client' ? (
                              <button onClick={() => sendWhatsAppReminder(item.raw)} className="bg-emerald-600 text-white px-3 py-1 rounded-xl text-xs font-semibold">
                                Dispatch Notice
                              </button>
                            ) : (
                              <button
                                onClick={() => setActiveTab(item.moduleKey === 'fssai' ? 'fssai' : `module:${item.moduleKey}`)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg border border-indigo-200"
                              >
                                Open
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW 5: PAYMENT TRACKER */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="py-3 px-4">Client Name</th>
                      <th className="py-3 px-4">Service</th>
                      <th className="py-3 px-4">Fee Amount</th>
                      <th className="py-3 px-4">Current Status</th>
                      <th className="py-3 px-4 text-right">Quick Cycle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {clients.map(c => (
                      <tr key={c.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-slate-800">{c.name}</td>
                        <td className="py-3 px-4 text-slate-600">{c.service}</td>
                        <td className="py-3 px-4 font-bold text-slate-900">₹{(c.amount || 0).toLocaleString('en-IN')}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${c.paymentStatus === 'Paid' ? 'bg-emerald-100 text-emerald-800' : c.paymentStatus === 'Partial' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                            {c.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleTogglePaymentStatus(c.id)}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1 rounded-xl text-xs font-medium border border-slate-300"
                          >
                            Toggle Status
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* VIEW 6: WHATSAPP LOG */}
          {activeTab === 'whatsapp-log' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-800">Dispatch Activity History</h2>
                <button onClick={() => setWhatsappLogs([])} className="text-xs text-red-600 hover:underline">Clear History</button>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3">
                {whatsappLogs.length === 0 ? (
                  <p className="text-xs text-slate-400 italic text-center py-6">No WhatsApp reminders dispatched yet.</p>
                ) : (
                  whatsappLogs.map(log => (
                    <div key={log.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex items-center justify-between">
                      <div>
                        <span className="font-bold text-slate-900">{log.clientName}</span>
                        <span className="text-slate-500"> ({log.phone})</span>
                        <p className="text-[11px] text-slate-500 mt-0.5">{log.service} • <span className="font-semibold text-emerald-600">{log.stage}</span></p>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono">{log.timestamp}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* VIEW 7: RECYCLE BIN */}
          {activeTab === 'recycle-bin' && (() => {
            const q = recycleBinQuery.trim().toLowerCase();
            const filteredBin = q
              ? recycleBin.filter(item =>
                  [item.title, item.subtitle, item.category, item.contact, item.entityType]
                    .some(val => String(val || '').toLowerCase().includes(q))
                )
              : recycleBin;

            return (
              <div className="space-y-4">
                <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-rose-950 p-6 text-white shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="rounded-full bg-rose-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-rose-200">Soft-deleted records</span>
                      <h2 className="mt-3 text-2xl font-black tracking-tight">Recycle Bin</h2>
                      <p className="mt-1 text-sm text-slate-300">Restore deleted records back to their active lists, or permanently delete them.</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-5 py-3 text-center">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Deleted Records</p>
                      <p className="mt-1 text-2xl font-black text-rose-300">{recycleBin.length}</p>
                    </div>
                  </div>
                </section>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1 max-w-md">
                      <Search className="absolute left-3 top-2.5 text-slate-400 w-4 h-4" />
                      <input
                        type="text"
                        placeholder="Search Recycle Bin..."
                        value={recycleBinQuery}
                        onChange={(e) => setRecycleBinQuery(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      />
                    </div>
                    <button
                      onClick={refreshRecycleBin}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Refresh
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                          <th className="py-3 px-4">Record / Firm Name</th>
                          <th className="py-3 px-4">Applicant</th>
                          <th className="py-3 px-4">Register / Category</th>
                          <th className="py-3 px-4">Contact</th>
                          <th className="py-3 px-4">Deleted At</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredBin.map(item => (
                          <tr key={`${item.entityType}-${item.id}`} className="hover:bg-slate-50 transition">
                            <td className="py-3 px-4 font-bold text-slate-900">{item.title}</td>
                            <td className="py-3 px-4 text-slate-700">{item.subtitle}</td>
                            <td className="py-3 px-4">
                              <span className="px-2.5 py-1 bg-slate-100 text-slate-700 font-semibold rounded-lg text-[11px] border border-slate-200">
                                {item.category}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">{item.contact}</td>
                            <td className="py-3 px-4 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                              {item.deletedAt ? new Date(item.deletedAt).toLocaleString('en-IN') : '—'}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                              <button
                                onClick={() => handleRestoreFromBin(item)}
                                className="px-3 py-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg border border-emerald-200"
                              >
                                Restore
                              </button>
                              <button
                                onClick={() => setPendingPermanentDelete(item)}
                                className="px-3 py-1.5 text-[11px] font-bold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200"
                              >
                                Permanent Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                        {!filteredBin.length && (
                          <tr>
                            <td colSpan="6" className="px-4 py-12 text-center text-sm text-slate-400">
                              Recycle Bin is empty.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            );
          })()}

        </main>
      </div>

      {/* CONFIRMATION DIALOG: PERMANENT DELETE */}
      {pendingPermanentDelete && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200">
            <div className="flex items-center gap-3 bg-red-950 px-6 py-4 text-white">
              <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
              <h3 className="font-bold text-sm">Confirm Permanent Delete</h3>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-sm font-medium text-slate-800">
                This record will be permanently deleted and cannot be recovered. Are you sure?
              </p>
              <p className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                <strong className="text-slate-900">{pendingPermanentDelete.title}</strong> ({pendingPermanentDelete.category})
              </p>
              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingPermanentDelete(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPermanentDelete}
                  className="rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white"
                >
                  Permanent Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DIALOG: CLIENT ENTRY */}
      {isModalOpen && (
        <ClientModal
          client={editingClient}
          onClose={() => { setIsModalOpen(false); setEditingClient(null); }}
          onSave={handleSaveClient}
          onRecordUpdated={(updated) => {
            setClients(current => current.map(c => c.id === updated.id ? updated : c));
            setEditingClient(updated);
          }}
          notify={showToast}
        />
      )}

      {/* MODAL DIALOG: FSSAI ENTRY */}
      {isFssaiModalOpen && (
        <FssaiModal
          record={editingFssai}
          onClose={() => { setIsFssaiModalOpen(false); setEditingFssai(null); }}
          onSave={handleSaveFssai}
          onRecordUpdated={(updated) => {
            setFssaiRecords(current => current.map(r => r.id === updated.id ? updated : r));
            setEditingFssai(updated);
          }}
          notify={showToast}
        />
      )}

      {isNewMenuOpen && <AddNewLicenceModal modules={licenceModules} onClose={() => setIsNewMenuOpen(false)} onOpenModule={(key) => { setIsNewMenuOpen(false); setActiveTab(`module:${key}`); }} onCreate={async (form) => { const created = await api.createForm(form); const modules = await api.getForms(); setLicenceModules(modules); setIsNewMenuOpen(false); setActiveTab(`module:${created.key}`); showToast(`${created.name} was added to the licence menu`, 'success'); }} notify={showToast} />}

    </div>
  );
}

function AddNewLicenceModal({ modules, onClose, onOpenModule, onCreate, notify }) {
  const [mode, setMode] = useState('licence');
  const [selectedKey, setSelectedKey] = useState(modules[0]?.key || '');
  const [otherLicenceName, setOtherLicenceName] = useState('');
  const [name, setName] = useState('');
  const [group, setGroup] = useState('Custom');
  const [fieldName, setFieldName] = useState('');
  const [fieldType, setFieldType] = useState('text');
  const [fieldPlaceholder, setFieldPlaceholder] = useState('');
  const [fieldOptions, setFieldOptions] = useState('');
  const [fieldRequired, setFieldRequired] = useState(false);
  const [fields, setFields] = useState([]);
  const [saving, setSaving] = useState(false);

  const isOtherSelected = selectedKey === '__OTHER__';

  const handleOpenOrContinue = () => {
    if (isOtherSelected) {
      const manualName = otherLicenceName.trim();
      if (!manualName) return notify('Please enter the new licence name', 'error');
      setName(manualName);
      setMode('form');
      return;
    }
    onOpenModule(selectedKey);
  };

  const addField = () => {
    const label = fieldName.trim();
    if (!label) return notify('Enter a field name', 'error');
    if (fields.some(field => field.label.toLowerCase() === label.toLowerCase())) {
      return notify('Each field name must be unique', 'error');
    }
    const parsedOptions = ['radio', 'dropdown'].includes(fieldType)
      ? fieldOptions.split(',').map(opt => opt.trim()).filter(Boolean)
      : [];
    if (['radio', 'dropdown'].includes(fieldType) && parsedOptions.length < 2) {
      return notify(`Enter at least 2 comma-separated options for ${fieldType} (e.g. M, F)`, 'error');
    }
    setFields(current => [
      ...current,
      {
        label,
        excelColumnName: label,
        type: fieldType,
        placeholder: fieldPlaceholder.trim(),
        options: parsedOptions,
        required: fieldRequired,
        isSensitive: fieldType === 'password' || /USER ID|PASSWORD/i.test(label)
      }
    ]);
    setFieldName('');
    setFieldPlaceholder('');
    setFieldOptions('');
    setFieldRequired(false);
  };

  const create = async event => {
    event.preventDefault();
    if (!name.trim() || !fields.length) return notify('Enter a form name and at least one field', 'error');
    setSaving(true);
    try {
      await onCreate({ name: name.trim(), group, fields });
    } catch (error) {
      notify(error.message || 'Could not create the form', 'error');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-slate-950 px-6 py-4 text-white">
          <div>
            <h3 className="font-bold">Add new</h3>
            <p className="mt-0.5 text-xs text-slate-400">Add a licence record or create a reusable register.</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-300 hover:bg-white/10"><X className="h-5 w-5" /></button>
        </div>
        <div className="border-b px-6 pt-4">
          <button onClick={() => setMode('licence')} className={`mr-5 border-b-2 pb-3 text-xs font-bold ${mode === 'licence' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500'}`}>Add licence</button>
          <button onClick={() => setMode('form')} className={`border-b-2 pb-3 text-xs font-bold ${mode === 'form' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500'}`}>Create form</button>
        </div>
        {mode === 'licence' ? (
          <div className="p-6">
            <p className="text-sm text-slate-600">Choose an existing register, or select OTHER to enter a new licence name and create its form.</p>
            <select value={selectedKey} onChange={event => setSelectedKey(event.target.value)} className="mt-4 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm">
              <option value="">Select a licence register…</option>
              {modules.map(module => <option key={module.key} value={module.key}>{module.group} · {module.name}</option>)}
              <option value="__OTHER__">OTHER (Add new licence name manually)</option>
            </select>
            {isOtherSelected && (
              <div className="mt-4">
                <label className="block text-xs font-bold text-slate-700">
                  New Licence Name
                  <input
                    value={otherLicenceName}
                    onChange={event => setOtherLicenceName(event.target.value)}
                    placeholder="e.g. Trade License, Fire NOC, Weights & Measures"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </label>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={onClose} className="rounded-xl border px-4 py-2 text-xs font-semibold">Cancel</button>
              <button
                disabled={!selectedKey || (isOtherSelected && !otherLicenceName.trim())}
                onClick={handleOpenOrContinue}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"
              >
                {isOtherSelected ? 'Continue to create form' : 'Open register'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={create} className="max-h-[70vh] overflow-y-auto p-6">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="sm:col-span-2 text-xs font-bold text-slate-700">
                Form / Licence name
                <input value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Professional Tax" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Group
                <select value={group} onChange={event => setGroup(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal">
                  <option>Custom</option>
                  <option>A</option>
                  <option>B</option>
                  <option>C</option>
                </select>
              </label>
            </div>
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-700">Add form fields</p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  value={fieldName}
                  onChange={event => setFieldName(event.target.value)}
                  onKeyDown={event => event.key === 'Enter' && (event.preventDefault(), addField())}
                  placeholder="Field label (e.g. APPLICANT NAME, GENDER)"
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
                <select
                  value={fieldType}
                  onChange={event => setFieldType(event.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  <option value="text">Text Input</option>
                  <option value="number">Number Input</option>
                  <option value="phone">Mobile No. (10 digits)</option>
                  <option value="date">Date</option>
                  <option value="email">Email</option>
                  <option value="password">Password / Secret ID</option>
                  <option value="textarea">Long Text / Address</option>
                  <option value="radio">Radio Button (e.g. M / F)</option>
                  <option value="dropdown">Dropdown Select</option>
                  <option value="checkbox">Checkbox</option>
                </select>
                {['radio', 'dropdown'].includes(fieldType) ? (
                  <input
                    value={fieldOptions}
                    onChange={event => setFieldOptions(event.target.value)}
                    placeholder="Options separated by comma (e.g. M, F)"
                    className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                ) : fieldType !== 'checkbox' && fieldType !== 'date' ? (
                  <input
                    value={fieldPlaceholder}
                    onChange={event => setFieldPlaceholder(event.target.value)}
                    placeholder="Placeholder text (optional)"
                    className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                ) : null}
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                  <input type="checkbox" checked={fieldRequired} onChange={event => setFieldRequired(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" />
                  Required field
                </label>
                <button type="button" onClick={addField} className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500">
                  + Add field
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {fields.map((field, index) => (
                  <span key={field.label} className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-700">
                    <span>{field.label}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-normal text-slate-500">{field.type}</span>
                    {field.options?.length > 0 && <span className="text-[10px] font-normal text-indigo-600">({field.options.join('/')})</span>}
                    {field.placeholder && <span className="text-[10px] font-normal text-slate-400">“{field.placeholder}”</span>}
                    {field.required && <span className="text-red-500">*</span>}
                    <button type="button" onClick={() => setFields(current => current.filter((_, itemIndex) => itemIndex !== index))} className="ml-1 text-red-500 hover:text-red-700">×</button>
                  </span>
                ))}
                {!fields.length && <p className="text-xs text-slate-400">Add fields with their input types, placeholders, and options in the order you want them.</p>}
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-xl border px-4 py-2 text-xs font-semibold">Cancel</button>
              <button disabled={saving} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Creating…' : 'Create form'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function DynamicModuleView({ moduleKey, onRefreshModules, onNavigate, notify }) {
  const [schema, setSchema] = useState(null);
  const [records, setRecords] = useState([]);
  const [editing, setEditing] = useState(null);
  const [editingPayment, setEditingPayment] = useState({ feesRs: '0', paymentMode: '', paymentStatus: 'Pending', paymentDate: '' });
  const openEditing = record => {
    setEditing(record);
    setEditingPayment({
      feesRs: record?.feesRs !== undefined ? String(record.feesRs) : '0',
      paymentMode: record?.paymentMode || '',
      paymentStatus: record?.paymentStatus || 'Pending',
      paymentDate: formatToDDMMYYYY(record?.paymentDate || '')
    });
  };
  const [revealedCredentials, setRevealedCredentials] = useState({});
  const [formCredentialVisibility, setFormCredentialVisibility] = useState({});
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const inputRef = useRef(null);
  const toggleCredential = async (record, field) => {
    const credentialKey = `${record.recordId}:${field.fieldKey}`;
    if (revealedCredentials[credentialKey] !== undefined) {
      setRevealedCredentials(current => { const next = { ...current }; delete next[credentialKey]; return next; });
      return;
    }
    try {
      const value = await api.revealFormCredential(moduleKey, record.recordId, field.fieldKey);
      setRevealedCredentials(current => ({ ...current, [credentialKey]: value }));
    } catch (error) { notify(error.message || 'Could not reveal this credential.', 'error'); }
  };
  const load = useCallback(async () => { setIsLoading(true); setLoadError(''); try { const [nextSchema, result] = await Promise.all([api.getFormSchema(moduleKey), api.getFormRecords(moduleKey, { q: query, ...(status ? { status } : {}) })]); setSchema(nextSchema); setRecords(result.data || []); } catch (error) { setSchema(null); setRecords([]); setLoadError(error.message || 'This register could not be found.'); throw error; } finally { setIsLoading(false); } }, [moduleKey, query, status]);
  useEffect(() => { const timer = setTimeout(() => { load().catch(() => {}); }, 0); return () => clearTimeout(timer); }, [load]);
  const save = async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    schema.fields.filter(field => field.type === 'checkbox').forEach(field => { values[field.excelColumnName] = event.currentTarget.elements[field.excelColumnName]?.checked || false; });
    schema.fields.filter(field => field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(String(values[field.excelColumnName] || ''))).forEach(field => { const [year, month, day] = values[field.excelColumnName].split('-'); values[field.excelColumnName] = `${day}/${month}/${year}`; });
    const invalidPhone = schema.fields.find(field => field.type === 'phone' && values[field.excelColumnName] && !/^\d{10}$/.test(String(values[field.excelColumnName]).replace(/[\s-]/g, '')));
    const invalidDate = schema.fields.find(field => field.type === 'date' && values[field.excelColumnName] && !/^\d{2}\/\d{2}\/\d{4}$/.test(String(values[field.excelColumnName]).trim()));
    if (invalidPhone) return notify(`${invalidPhone.label} must be exactly 10 digits.`, 'error');
    if (invalidDate) return notify(`${invalidDate.label} must use DD/MM/YYYY format.`, 'error');
    const parsedFees = Number(editingPayment.feesRs);
    if (editingPayment.feesRs === '' || !Number.isFinite(parsedFees) || parsedFees < 0) return notify('Fees (Rs.) must be a non-negative number.', 'error');
    if (editingPayment.paymentDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(editingPayment.paymentDate.trim())) return notify('Payment Date must use DD/MM/YYYY format.', 'error');
    try {
      await api.saveFormRecord(moduleKey, {
        ...(editing || {}),
        values,
        feesRs: parsedFees,
        paymentMode: editingPayment.paymentMode,
        paymentStatus: editingPayment.paymentStatus,
        paymentDate: editingPayment.paymentDate.trim()
      });
      setEditing(null);
      await load();
      onRefreshModules();
      notify('Licence record saved securely', 'success');
    } catch (error) {
      notify(error.message, 'error');
    }
  };
  const importWorkbook = async event => { const file = event.target.files?.[0]; if (!file || !schema) return; const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' }); const sheet = workbook.Sheets[schema.name] || workbook.Sheets[schema.name.slice(0, 31)]; if (!sheet) return notify(`Sheet “${schema.name}” was not found.`, 'error'); const expected = schema.fields.map(field => field.excelColumnName); let rows = XLSX.utils.sheet_to_json(sheet, { defval: '' }); if (expected.some(column => !Object.keys(rows[0] || {}).includes(column))) { const offsetRows = XLSX.utils.sheet_to_json(sheet, { defval: '', range: 1 }); if (expected.every(column => Object.keys(offsetRows[0] || {}).includes(column))) rows = offsetRows; } const missing = expected.filter(column => !Object.keys(rows[0] || {}).includes(column)); if (missing.length) return notify(`Import stopped: missing ${missing.join(', ')}`, 'error'); const result = await api.importFormRows(moduleKey, rows); notify(`${result.results.filter(item => item.status === 'imported').length} rows imported; ${result.results.filter(item => item.status === 'duplicate').length} duplicates skipped.`, 'success'); await load(); onRefreshModules(); event.target.value = ''; };
  const exportWorkbook = async () => {
    const headers = schema.fields.map(field => field.excelColumnName);
    const sensitiveFields = schema.fields.filter(field => field.isSensitive);
    const resolvedMap = { ...revealedCredentials };

    if (sensitiveFields.length && records.length) {
      await Promise.all(
        records.flatMap(record =>
          sensitiveFields.map(async field => {
            const rawVal = record.values?.[field.excelColumnName];
            const credentialKey = `${record.recordId}:${field.fieldKey}`;
            if (!rawVal || resolvedMap[credentialKey] !== undefined) return;
            try {
              resolvedMap[credentialKey] = await api.revealFormCredential(moduleKey, record.recordId, field.fieldKey);
            } catch {
              // Keep masked/existing value if reveal fails for a record.
            }
          })
        )
      );
    }

    const output = records.map(record =>
      Object.fromEntries(
        schema.fields.map(field => {
          const credentialKey = `${record.recordId}:${field.fieldKey}`;
          const value = field.isSensitive && resolvedMap[credentialKey] !== undefined
            ? resolvedMap[credentialKey]
            : (record.values?.[field.excelColumnName] || '');
          return [field.excelColumnName, value];
        })
      )
    );
    const sheet = buildExcelSheet(schema.name, headers, output);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, schema.name.slice(0, 31));
    XLSX.writeFile(workbook, `${schema.name} register.xlsx`);
  };
  const controlFor = field => {
    const common = { name: field.excelColumnName, required: field.required, defaultValue: field.isSensitive && editing.recordId ? '' : editing.values?.[field.excelColumnName] || '', autoComplete: field.isSensitive ? 'new-password' : undefined, className: 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100' };
    if (field.type === 'textarea') return <textarea {...common} placeholder={field.placeholder || ''} rows="3" />;
    if (field.type === 'dropdown') return <select {...common}><option value="">Select…</option>{field.options.map(option => <option key={option}>{option}</option>)}</select>;
    if (field.type === 'radio') return <div className="mt-2 flex flex-wrap gap-4">{(field.options || []).map((option, idx) => <label key={option} className="inline-flex items-center gap-2 text-sm font-normal text-slate-700"><input type="radio" name={field.excelColumnName} value={option} required={field.required && idx === 0} defaultChecked={editing.values?.[field.excelColumnName] === option} className="h-4 w-4 border-slate-300 text-indigo-600" /><span>{option}</span></label>)}</div>;
    if (field.type === 'checkbox') return <input name={field.excelColumnName} type="checkbox" defaultChecked={Boolean(editing.values?.[field.excelColumnName])} className="mt-2 h-4 w-4 rounded border-slate-300 text-indigo-600" />;
    if (field.type === 'date') return <DateInputDDMMYYYY name={field.excelColumnName} required={field.required} defaultValue={editing.values?.[field.excelColumnName] || ''} className={common.className} />;
    if (field.isSensitive) return <div className="relative"><input {...common} type={formCredentialVisibility[field.fieldKey] ? 'text' : 'password'} className={`${common.className} pr-10`} placeholder={editing.recordId ? 'Leave blank to retain encrypted value' : (field.placeholder || '')} /><button type="button" onClick={() => setFormCredentialVisibility(current => ({ ...current, [field.fieldKey]: !current[field.fieldKey] }))} title={formCredentialVisibility[field.fieldKey] ? 'Hide value' : 'Show value'} className="absolute bottom-2 right-2 rounded-lg p-1.5 text-indigo-700 hover:bg-indigo-100">{formCredentialVisibility[field.fieldKey] ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></div>;
    return <input {...common} type={field.type === 'phone' ? 'tel' : field.type} inputMode={field.type === 'phone' ? 'numeric' : undefined} maxLength={field.type === 'phone' ? 10 : undefined} pattern={field.type === 'phone' ? '\\d{10}' : undefined} placeholder={field.placeholder || (field.type === 'phone' ? '10 digit mobile number' : '')} />;
  };
  if (isLoading && !schema) return <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Loading register…</div>;
  if (!schema) return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center"><ShieldAlert className="mx-auto h-7 w-7 text-amber-500"/><h3 className="mt-3 font-bold text-slate-800">Register not available</h3><p className="mt-1 text-sm text-slate-500">{loadError || 'No matching register was found.'}</p><button onClick={() => load().catch(() => {})} className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white">Try again</button></div>;
  const recordUrgency = record => {
    const validDate = Object.entries(record.values || {}).find(([k]) => /VALID DATE|VALIDITY|BG EXPIRY/i.test(k))?.[1] || '';
    return calculateDueStatus(validDate, 'Pending');
  };
  const expiring = records.filter(record => {
    const s = recordUrgency(record);
    return (s.daysDiff >= 0 && s.daysDiff <= 30) || record.computedStatus === 'EXPIRING';
  }).length;
  const expired = records.filter(record => {
    const s = recordUrgency(record);
    return s.daysDiff < 0 || record.computedStatus === 'EXPIRED';
  }).length;
  return <div className="space-y-4">
    <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 p-6 text-white shadow-xl"><div className="flex flex-wrap items-start justify-between gap-5"><div><span className="rounded-full bg-indigo-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-indigo-200">Group {schema.group} · licence register</span><h2 className="mt-3 text-2xl font-black tracking-tight">{schema.name}</h2><p className="mt-1 text-sm text-slate-300">{schema.description || 'Manage client registrations in a secure, Excel-compatible workspace.'}</p></div><div className="flex flex-wrap gap-2"><input ref={inputRef} type="file" accept=".xlsx,.xls" onChange={importWorkbook} className="hidden"/><button onClick={() => inputRef.current?.click()} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">Import Excel</button><button onClick={exportWorkbook} className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/20">Export Excel</button>{!schema.isSystemProtected && <button onClick={async () => { if (!window.confirm(`Delete ${schema.name}? Its records will be retained as archived data.`)) return; await api.archiveForm(schema.key); await onRefreshModules(); onNavigate('dashboard'); notify('Custom form removed from the menu', 'success'); }} className="rounded-xl border border-red-300/40 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-500/20">Delete form</button>}<button onClick={() => openEditing({ values: {} })} className="rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"><Plus className="mr-1 inline h-3.5 w-3.5"/>Add record</button></div></div><div className="mt-6 grid grid-cols-3 gap-3"><Metric label="Records" value={records.length}/><Metric label="Expiring" value={expiring} tone="amber"/><Metric label="Expired" value={expired} tone="red"/></div></section>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b p-4 sm:flex-row"><div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400"/><input value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => event.key === 'Enter' && load()} placeholder="Search firm or applicant, then press Enter" className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-xs outline-none focus:border-indigo-500"/></div><select value={status} onChange={event => setStatus(event.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 text-xs"><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="EXPIRING">Expiring</option><option value="EXPIRED">Expired</option></select></div><div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-slate-900 text-[10px] font-bold uppercase tracking-wide text-white"><tr>{schema.fields.map(field => <th key={field.fieldKey} className="whitespace-nowrap p-3">{field.label}</th>)}<th className="p-3">Urgency / Status</th><th className="sticky right-0 bg-slate-900 p-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{[...records].sort((a, b) => recordUrgency(a).daysDiff - recordUrgency(b).daysDiff).map(record => { const urgency = recordUrgency(record); return <tr key={record.recordId} className={`hover:bg-indigo-50/30 ${urgency.rowClass}`}>{schema.fields.map(field => { const credentialKey = `${record.recordId}:${field.fieldKey}`; const visibleValue = revealedCredentials[credentialKey]; return <td key={field.fieldKey} className="max-w-48 p-3 text-slate-700">{field.isSensitive ? <span className="flex items-center gap-1"><span className="max-w-28 truncate">{visibleValue ?? (record.values?.[field.excelColumnName] || '—')}</span>{record.values?.[field.excelColumnName] && <button type="button" title={visibleValue !== undefined ? 'Hide credential' : 'Show credential'} onClick={() => toggleCredential(record, field)} className="rounded p-1 text-indigo-700 hover:bg-indigo-100">{visibleValue !== undefined ? <EyeOff className="h-3.5 w-3.5"/> : <Eye className="h-3.5 w-3.5"/>}</button>}</span> : <span className="block truncate">{record.values?.[field.excelColumnName] || '—'}</span>}</td>; })}<td className="p-3 whitespace-nowrap">{urgency.category !== 'NONE' ? <span className={`inline-block px-2 py-0.5 text-[10px] rounded-full border ${urgency.bgBadge}`}>{urgency.label}</span> : <StatusBadge status={record.computedStatus}/>}</td><td className="sticky right-0 whitespace-nowrap bg-white p-3"><button onClick={() => openEditing(record)} className="mr-2 rounded-lg px-2 py-1 font-semibold text-indigo-700 hover:bg-indigo-50">Edit</button><button onClick={async () => { if (!window.confirm('Move this record to the Recycle Bin?')) return; await api.deleteFormRecord(moduleKey, record.recordId); await load(); await onRefreshModules(); notify('Record moved to Recycle Bin', 'info'); }} className="rounded-lg px-2 py-1 font-semibold text-red-600 hover:bg-red-50">Delete</button></td></tr>; })}{!records.length && <tr><td colSpan={schema.fields.length + 2} className="p-12 text-center text-slate-400">No records match this view. Add a record or import the matching Excel sheet.</td></tr>}</tbody></table></div></div>
    {editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm"><form onSubmit={save} className="max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white shadow-2xl"><div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-6 py-4"><div><h3 className="font-bold text-slate-900">{editing.recordId ? 'Edit' : 'New'} {schema.name} record</h3><p className="mt-0.5 text-[11px] text-slate-500">Sensitive credentials are encrypted before database storage.</p></div><button type="button" onClick={() => setEditing(null)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5"/></button></div><div className="space-y-5 p-6"><div className="grid grid-cols-1 gap-4 sm:grid-cols-2">{schema.fields.map(field => <div key={field.fieldKey} className={`text-xs font-bold text-slate-700 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}><span>{field.label}{field.required && <span className="text-red-500"> *</span>}</span>{controlFor(field)}</div>)}</div><PaymentFieldsSection payment={editingPayment} onChange={setEditingPayment} />{editing.recordId && <PaymentHistorySection entityType="licence" recordId={editing.recordId} history={editing.paymentHistory || []} notify={notify} onUpdated={(updated) => { setRecords(current => current.map(r => r.recordId === updated.recordId ? updated : r)); openEditing(updated); }} />}</div><div className="sticky bottom-0 flex justify-end gap-2 border-t bg-white px-6 py-4"><button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold">Cancel</button><button className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white">Save record</button></div></form></div>}
  </div>;
}

function Metric({ label, value, tone = 'indigo' }) { return <div className={`rounded-2xl border px-4 py-3 ${tone === 'red' ? 'border-red-400/20 bg-red-400/10' : tone === 'amber' ? 'border-amber-400/20 bg-amber-400/10' : 'border-white/10 bg-white/5'}`}><p className="text-[10px] font-bold uppercase tracking-wider text-slate-300">{label}</p><p className="mt-1 text-xl font-black">{value}</p></div>; }
function StatusBadge({ status }) { const styles = { EXPIRED: 'bg-red-100 text-red-700', EXPIRING: 'bg-amber-100 text-amber-700', ACTIVE: 'bg-emerald-100 text-emerald-700' }; return <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${styles[status] || 'bg-slate-100 text-slate-700'}`}>{status || 'ACTIVE'}</span>; }

// --- CLIENT FORM MODAL COMPONENT ---
function ClientModal({ client, onClose, onSave, onRecordUpdated, notify }) {
  const [formData, setFormData] = useState(() => Object.fromEntries([
    ['id', client?.id || ''],
    ['notes', client?.notes || ''],
    ...CLIENT_COLUMNS.map(([key]) => [key, client?.[key] || ''])
  ]));
  const [payment, setPayment] = useState({
    feesRs: client?.feesRs !== undefined ? String(client.feesRs) : String(client?.amount ?? 0),
    paymentMode: client?.paymentMode || '',
    paymentStatus: client?.paymentStatus || 'Pending',
    paymentDate: formatToDDMMYYYY(client?.paymentDate || '')
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const parsedFees = Number(payment.feesRs);
    if (payment.feesRs === '' || !Number.isFinite(parsedFees) || parsedFees < 0) {
      return notify?.('Fees (Rs.) must be a non-negative number.', 'error');
    }
    if (payment.paymentDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(payment.paymentDate.trim())) {
      return notify?.('Payment Date must use DD/MM/YYYY format.', 'error');
    }
    onSave({
      ...formData,
      name: formData.applicantName,
      phone: formData.mobileNo,
      pangst: formData.gstNo || formData.panNo,
      dueDate: formData.renewalDate || formData.validUptoDate || formData.bgExpiryDate || formData.issueDate || '',
      service: client?.service || 'Registration',
      feesRs: parsedFees,
      amount: parsedFees,
      paymentMode: payment.paymentMode,
      paymentStatus: payment.paymentStatus,
      paymentDate: payment.paymentDate.trim()
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in duration-150">
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-2">
            <User className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-sm sm:text-base">
              {client ? 'Edit Client Registration' : 'New Client Registration'}
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900 border border-amber-200">Fields marked * are required. Every other field matches your Excel sheet and is optional.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CLIENT_COLUMNS.map(([key, label, required, type]) => (
              <div key={key} className={key === 'address' ? 'sm:col-span-2' : ''}>
                <label className="block font-bold text-slate-700 mb-1">{label}{required ? ' *' : ''}</label>
                {type === 'date' ? (
                  <DateInputDDMMYYYY
                    required={Boolean(required)}
                    value={formData[key]}
                    onChange={(val) => setFormData({ ...formData, [key]: val })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                ) : (
                  <input type={type || (key === 'emailId' ? 'email' : key === 'mobileNo' ? 'tel' : 'text')} required={Boolean(required)} value={formData[key]} onChange={(e) => setFormData({ ...formData, [key]: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none" />
                )}
              </div>
            ))}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">OTHER / NOTES (Optional)</label>
            <textarea
              rows={3}
              value={formData.notes || ''}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="Add any additional notes (leave empty if not required)"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
          </div>

          <PaymentFieldsSection payment={payment} onChange={setPayment} />

          {client?.id && (
            <PaymentHistorySection
              entityType="client"
              recordId={client.id}
              history={client.paymentHistory || []}
              notify={notify}
              onUpdated={(updated) => {
                setPayment({
                  feesRs: String(updated.feesRs ?? updated.amount ?? 0),
                  paymentMode: updated.paymentMode || '',
                  paymentStatus: updated.paymentStatus || 'Pending',
                  paymentDate: formatToDDMMYYYY(updated.paymentDate || '')
                });
                onRecordUpdated?.(updated);
              }}
            />
          )}

          <div className="pt-4 border-t border-slate-100 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-600 rounded-xl font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold border border-slate-800"
            >
              Save Client Record
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- FSSAI FORM MODAL COMPONENT ---
function FssaiModal({ record, onClose, onSave, onRecordUpdated, notify }) {
  const [form, setForm] = useState({
    id: record?.id || '',
    firmName: record?.firmName || '',
    applicantName: record?.applicantName || '',
    address: record?.address || '',
    activity: record?.activity || '',
    emailId: record?.emailId || '',
    mobNo: record?.mobNo || '',
    userId: record?.userId || record?.licenseNoUserId || '',
    password: record?.password || '',
    issueDate: formatToDDMMYYYY(record?.issueDate || ''),
    validDate: formatToDDMMYYYY(record?.validDate || record?.validUpto || ''),
    registrationType: record?.registrationType || '',
    notes: record?.notes || ''
  });
  const [payment, setPayment] = useState({
    feesRs: record?.feesRs !== undefined ? String(record.feesRs) : '0',
    paymentMode: record?.paymentMode || '',
    paymentStatus: record?.paymentStatus || 'Pending',
    paymentDate: formatToDDMMYYYY(record?.paymentDate || '')
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const parsedFees = Number(payment.feesRs);
    if (payment.feesRs === '' || !Number.isFinite(parsedFees) || parsedFees < 0) {
      return notify?.('Fees (Rs.) must be a non-negative number.', 'error');
    }
    if (payment.paymentDate && !/^\d{2}\/\d{2}\/\d{4}$/.test(payment.paymentDate.trim())) {
      return notify?.('Payment Date must use DD/MM/YYYY format.', 'error');
    }
    const { id, ...rest } = form;
    const payload = {
      ...rest,
      licenseNoUserId: form.userId,
      validUpto: form.validDate,
      feesRs: parsedFees,
      paymentMode: payment.paymentMode,
      paymentStatus: payment.paymentStatus,
      paymentDate: payment.paymentDate.trim()
    };
    onSave(id ? { ...payload, id } : payload);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden border border-slate-200 my-8">
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-5 h-5 text-amber-400" />
            <h3 className="font-bold text-sm sm:text-base">
              {record ? 'Edit FSSAI Certificate Record' : 'Add FSSAI License Certificate'}
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">FIRM NAME *</label>
              <input
                type="text"
                required
                value={form.firmName}
                onChange={(e) => setForm({ ...form, firmName: e.target.value })}
                placeholder="e.g. Maruti Foods & Bakers"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">APPLICANT NAME *</label>
              <input
                type="text"
                required
                value={form.applicantName}
                onChange={(e) => setForm({ ...form, applicantName: e.target.value })}
                placeholder="Applicant full name"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">ADDRESS</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Business address"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ACTIVITY</label>
              <input
                type="text"
                value={form.activity}
                onChange={(e) => setForm({ ...form, activity: e.target.value })}
                placeholder="e.g. Manufacturing / Trading / Retail"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">EMAIL ID</label>
              <input
                type="email"
                value={form.emailId}
                onChange={(e) => setForm({ ...form, emailId: e.target.value })}
                placeholder="firm@email.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">MOBILE NO. *</label>
              <input
                type="tel"
                required
                maxLength={10}
                pattern="\d{10}"
                value={form.mobNo}
                onChange={(e) => setForm({ ...form, mobNo: e.target.value })}
                placeholder="10 digit mobile number"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">USER ID *</label>
              <input
                type="text"
                required
                value={form.userId}
                onChange={(e) => setForm({ ...form, userId: e.target.value })}
                placeholder="FSSAI User ID / License No."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">PASSWORD *</label>
              <input
                type="text"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="FSSAI portal password"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-bold text-slate-700 mb-1">ISSUE DATE (DD/MM/YYYY)</label>
              <DateInputDDMMYYYY
                value={form.issueDate}
                onChange={(val) => setForm({ ...form, issueDate: val })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">VALID DATE (DD/MM/YYYY)</label>
              <DateInputDDMMYYYY
                value={form.validDate}
                onChange={(val) => setForm({ ...form, validDate: val })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">REGISTRATION TYPE</label>
              <select
                value={form.registrationType}
                onChange={(e) => setForm({ ...form, registrationType: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white focus:ring-2 focus:ring-amber-500 focus:outline-none"
              >
                <option value="">Select…</option>
                <option value="Registration">Registration</option>
                <option value="State">State</option>
                <option value="Central">Central</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">OTHER / NOTES (Optional)</label>
            <textarea
              rows={3}
              value={form.notes || ''}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Add any additional notes (leave empty if not required)"
              className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
          </div>

          <PaymentFieldsSection payment={payment} onChange={setPayment} />

          {record?.id && (
            <PaymentHistorySection
              entityType="fssai"
              recordId={record.id}
              history={record.paymentHistory || []}
              notify={notify}
              onUpdated={(updated) => {
                setPayment({
                  feesRs: String(updated.feesRs ?? 0),
                  paymentMode: updated.paymentMode || '',
                  paymentStatus: updated.paymentStatus || 'Pending',
                  paymentDate: formatToDDMMYYYY(updated.paymentDate || '')
                });
                onRecordUpdated?.(updated);
              }}
            />
          )}

          <div className="pt-4 border-t border-slate-100 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-600 rounded-xl font-medium hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-semibold border border-slate-800"
            >
              Save FSSAI Record
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
