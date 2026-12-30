const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
let activeRequestCount = 0;
const loadingListeners = new Set();

const notifyLoadingListeners = () => loadingListeners.forEach(listener => listener(activeRequestCount > 0));

export function subscribeToApiLoading(listener) {
  loadingListeners.add(listener);
  listener(activeRequestCount > 0);
  return () => loadingListeners.delete(listener);
}

async function request(path, options = {}) {
  activeRequestCount += 1;
  notifyLoadingListeners();
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.message || `Request failed (${response.status}).`);
    }

    return payload;
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error('Unable to connect to the server. Please try again.', { cause: error });
  } finally {
    activeRequestCount = Math.max(0, activeRequestCount - 1);
    notifyLoadingListeners();
  }
}

export const api = {
  login: (credentials) => request('/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  }),
  getClients: async () => (await request('/clients')).data,
  saveClient: async (client) => {
    const result = await request(client.id ? `/clients/${client.id}` : '/clients', {
      method: client.id ? 'PUT' : 'POST',
      body: JSON.stringify(client),
    });
    return result.data;
  },
  deleteClient: (id) => request(`/clients/${id}`, { method: 'DELETE' }),
  getFssaiRecords: async () => (await request('/fssai')).data,
  saveFssaiRecord: async (record) => {
    const result = await request(record.id ? `/fssai/${record.id}` : '/fssai', {
      method: record.id ? 'PUT' : 'POST',
      body: JSON.stringify(record),
    });
    return result.data;
  },
  deleteFssaiRecord: (id) => request(`/fssai/${id}`, { method: 'DELETE' }),
  getWhatsappLogs: async () => (await request('/whatsapp/logs')).logs,
  createWhatsappLog: async (log) => (await request('/whatsapp/log', {
    method: 'POST',
    body: JSON.stringify(log),
  })).log,
  sendWhatsappReminder: (clientId) => request('/whatsapp/send-reminder', {
    method: 'POST',
    body: JSON.stringify({ clientId }),
  }),
  clearWhatsappLogs: () => request('/whatsapp/logs', { method: 'DELETE' }),
  getForms: async () => (await request('/forms')).data,
  getAllLicenceRecords: async () => (await request('/all-records')).data,
  globalSearch: async (query) => (await request(`/global-search?q=${encodeURIComponent(query)}`)).data,
  createForm: async (form) => (await request('/forms', { method: 'POST', body: JSON.stringify(form) })).data,
  archiveForm: (key) => request(`/forms/${key}/archive`, { method: 'PUT' }),
  getFormSchema: async (key) => (await request(`/forms/${key}/schema`)).data,
  getFormRecords: async (key, params = {}) => {
    const query = new URLSearchParams(params).toString();
    return (await request(`/forms/${key}/records${query ? `?${query}` : ''}`));
  },
  revealFormCredential: async (key, recordId, fieldKey) => (await request(`/forms/${key}/records/${recordId}/reveal/${fieldKey}`)).data.value,
  saveFormRecord: async (key, record) => (await request(record.recordId ? `/forms/${key}/records/${record.recordId}` : `/forms/${key}/records`, { method: record.recordId ? 'PUT' : 'POST', body: JSON.stringify(record) })).data,
  archiveFormRecord: (key, recordId, restore = false) => request(`/forms/${key}/records/${recordId}/${restore ? 'restore' : 'archive'}`, { method: 'PUT' }),
  deleteFormRecord: (key, recordId) => request(`/forms/${key}/records/${recordId}`, { method: 'DELETE' }),
  importFormRows: (key, rows) => request(`/forms/${key}/import`, { method: 'POST', body: JSON.stringify({ rows }) }),
  getLicenceDashboard: async () => (await request('/dashboard/licences')).data,
  getRecycleBin: async () => (await request('/recycle-bin')).data,
  restoreDeletedRecord: (entityType, id) => request(`/recycle-bin/${entityType}/${encodeURIComponent(id)}/restore`, { method: 'PUT' }),
  permanentDeleteRecord: (entityType, id) => request(`/recycle-bin/${entityType}/${encodeURIComponent(id)}/permanent`, { method: 'DELETE' }),
  addPaymentHistory: (entityType, id, entry) => request(`/payments/${entityType}/${encodeURIComponent(id)}/history`, {
    method: 'POST',
    body: JSON.stringify(entry),
  }),
  deletePaymentHistory: (entityType, id, entryId) => request(`/payments/${entityType}/${encodeURIComponent(id)}/history/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  }),
};
