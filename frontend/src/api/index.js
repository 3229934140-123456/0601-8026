import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000
});

api.interceptors.response.use(
  response => response.data,
  error => {
    console.error('API Error:', error);
    return Promise.reject(error);
  }
);

export const certApi = {
  getList: (params) => api.get('/certificates', { params }),
  getStats: () => api.get('/certificates/stats'),
  getById: (id) => api.get(`/certificates/${id}`),
  upload: (data) => api.post('/certificates/upload', data),
  request: (data) => api.post('/certificates/request', data),
  scanAll: () => api.post('/certificates/scan'),
  scanSingle: (id) => api.post(`/certificates/${id}/scan`),
  deploy: (id, data) => api.post(`/certificates/${id}/deploy`, data),
  validateCSR: (csrContent) => api.post('/certificates/validate/csr', { csrContent }),
  validateCertKey: (certContent, keyContent) => api.post('/certificates/validate/cert-key', { certContent, keyContent }),
  getScanHistory: (id, limit = 50) => api.get(`/certificates/${id}/scan-history`, { params: { limit } }),
  getDeployHistory: (id, limit = 50) => api.get(`/certificates/${id}/deploy-history`, { params: { limit } }),
  update: (id, data) => api.put(`/certificates/${id}`, data),
  delete: (id) => api.delete(`/certificates/${id}`)
};

export const serverApi = {
  getList: () => api.get('/servers'),
  getById: (id) => api.get(`/servers/${id}`),
  create: (data) => api.post('/servers', data)
};

export const workOrderApi = {
  getList: (params) => api.get('/workorders', { params }),
  getStats: () => api.get('/workorders/stats'),
  getById: (id) => api.get(`/workorders/${id}`),
  create: (data) => api.post('/workorders', data),
  update: (id, data) => api.put(`/workorders/${id}`, data),
  resolve: (id, resolution) => api.post(`/workorders/${id}/resolve`, { resolution })
};

export const renewalApi = {
  getList: (params) => api.get('/renewals', { params }),
  check: () => api.post('/renewals/check'),
  complete: (id) => api.post(`/renewals/${id}/complete`)
};

export const reportApi = {
  getDailyReports: (limit = 30) => api.get('/reports/daily', { params: { limit } }),
  generateDaily: () => api.post('/reports/generate/daily'),
  downloadPDF: (date) => `/api/reports/download/pdf?date=${date}`,
  downloadExcel: () => '/api/reports/download/excel',
  getOperations: (params) => api.get('/reports/operations', { params }),
  exportOperations: (params) => {
    const query = new URLSearchParams(params).toString();
    return `/api/reports/operations/export?${query}`;
  }
};

export const notificationApi = {
  getList: (params) => api.get('/notifications', { params }),
  create: (data) => api.post('/notifications', data)
};

export const dashboardApi = {
  getData: () => api.get('/dashboard')
};

export default api;
