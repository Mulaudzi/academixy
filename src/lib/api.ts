/**
 * API Service - Centralized API client for Academixy
 * Updated to use 13-character code identifiers instead of numeric IDs
 */

// Dynamically determine API base URL to avoid CORS issues
const getApiBaseUrl = () => {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '');
  }
  // In local development (localhost or 127.0.0.1), use local API
  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.includes('localhost')) {
      return '/api';
    }
    // In production, use the same origin as the current page
    if (hostname.includes('academixy.com')) {
      return `${window.location.origin}/api`;
    }
  }
  // Fallback for development or preview environments
  return '/api';
};

const API_BASE_URL = getApiBaseUrl();

export async function fetchPrivateFile(path: string, contentType: string, signal: AbortSignal): Promise<Blob> {
  const token = api.getToken();
  if (!token) throw new Error('Sign in to open this file.');
  const response = await fetch(API_BASE_URL + path, { headers: { Authorization: 'Bearer ' + token }, signal });
  if (!response.ok) {
    const error = await response.json().catch((): null => null);
    throw new Error(typeof error?.message === 'string' ? error.message : 'The file is unavailable.');
  }
  if (response.headers.get('Content-Type')?.split(';')[0] !== contentType) throw new Error('The server returned an unexpected file format.');
  const file = await response.blob();
  if (signal.aborted || api.getToken() !== token) throw new DOMException('The active session changed.', 'AbortError');
  return file;
}

export function saveDownload(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function downloadLearningPdf(path: string, name: string, signal: AbortSignal) {
  const token = api.getToken();
  const file = await fetchPrivateFile(path, 'application/pdf', signal);
  if (!signal.aborted && api.getToken() === token) saveDownload(file, name);
}

interface ApiResponse<T = unknown> {
  success: boolean;
  message: string;
  data: T;
}
export class ApiError extends Error {
  constructor(message:string,public readonly status:number,public readonly data:unknown){super(message);this.name='ApiError';}
}

interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  params?: Record<string, string | number | undefined>;
}

// Helper to convert IDs to codes in request body
const convertIdsToCodesInBody = (body: unknown, codeMap: Record<string, string> = {}): unknown => {
  if (!body || typeof body !== 'object') return body;
  
  const converted: Record<string, unknown> = { ...body };
  
  // Define ID to code field mappings
  const idToCodMap: Record<string, string> = {
    'id': 'code',
    'student_id': 'student_code',
    'teacher_id': 'teacher_code',
    'parent_id': 'parent_code',
    'staff_id': 'staff_code',
    'class_id': 'class_code',
    'subject_id': 'subject_code',
    'school_id': 'school_code',
    'user_id': 'user_code',
    'exam_id': 'exam_code',
    'assignment_id': 'assignment_code',
    'invoice_id': 'invoice_code',
    'payment_id': 'payment_code',
    'event_id': 'event_code',
    'room_id': 'room_code',
    'route_id': 'route_code',
    'vehicle_id': 'vehicle_code',
    ...codeMap
  };
  
  Object.keys(converted).forEach(key => {
    if (idToCodMap[key] && typeof converted[key] === 'number') {
      // If we have a numeric ID, keep it for backend processing
      // The CodeToIdConverter middleware will handle code->ID conversion
      // We don't modify it here for POST/PUT requests
    }
  });
  
  return converted;
};

class ApiService {
  private baseUrl: string = API_BASE_URL;

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setToken(token: string) {
    this.exitSchoolTestRole();
    this.clearOwnerSchool();
    localStorage.setItem('auth_token', token);
  }

  getToken(): string | null {
    const token = localStorage.getItem('auth_token');
    return token ? this.getSchoolTestToken() ?? this.getOwnerSchoolToken() ?? token : null;
  }

  clearToken() {
    this.exitSchoolTestRole();
    this.clearOwnerSchool();
    localStorage.removeItem('auth_token');
    localStorage.removeItem('refresh_token');
  }

  getSchoolTestToken(): string | null {
    try { return sessionStorage.getItem('academixy_school_test_token'); }
    catch { return null; }
  }

  exitSchoolTestRole() {
    try { sessionStorage.removeItem('academixy_school_test_token'); }
    catch { /* The ordinary sign-in remains usable with storage disabled. */ }
  }

  getOwnerSchoolToken(): string | null {
    try { return sessionStorage.getItem('academixy_owner_school_token'); }
    catch { return null; }
  }

  clearOwnerSchool() {
    try { sessionStorage.removeItem('academixy_owner_school_token'); }
    catch { /* The ordinary sign-in remains available. */ }
  }

  async openOwnerSchool(schoolId: number) {
    const original = localStorage.getItem('auth_token');
    if (!original || this.getSchoolTestToken() || this.getOwnerSchoolToken()) throw new Error('Return to the platform workspace first.');
    const { data } = await this.post<{token:string;school_id:number}>('/auth/open-school', { school_id: schoolId });
    if (original !== localStorage.getItem('auth_token') || this.getSchoolTestToken() || this.getOwnerSchoolToken()) {
      throw new Error('Your sign-in changed. Try again.');
    }
    if (typeof data?.token !== 'string' || Number(data.school_id) !== schoolId) throw new Error('School access could not be confirmed.');
    sessionStorage.setItem('academixy_owner_school_token', data.token);
  }

  async closeOwnerSchool() {
    const current=this.getOwnerSchoolToken();
    try {
      if (this.getOwnerSchoolToken()) await this.post('/auth/close-school', {});
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) throw error;
    }
    if(current!==this.getOwnerSchoolToken()) throw new Error("Your workspace changed.");
    this.clearOwnerSchool();
  }

  // Explicit recovery only. Never replay the request that received a 401.
  async reopenCampus(school: number, user: number) {
    const expired = this.getOwnerSchoolToken();
    const original = localStorage.getItem('auth_token');
    if (!original || !expired || this.getSchoolTestToken()) throw new Error('Sign in again.');
    const response = await fetch(API_BASE_URL + '/auth/open-school', {
      method: 'POST', redirect:'error', cache:'no-store',
      headers:{Authorization:'Bearer '+original,'Content-Type':'application/json'},
      body:JSON.stringify({school_id:school,expected_owner:user})
    });
    if (!response.ok) throw new Error('Please sign in again to check your school access.');
    const {data}=await response.json();
    if (this.getToken()!==expired || original!==localStorage.getItem('auth_token') ||
        typeof data?.token!=='string' || !data.token || Number(data.school_id)!==school) throw new Error('Your workspace changed.');
    sessionStorage.setItem('academixy_owner_school_token',data.token);
  }

  async startSchoolTestRole(role: string, school?:number) {
    const ownerToken = localStorage.getItem('auth_token');
    const campus = this.getOwnerSchoolToken();
    if (!ownerToken || (campus && !school)) throw new Error('Return to your original workspace before testing roles.');
    // A deliberate role switch is authorized by the original session. Ordinary
    // requests keep using the current preview token until this switch succeeds.
    const preview = this.getSchoolTestToken();
    const result = await this.post<{ token: string }>('/auth/test-role', { role, school_id:school });
    if (typeof result.data?.token !== 'string') throw new Error('This school test role is unavailable.');
    if (ownerToken !== localStorage.getItem('auth_token') || campus !== this.getOwnerSchoolToken() || preview !== this.getSchoolTestToken()) {
      throw new Error('Your sign-in changed. Try again.');
    }
    if (campus) {
      await this.closeOwnerSchool();
      if (ownerToken !== localStorage.getItem('auth_token') || this.getSchoolTestToken()) throw new Error('Your session changed.');
    }
    sessionStorage.setItem('academixy_school_test_token', result.data.token);
  }

  async request<T = unknown>(endpoint: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
    endpoint = endpoint.replace(/^\/api(?=\/)/, '');
    const { method = 'GET', body, params, signal, headers: suppliedHeaders = {} } = options;
    
    let url = `${API_BASE_URL}${endpoint}`;
    
    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.append(key, String(value));
        }
      });
      const queryString = searchParams.toString();
      if (queryString) {
        url += `?${queryString}`;
      }
    }

    const headers = new Headers({ 'Content-Type': 'application/json' });
    for (const [name, value] of Object.entries(suppliedHeaders)) {
      // Normalize/validate each field before merging case-insensitively.
      new Headers([[name, value]]).forEach((headerValue, headerName) => {
        // Authentication and active-school selection remain session/server authority.
        if (headerName === 'authorization' || headerName === 'proxy-authorization' ||
            headerName.startsWith('x-school-') || headerName.startsWith('x-tenant-') ||
            headerName === 'x-actor-id' || headerName === 'x-user-id' ||
            headerName === 'x-role' || headerName === 'x-role-id') return;
        const previous = headers.get(headerName);
        if (headerName === 'idempotency-key' && previous !== null && previous !== headerValue) {
          throw new Error('Conflicting Idempotency-Key headers');
        }
        headers.set(headerName, headerValue);
      });
    }
    if (body instanceof FormData) headers.delete('content-type');

    const token = endpoint === '/auth/test-role' ? localStorage.getItem('auth_token') : this.getToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    try {
      const response = await fetch(url, {
        method,
        signal,
        headers,
        body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
      });

      if (response.status===401 && token && !signal?.aborted && token===this.getToken()
          && !['/auth/login','/auth/logout','/auth/close-school','/auth/refresh'].includes(endpoint)) {
        window.dispatchEvent(new Event('academixy:session-ended'));
        throw new ApiError('Your session ended. Reopen your workspace to continue.',401,null);
      }
      const responseText = await response.text();
      let data: ApiResponse<T>;
      if (!responseText.trim()) {
        throw new ApiError(
          response.ok ? 'The server returned an empty response.' : 'The server could not complete this request. Please try again.',
          response.status,
          null,
        );
      }
      try {
        data = JSON.parse(responseText) as ApiResponse<T>;
      } catch {
        throw new ApiError(
          'The server returned an invalid response. Please refresh and try again.',
          response.status,
          null,
        );
      }

      if (!response.ok || data.success === false) {
        throw new ApiError(data.message || 'Request failed',response.status,data.data);
      }

      return data;
    } catch (error) {
      if (!signal?.aborted) console.error('API Error:', error);
      throw error;
    }
  }

  // Auth
  get<T = unknown>(endpoint: string, options: Pick<RequestOptions, 'signal'> = {}) { return this.request<T>(endpoint, options); }
  post<T = unknown>(endpoint: string, body?: unknown, options?: Pick<RequestOptions, 'headers'|'signal'>) { return this.request<T>(endpoint, { method: 'POST', body, headers: options?.headers, signal: options?.signal }); }
  put<T = unknown>(endpoint: string, body: unknown, options?: Pick<RequestOptions, 'signal'>) { return this.request<T>(endpoint, { method: 'PUT', body, signal: options?.signal }); }
  delete<T = unknown>(endpoint: string) { return this.request<T>(endpoint, { method: 'DELETE' }); }
  getUploadedFiles<T = unknown>() { return this.request<T>('/uploads/user'); }
  uploadPrivateFile(body: FormData) { return this.request('/uploads/file', {method: 'POST', body}); }
  deleteUploadedFile(id: number) { return this.delete(`/uploads/${id}`); }
  async downloadUploadedFile(id: number): Promise<Blob> {
    const token=this.getToken();
    const response=await fetch(`${API_BASE_URL}/uploads/download/${id}`,{headers:token?{Authorization:`Bearer ${token}`}:{}});
    if(!response.ok) throw new Error('File download refused');
    return response.blob();
  }

  async login(email: string, password: string, signal?: AbortSignal) {
    const response = await this.request<{ token: string; refresh_token: string; user: import('@/contexts/AuthContext').User }>('/auth/login', {
      method: 'POST', signal,
      body: { email, password }
    });
    if (signal?.aborted) throw new DOMException('Login cancelled', 'AbortError');
    if (response.success && response.data.token) {
      this.setToken(response.data.token);
      if(response.data.refresh_token)localStorage.setItem('refresh_token',response.data.refresh_token);
    }
    return response;
  }

  async register(data: { email: string; password: string; first_name: string; last_name: string; role?: string }) {
    return this.request('/auth/register', { method: 'POST', body: data });
  }

  async logout() {
    const access = localStorage.getItem('auth_token');
    if (!access) return;
    await fetch(API_BASE_URL + '/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + access },
      body: JSON.stringify({ refresh_token: localStorage.getItem('refresh_token') }),
      keepalive: true,
    });
  }

  async me(signal?: AbortSignal) {
    return this.request<import('@/contexts/AuthContext').User>('/auth/me', {signal});
  }

  // Students - Updated to use student_code instead of numeric ID
  async getStudents(params?: { page?: number; limit?: number; search?: string; class_code?: string }) {
    return this.request('/students', { params });
  }

  async getStudent(code: string | number) {
    return this.request(`/students/${code}`);
  }

  async getStudentParents(code: string | number) {
    return this.request(`/students/${code}/parents`);
  }

  async createStudent(data: unknown) {
    return this.request('/students', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateStudent(code: string | number, data: unknown) {
    return this.request(`/students/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteStudent(code: string | number) {
    return this.request(`/students/${code}`, { method: 'DELETE' });
  }

  // Parents - Updated to use parent_code
  async getParents(params?: { page?: number; limit?: number; search?: string }) {
    return this.request('/parents', { params });
  }

  async getParent(code: string | number) {
    return this.request(`/parents/${code}`);
  }

  async createParent(data: unknown) {
    return this.request('/parents', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateParent(code: string | number, data: unknown) {
    return this.request(`/parents/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteParent(code: string | number) {
    return this.request(`/parents/${code}`, { method: 'DELETE' });
  }

  async linkParentToStudent(parentCode: string, data: { student_id: number; relation: string }) {
    return this.request(`/parents/${parentCode}/link-student`, { method: 'POST', body: data });
  }

  // Teachers - Updated to use teacher_code
  async getTeachers(params?: { page?: number; limit?: number; search?: string }) {
    return this.request('/teachers', { params });
  }

  async getTeacher(code: string | number) {
    return this.request(`/teachers/${code}`);
  }

  async createTeacher(data: unknown) {
    return this.request('/teachers', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateTeacher(code: string | number, data: unknown) {
    return this.request(`/teachers/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteTeacher(code: string | number) {
    return this.request(`/teachers/${code}`, { method: 'DELETE' });
  }

  // Staff - Updated to use staff_code
  async getStaff(params?: { page?: number; limit?: number; search?: string; department?: string }) {
    return this.request('/staff', { params });
  }

  async getStaffMember(code: string | number) {
    return this.request(`/staff/${code}`);
  }

  async createStaff(data: unknown) {
    return this.request('/staff', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateStaff(code: string | number, data: unknown) {
    return this.request(`/staff/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteStaff(code: string | number) {
    return this.request(`/staff/${code}`, { method: 'DELETE' });
  }

  // Drivers
  async getDrivers(params?: { page?: number; limit?: number; search?: string }) {
    return this.request('/drivers', { params });
  }

  async getDriver(code: string) {
    return this.request(`/drivers/${code}`);
  }

  async createDriver(data: unknown) {
    return this.request('/drivers', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateDriver(code: string, data: unknown) {
    return this.request(`/drivers/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteDriver(code: string) {
    return this.request(`/drivers/${code}`, { method: 'DELETE' });
  }

  // Schools - Updated to use school_code
  async getSchools(params?: { page?: number; limit?: number; search?: string }) {
    return this.request('/schools', { params });
  }

  async getSchool(code: string) {
    return this.request(`/schools/${code}`);
  }

  async createSchool(data: unknown) {
    return this.request('/schools', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateSchool(code: string, data: unknown) {
    return this.request(`/schools/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteSchool(code: string) {
    return this.request(`/schools/${code}`, { method: 'DELETE' });
  }

  // Classes - Updated to use class_code
  async getClasses(params?: { page?: number; school_id?: number; school_code?: string }) {
    return this.request('/classes', { params });
  }

  async getClass(code: string) {
    return this.request(`/classes/${code}`);
  }

  async createClass(data: unknown) {
    return this.request('/classes', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateClass(code: string, data: unknown) {
    return this.request(`/classes/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteClass(code: string) {
    return this.request(`/classes/${code}`, { method: 'DELETE' });
  }

  // Subjects - Updated to use subject_code
  async getSubjects(params?: { school_code?: string; search?: string }) {
    return this.request('/subjects', { params });
  }

  async getSubject(code: string) {
    return this.request(`/subjects/${code}`);
  }

  async createSubject(data: unknown) {
    return this.request('/subjects', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateSubject(code: string, data: unknown) {
    return this.request(`/subjects/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteSubject(code: string) {
    return this.request(`/subjects/${code}`, { method: 'DELETE' });
  }

  // Attendance
  async getAttendance(params?: { date?: string; class_code?: string; student_code?: string }) {
    return this.request('/attendance', { params });
  }

  async markAttendance(data: unknown) {
    return this.request('/attendance', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async bulkMarkAttendance(data: unknown) {
    return this.request('/attendance/bulk', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  // Exams - Updated to use exam_code
  async getExams(params?: { page?: number; limit?: number; search?: string; class_code?: string; subject_code?: string }) {
    return this.request('/exams', { params });
  }

  async getExam(code: string) {
    return this.request(`/exams/${code}`);
  }

  async createExam(data: unknown) {
    return this.request('/exams', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateExam(code: string, data: unknown) {
    return this.request(`/exams/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteExam(code: string) {
    return this.request(`/exams/${code}`, { method: 'DELETE' });
  }

  async enterMarks(examCode: string, marks: unknown[]) {
    return this.request(`/exams/${examCode}/marks`, { method: 'POST', body: { marks } });
  }

  // Grades
  async getGrades(params?: { page?: number; limit?: number; search?: string; student_code?: string; class_code?: string; subject_code?: string; term?: number; year?: number }) {
    return this.request('/grades', { params });
  }

  async getGrade(code: string) {
    return this.request(`/grades/${code}`);
  }

  async createGrade(data: unknown) {
    return this.request('/grades', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateGrade(code: string, data: unknown) {
    return this.request(`/grades/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteGrade(code: string) {
    return this.request(`/grades/${code}`, { method: 'DELETE' });
  }

  async getStudentReport(studentCode: string | number, params?: { term?: number; year?: number }) {
    return this.request(`/grades/student/${studentCode}`, { params });
  }

  async getClassReport(classCode: string, params?: { term?: number; year?: number }) {
    return this.request(`/grades/class/${classCode}`, { params });
  }

  // Assignments - Updated to use assignment_code
  async getAssignments(params?: { class_code?: string; subject_code?: string; status?: string }) {
    return this.request('/assignments', { params });
  }

  async getAssignment(code: string) {
    return this.request(`/assignments/${code}`);
  }

  async createAssignment(data: unknown) {
    return this.request('/assignments', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async submitAssignment(assignmentCode: string, data: unknown) {
    return this.request(`/assignments/${assignmentCode}/submit`, { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  // Tasks
  async getTasks(params?: { status?: string; priority?: string; assignee_code?: string }) {
    return this.request('/tasks', { params });
  }

  async getTask(id: number) {
    return this.request(`/tasks/${id}`);
  }

  async createTask(data: unknown) {
    return this.request('/tasks', { method: 'POST', body: data });
  }

  async updateTask(id: number, data: unknown) {
    return this.request(`/tasks/${id}`, { method: 'PUT', body: data });
  }

  async deleteTask(id: number) {
    return this.request(`/tasks/${id}`, { method: 'DELETE' });
  }

  // Timetable
  async getTimetable(params?: { class_code?: string; teacher_code?: string; day?: string }) {
    return this.request('/timetable', { params });
  }

  async createTimetableEntry(data: unknown) {
    return this.request('/timetable', { method: 'POST', body: data });
  }

  // Finance
  async getInvoices(params?: { page?: number; limit?: number; search?: string; student_id?: number; status?: string }) {
    return this.request('/invoices', { params });
  }

  async getInvoice(code: string) {
    return this.request(`/invoices/${code}`);
  }

  async createInvoice(data: unknown) {
    return this.request('/invoices', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updateInvoice(code: string, data: unknown) {
    return this.request(`/invoices/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deleteInvoice(code: string) {
    return this.request(`/invoices/${code}`, { method: 'DELETE' });
  }

  async issueInvoice(code: string | number) {
    return this.request(`/invoices/${code}/issue`, { method: 'POST' });
  }

  async getPayments<T = unknown>(params?: { page?: number; limit?: number; search?: string; student_id?: number; status?: string; start_date?: string; end_date?: string }) {
    return this.request<T>('/payments', { params });
  }

  async getPayment<T = unknown>(code: string, signal?: AbortSignal) {
    return this.request<T>(`/payments/${encodeURIComponent(code)}`, { signal });
  }

  async downloadPaymentReceipt(code: string, signal: AbortSignal): Promise<Blob> {
    const headers = new Headers({ Accept: 'application/pdf' });
    const token = this.getToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetch(`${this.baseUrl}/payments/${encodeURIComponent(code)}`, {
      headers, signal, cache: 'no-store', redirect: 'error',
    });
    if (!response.ok || response.headers.get('content-type')?.split(';')[0].trim() !== 'application/pdf') {
      throw new Error('The payment receipt could not be downloaded.');
    }
    const pdf = await response.blob();
    if (await pdf.slice(0, 5).text() !== '%PDF-') {
      throw new Error('The payment receipt could not be downloaded.');
    }
    return pdf;
  }

  async createPayment(data: unknown) {
    return this.request('/payments', { method: 'POST', body: convertIdsToCodesInBody(data) });
  }

  async updatePayment(code: string, data: unknown) {
    return this.request(`/payments/${code}`, { method: 'PUT', body: convertIdsToCodesInBody(data) });
  }

  async deletePayment(code: string) {
    return this.request(`/payments/${code}`, { method: 'DELETE' });
  }

  async refundPayment(code: string, reason: string) {
    return this.request(`/payments/${code}/refund`, { method: 'POST', body: { reason } });
  }

  // Library
  async getBooks(params?: { search?: string; category?: string; school_id?: number }) {
    return this.request('/library/books', { params });
  }

  async getBookIssues(params?: { status?: string; school_id?: number }) {
    return this.request('/library/issues', { params });
  }

  async getLibraryStats(schoolId: number) {
    return this.request(`/library/stats/${schoolId}`);
  }

  async addBook(data: unknown) {
    return this.request('/library/books', { method: 'POST', body: data });
  }

  async updateBook(id: string, data: unknown) {
    return this.request(`/library/books/${id}`, { method: 'PUT', body: data });
  }

  async issueBook(data: unknown) {
    return this.request('/library/issue', { method: 'POST', body: data });
  }

  async returnBook(issueId: number) {
    return this.request(`/library/return/${issueId}`, { method: 'POST' });
  }

  // Transport
  async getRoutes(params?: { school_id?: number }) {
    return this.request('/transport/routes', { params });
  }

  async getVehicles(params?: { school_id?: number }) {
    return this.request('/transport/vehicles', { params });
  }

  async getTransportStats(schoolId: number) {
    return this.request(`/transport/stats/${schoolId}`);
  }

  async addVehicle(data: unknown) {
    return this.request('/transport/vehicles', { method: 'POST', body: data });
  }

  async updateVehicle(id: string, data: unknown) {
    return this.request(`/transport/vehicles/${id}`, { method: 'PUT', body: data });
  }

  async addRoute(data: unknown) {
    return this.request('/transport/routes', { method: 'POST', body: data });
  }

  async updateRoute(id: string, data: unknown) {
    return this.request(`/transport/routes/${id}`, { method: 'PUT', body: data });
  }

  async assignStudentToTransport(data: unknown) {
    return this.request('/transport/assign', { method: 'POST', body: data });
  }

  // Payroll
  async getPayrollRecords(params?: { period?: string; employee_type?: string; school_id?: number }) {
    return this.request('/payroll/records', { params });
  }

  async getPayrollPeriods(params?: { school_id?: number }) {
    return this.request('/payroll/periods', { params });
  }

  async getPayrollStats(params?: { period?: string; school_id?: number }) {
    return this.request('/payroll/stats', { params });
  }

  async runPayroll(data: { period: string; pay_date: string }) {
    return this.request('/payroll/run', { method: 'POST', body: data });
  }

  async getPayslip(recordId: number) {
    return this.request(`/payroll/payslip/${recordId}`);
  }

  // Health
  async getHealthRecords(params?: { student_id?: number; type?: string }) {
    return this.request('/health-records', { params });
  }

  async createHealthRecord(data: unknown) {
    return this.request('/health-records', { method: 'POST', body: data });
  }

  // Discipline
  async getDisciplineRecords(params?: { student_code?: string; status?: string }) {
    return this.request('/discipline', { params });
  }

  async getDisciplineRecord(id: number) {
    return this.request(`/discipline/${id}`);
  }

  async createDisciplineRecord(data: unknown) {
    return this.request('/discipline', { method: 'POST', body: data });
  }

  async updateDisciplineRecord(id: number, data: unknown) {
    return this.request(`/discipline/${id}`, { method: 'PUT', body: data });
  }

  async resolveDisciplineRecord(id: number, notes: string) {
    return this.request(`/discipline/${id}/resolve`, { method: 'POST', body: { resolution_notes: notes } });
  }

  async markDisciplineParentNotified(id: number) {
    return this.request(`/discipline/${id}/mark-parent-notified`, { method: 'POST' });
  }

  // Timetable additional methods
  async getTimetableSlot(id: number) {
    return this.request(`/timetable/${id}`);
  }

  async updateTimetableEntry(id: number, data: unknown) {
    return this.request(`/timetable/${id}`, { method: 'PUT', body: data });
  }

  async deleteTimetableEntry(id: number) {
    return this.request(`/timetable/${id}`, { method: 'DELETE' });
  }

  // Reports
  async getReportTemplates(params?: { school_id?: number; category?: string }) {
    return this.request('/reports/templates', { params });
  }

  async generateReport(templateId: number, params: unknown) {
    return this.request(`/reports/generate/${templateId}`, { method: 'POST', body: params });
  }

  async getReportStats(schoolId: number) {
    return this.request(`/reports/stats/${schoolId}`);
  }

  async saveReport(data: unknown) {
    return this.request('/reports', { method: 'POST', body: data });
  }

  // Analytics
  async getAnalyticsData(params: { school_id: number; type: string; time_range?: string }) {
    return this.request('/analytics/data', { params });
  }

  async getAnalyticsPredictions(schoolId: number) {
    return this.request(`/analytics/predictions/${schoolId}`);
  }

  // Settings
  async getSchoolSettings(schoolId: number, signal?: AbortSignal) {
    return this.request(`/settings/school/${schoolId}`, {signal});
  }

  async getSchoolReadiness<T = unknown>(schoolId: number, signal?: AbortSignal) {
    return this.request<T>(`/settings/school/${schoolId}/readiness`, {signal});
  }

  async updateSchoolSettings(schoolId: number, data: unknown) {
    return this.request(`/settings/school/${schoolId}`, { method: 'PUT', body: data });
  }

  async uploadSchoolLogo(schoolId: number, file: File) {
    const body = new FormData(); body.set('file', file);
    return this.request<{url:string;width:number;height:number;size:number}>(`/settings/school/${schoolId}/logo`, { method: 'POST', body });
  }

  async deleteSchoolLogo(schoolId: number) {
    return this.request<{url:null}>(`/settings/school/${schoolId}/logo`, { method: 'DELETE' });
  }

  async getNotificationSettings() {
    return this.request('/settings/notifications');
  }

  async updateNotificationSettings(data: unknown) {
    return this.request('/settings/notifications', { method: 'PUT', body: data });
  }

  async getSecuritySettings(schoolId: number, signal?: AbortSignal) {
    return this.request(`/settings/security/${schoolId}`, {signal});
  }

  async updateSecuritySettings(schoolId: number, data: unknown) {
    return this.request(`/settings/security/${schoolId}`, { method: 'PUT', body: data });
  }

  async getCustomFields(schoolId: number) {
    return this.request(`/settings/custom-fields/${schoolId}`);
  }

  async createCustomField(data: unknown) {
    return this.request('/settings/custom-fields', { method: 'POST', body: data });
  }

  async deleteCustomField(id: number) {
    return this.request(`/settings/custom-fields/${id}`, { method: 'DELETE' });
  }

  // Events
  async getEvents(params?: { school_id?: number; start_date?: string; end_date?: string; event_type?: string }) {
    return this.request('/events', { params });
  }

  async getEvent(id: number) {
    return this.request(`/events/${id}`);
  }

  async createEvent(data: unknown) {
    return this.request('/events', { method: 'POST', body: data });
  }

  // Alumni
  async getAlumni(params?: { search?: string; graduation_year?: number }) {
    return this.request('/alumni', { params });
  }

  async createAlumni(data: unknown) {
    return this.request('/alumni', { method: 'POST', body: data });
  }

  // Chat
  async getChatThreads(signal?: AbortSignal) {
    return this.request('/chat/threads', {signal});
  }

  async getChatMessages(threadId: number, params?: { limit?: number; before?: number }, signal?: AbortSignal) {
    return this.request(`/chat/threads/${threadId}/messages`, { params, signal });
  }

  async sendChatMessage(threadId: number, message: string, attachment?: string) {
    return this.request(`/chat/threads/${threadId}/messages`, { method: 'POST', body: { message, attachment } });
  }

  async createChatThread(participantIds: number[], name?: string) {
    return this.request('/chat/threads', { method: 'POST', body: { participant_ids: participantIds, name } });
  }

  async getChatParticipants<T = unknown>(signal?: AbortSignal) { return this.request<T>('/chat/participants',{signal}); }

  // Communication
  async getTemplates<T = unknown>() {
    return this.request<T>('/templates');
  }

  async getTemplatePlaceholders<T = unknown>() { return this.request<T>('/templates/placeholders'); }

  async getCommunicationDeliveryStatus<T = {enabled:boolean;mode:'provider'|'draft_only'|'configuration_required';channels:{sms:boolean;email:boolean}}>() { return this.request<T>('/communication/delivery-status'); }

  async createTemplate(data: unknown) {
    return this.request('/templates', { method: 'POST', body: data });
  }

  async updateTemplate(id: number, data: unknown) {
    return this.request(`/templates/${id}`, { method: 'PUT', body: data });
  }

  async deleteTemplate(id: number) {
    return this.request(`/templates/${id}`, { method: 'DELETE' });
  }

  async sendBulkMessage(data: unknown) {
    return this.request('/messaging/send', { method: 'POST', body: data });
  }

  async getSmsLogs(params?: { school_id?: number }) {
    return this.request('/logs/sms', { params });
  }

  async getEmailLogs(params?: { school_id?: number }) {
    return this.request('/logs/email', { params });
  }

  // Reports & Analytics
  async getDashboardStats(schoolId: number) {
    return this.request(`/dashboard/stats/${schoolId}`);
  }

  async getAttendanceReport(params: { school_id: number; start_date: string; end_date: string; class_code?: string }) {
    return this.request('/reports/attendance', { params });
  }

  async getFinancialReport(params: { school_id: number; start_date: string; end_date: string }) {
    return this.request('/reports/financial', { params });
  }

  async getAcademicReport(params: { school_id: number; term?: number; year?: number; class_code?: string }) {
    return this.request('/reports/academic', { params });
  }

  // Admissions
  async getAdmissions(params?: { status?: string; school_id?: number }) {
    return this.request('/admissions', { params });
  }

  async getAdmission(id: number) {
    return this.request(`/admissions/${id}`);
  }

  async submitAdmission(data: unknown) {
    return this.request('/admissions', { method: 'POST', body: data });
  }

  async updateAdmissionStatus(id: number, status: string, notes?: string) {
    return this.request(`/admissions/${id}/status`, { method: 'PUT', body: { status, notes } });
  }

  async enrollAdmission(id: number) {
    return this.request(`/admissions/${id}/enroll`, { method: 'POST' });
  }

  // Dashboard Metrics (Role-specific)
  async getDashboardMetrics(role: string, schoolId?: number) {
    return this.request(`/dashboard/${role}/metrics`, { params: { school_id: schoolId } });
  }

  async getUnreadMessages(signal?: AbortSignal) {
    return this.request('/messages/unread', { signal });
  }

  async getRecentActivity(limit?: number, signal?: AbortSignal) {
    return this.request('/dashboard/activity', { params: { limit }, signal });
  }

  // Check associations before deletion
  async checkAssociations(entityType: string, entityId: number | string) {
    return this.request(`/${entityType}s/${entityId}/associations`);
  }

  // Generic delete method
  async deleteResource(endpoint: string) {
    return this.request(endpoint, { method: 'DELETE' });
  }

  // Delete methods for specific resources
  async deleteBook(id: string) {
    return this.request(`/library/books/${id}`, { method: 'DELETE' });
  }

  async deleteVehicle(id: string) {
    return this.request(`/transport/vehicles/${id}`, { method: 'DELETE' });
  }

  async deleteRoute(id: string) {
    return this.request(`/transport/routes/${id}`, { method: 'DELETE' });
  }

  async deleteAlumni(id: string) {
    return this.request(`/alumni/${id}`, { method: 'DELETE' });
  }

  async deleteHealthRecord(studentId: number) {
    return this.request(`/health-records/${studentId}`, { method: 'DELETE' });
  }

  async deleteDisciplineRecord(id: number) {
    return this.request(`/discipline/${id}`, { method: 'DELETE' });
  }

  async deleteEvent(id: number) {
    return this.request(`/events/${id}`, { method: 'DELETE' });
  }

  // Notifications
  async getNotifications<T = unknown>(params?: { limit?: number }) {
    return this.request<T>('/notifications', { params });
  }

  async markNotificationRead(id: number) {
    return this.request(`/notifications/${id}/read`, { method: 'POST' });
  }

  async markAllNotificationsRead() {
    return this.request('/notifications/read-all', { method: 'POST' });
  }
  async deleteNotification(id:number|string){return this.delete(`/notifications/${id}`);}
  async clearNotifications(){return this.delete('/notifications');}

  // Setup/Seed
  async seedDatabase() {
    return this.request('/setup/seed', { method: 'POST' });
  }

  // User Profile Management
  async updateUserProfile(userId: number, data: unknown) {
    return this.request(`/users/${userId}/profile`, { method: 'PUT', body: data });
  }

  async getUserProfile<T = unknown>(userId: number, signal?: AbortSignal) {
    return this.request<T>(`/users/${userId}/profile`, {signal});
  }

  async uploadUserAvatar(userId: number, photo: FormData, signal?: AbortSignal) {
    return this.request<{id:number;url:string;size:number;width:number;height:number}>(`/users/${userId}/avatar`,{method:'POST',body:photo,signal});
  }

  async getTutorialProgress(signal?: AbortSignal) {
    return this.request<{tutorials:Record<string,{step:number;status:'active'|'completed'|'skipped';updated_at?:string}>}>('/tutorials/progress',{signal});
  }

  async saveTutorialProgress(data:{tutorial_key:string;step:number;status:'active'|'completed'|'skipped'}) {
    return this.request('/tutorials/progress',{method:'PUT',body:data});
  }

  async uploadProfileImage(userId: number, file: File) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('user_id', userId.toString());
    formData.append('type', 'avatar');
    
    return this.request('/upload', { 
      method: 'POST', 
      body: formData,
    });
  }
}

export const api = new ApiService();
export default api;
