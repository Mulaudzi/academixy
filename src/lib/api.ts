/**
 * API Service - Centralized API client for Academixy
 */

// Dynamically determine API base URL to avoid CORS issues
const getApiBaseUrl = () => {
  // In production, use the same origin as the current page
  if (typeof window !== 'undefined' && window.location.hostname.includes('academixy.com')) {
    return `${window.location.origin}/api`;
  }
  // Fallback for development or preview environments
  return 'https://www.academixy.com/api';
};

const API_BASE_URL = getApiBaseUrl();

interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: any;
  params?: Record<string, string | number | undefined>;
}

class ApiService {
  private token: string | null = null;
  private baseUrl: string = API_BASE_URL;

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setToken(token: string) {
    this.token = token;
    localStorage.setItem('auth_token', token);
  }

  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem('auth_token');
    }
    return this.token;
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('auth_token');
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
    const { method = 'GET', body, params } = options;
    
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

    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Request failed');
      }

      return data;
    } catch (error) {
      console.error('API Error:', error);
      throw error;
    }
  }

  // Auth
  async login(email: string, password: string) {
    const response = await this.request<{ token: string; refresh_token: string; user: any }>('/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    if (response.success && response.data.token) {
      this.setToken(response.data.token);
    }
    return response;
  }

  async register(data: { email: string; password: string; first_name: string; last_name: string; role?: string }) {
    return this.request('/auth/register', { method: 'POST', body: data });
  }

  async logout() {
    const response = await this.request('/auth/logout', { method: 'POST' });
    this.clearToken();
    return response;
  }

  async me() {
    return this.request('/auth/me');
  }

  // Students
  async getStudents(params?: { page?: number; limit?: number; search?: string; class_id?: number }) {
    return this.request('/students', { params });
  }

  async getStudent(id: number) {
    return this.request(`/students/${id}`);
  }

  async createStudent(data: any) {
    return this.request('/students', { method: 'POST', body: data });
  }

  async updateStudent(id: number, data: any) {
    return this.request(`/students/${id}`, { method: 'PUT', body: data });
  }

  async deleteStudent(id: number) {
    return this.request(`/students/${id}`, { method: 'DELETE' });
  }

  // Parents
  async getParents(params?: { page?: number; limit?: number; search?: string }) {
    return this.request('/parents', { params });
  }

  async getParent(id: number) {
    return this.request(`/parents/${id}`);
  }

  async createParent(data: any) {
    return this.request('/parents', { method: 'POST', body: data });
  }

  async updateParent(id: number, data: any) {
    return this.request(`/parents/${id}`, { method: 'PUT', body: data });
  }

  async linkParentToStudent(parentId: number, data: { student_id: number; relation: string }) {
    return this.request(`/parents/${parentId}/link-student`, { method: 'POST', body: data });
  }

  // Teachers
  async getTeachers(params?: { page?: number; limit?: number; search?: string }) {
    return this.request('/teachers', { params });
  }

  async getTeacher(id: number) {
    return this.request(`/teachers/${id}`);
  }

  async createTeacher(data: any) {
    return this.request('/teachers', { method: 'POST', body: data });
  }

  async updateTeacher(id: number, data: any) {
    return this.request(`/teachers/${id}`, { method: 'PUT', body: data });
  }

  // Staff
  async getStaff(params?: { page?: number; limit?: number; search?: string; department?: string }) {
    return this.request('/staff', { params });
  }

  async getStaffMember(id: number) {
    return this.request(`/staff/${id}`);
  }

  async createStaff(data: any) {
    return this.request('/staff', { method: 'POST', body: data });
  }

  async updateStaff(id: number, data: any) {
    return this.request(`/staff/${id}`, { method: 'PUT', body: data });
  }

  // Classes
  async getClasses(params?: { page?: number; school_id?: number }) {
    return this.request('/classes', { params });
  }

  async getClass(id: number) {
    return this.request(`/classes/${id}`);
  }

  async createClass(data: any) {
    return this.request('/classes', { method: 'POST', body: data });
  }

  // Subjects
  async getSubjects(params?: { school_id?: number; search?: string }) {
    return this.request('/subjects', { params });
  }

  async getSubject(id: number) {
    return this.request(`/subjects/${id}`);
  }

  async createSubject(data: any) {
    return this.request('/subjects', { method: 'POST', body: data });
  }

  // Attendance
  async getAttendance(params?: { date?: string; class_id?: number; student_id?: number }) {
    return this.request('/attendance', { params });
  }

  async markAttendance(data: any) {
    return this.request('/attendance', { method: 'POST', body: data });
  }

  async bulkMarkAttendance(data: any) {
    return this.request('/attendance/bulk', { method: 'POST', body: data });
  }

  // Exams
  async getExams(params?: { class_id?: number; subject_id?: number }) {
    return this.request('/exams', { params });
  }

  async getExam(id: number) {
    return this.request(`/exams/${id}`);
  }

  async createExam(data: any) {
    return this.request('/exams', { method: 'POST', body: data });
  }

  async updateExam(id: number, data: any) {
    return this.request(`/exams/${id}`, { method: 'PUT', body: data });
  }

  async enterMarks(examId: number, marks: any[]) {
    return this.request(`/exams/${examId}/marks`, { method: 'POST', body: { marks } });
  }

  // Grades
  async getGrades(params?: { student_id?: number; class_id?: number; term?: number; year?: number }) {
    return this.request('/grades', { params });
  }

  async getStudentReport(studentId: number, params?: { term?: number; year?: number }) {
    return this.request(`/grades/student/${studentId}`, { params });
  }

  async getClassReport(classId: number, params?: { term?: number; year?: number }) {
    return this.request(`/grades/class/${classId}`, { params });
  }

  // Assignments
  async getAssignments(params?: { class_id?: number; subject_id?: number; status?: string }) {
    return this.request('/assignments', { params });
  }

  async getAssignment(id: number) {
    return this.request(`/assignments/${id}`);
  }

  async createAssignment(data: any) {
    return this.request('/assignments', { method: 'POST', body: data });
  }

  async submitAssignment(assignmentId: number, data: any) {
    return this.request(`/assignments/${assignmentId}/submit`, { method: 'POST', body: data });
  }

  // Timetable
  async getTimetable(params?: { class_id?: number; teacher_id?: number; day?: string }) {
    return this.request('/timetable', { params });
  }

  async createTimetableEntry(data: any) {
    return this.request('/timetable', { method: 'POST', body: data });
  }

  // Finance
  async getInvoices(params?: { student_id?: number; status?: string }) {
    return this.request('/invoices', { params });
  }

  async getInvoice(id: number) {
    return this.request(`/invoices/${id}`);
  }

  async createInvoice(data: any) {
    return this.request('/invoices', { method: 'POST', body: data });
  }

  async issueInvoice(id: number) {
    return this.request(`/invoices/${id}/issue`, { method: 'POST' });
  }

  async getPayments(params?: { student_id?: number; status?: string; start_date?: string; end_date?: string }) {
    return this.request('/payments', { params });
  }

  async createPayment(data: any) {
    return this.request('/payments', { method: 'POST', body: data });
  }

  async refundPayment(id: number, reason: string) {
    return this.request(`/payments/${id}/refund`, { method: 'POST', body: { reason } });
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

  async addBook(data: any) {
    return this.request('/library/books', { method: 'POST', body: data });
  }

  async updateBook(id: string, data: any) {
    return this.request(`/library/books/${id}`, { method: 'PUT', body: data });
  }

  async issueBook(data: any) {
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

  async addVehicle(data: any) {
    return this.request('/transport/vehicles', { method: 'POST', body: data });
  }

  async updateVehicle(id: string, data: any) {
    return this.request(`/transport/vehicles/${id}`, { method: 'PUT', body: data });
  }

  async addRoute(data: any) {
    return this.request('/transport/routes', { method: 'POST', body: data });
  }

  async updateRoute(id: string, data: any) {
    return this.request(`/transport/routes/${id}`, { method: 'PUT', body: data });
  }

  async assignStudentToTransport(data: any) {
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
    return this.request('/health', { params });
  }

  async createHealthRecord(data: any) {
    return this.request('/health', { method: 'POST', body: data });
  }

  // Discipline
  async getDisciplineRecords(params?: { student_id?: number; status?: string }) {
    return this.request('/discipline', { params });
  }

  async getDisciplineRecord(id: number) {
    return this.request(`/discipline/${id}`);
  }

  async createDisciplineRecord(data: any) {
    return this.request('/discipline', { method: 'POST', body: data });
  }

  async updateDisciplineRecord(id: number, data: any) {
    return this.request(`/discipline/${id}`, { method: 'PUT', body: data });
  }

  async resolveDisciplineRecord(id: number, notes: string) {
    return this.request(`/discipline/${id}/resolve`, { method: 'POST', body: { resolution_notes: notes } });
  }

  // Timetable additional methods
  async getTimetableSlot(id: number) {
    return this.request(`/timetable/${id}`);
  }

  async updateTimetableEntry(id: number, data: any) {
    return this.request(`/timetable/${id}`, { method: 'PUT', body: data });
  }

  async deleteTimetableEntry(id: number) {
    return this.request(`/timetable/${id}`, { method: 'DELETE' });
  }

  // Reports
  async getReportTemplates(params?: { school_id?: number; category?: string }) {
    return this.request('/reports/templates', { params });
  }

  async generateReport(templateId: number, params: any) {
    return this.request(`/reports/generate/${templateId}`, { method: 'POST', body: params });
  }

  async getReportStats(schoolId: number) {
    return this.request(`/reports/stats/${schoolId}`);
  }

  // Analytics
  async getAnalyticsData(params: { school_id: number; type: string; time_range?: string }) {
    return this.request('/analytics/data', { params });
  }

  async getAnalyticsPredictions(schoolId: number) {
    return this.request(`/analytics/predictions/${schoolId}`);
  }

  // Settings
  async getSchoolSettings(schoolId: number) {
    return this.request(`/settings/school/${schoolId}`);
  }

  async updateSchoolSettings(schoolId: number, data: any) {
    return this.request(`/settings/school/${schoolId}`, { method: 'PUT', body: data });
  }

  async getNotificationSettings() {
    return this.request('/settings/notifications');
  }

  async updateNotificationSettings(data: any) {
    return this.request('/settings/notifications', { method: 'PUT', body: data });
  }

  async getSecuritySettings(schoolId: number) {
    return this.request(`/settings/security/${schoolId}`);
  }

  async updateSecuritySettings(schoolId: number, data: any) {
    return this.request(`/settings/security/${schoolId}`, { method: 'PUT', body: data });
  }

  async getCustomFields(schoolId: number) {
    return this.request(`/settings/custom-fields/${schoolId}`);
  }

  async createCustomField(data: any) {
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

  async createEvent(data: any) {
    return this.request('/events', { method: 'POST', body: data });
  }

  // Alumni
  async getAlumni(params?: { search?: string; graduation_year?: number }) {
    return this.request('/alumni', { params });
  }

  async createAlumni(data: any) {
    return this.request('/alumni', { method: 'POST', body: data });
  }

  // Chat
  async getChatThreads() {
    return this.request('/chat/threads');
  }

  async getChatMessages(threadId: number, params?: { limit?: number; before?: number }) {
    return this.request(`/chat/threads/${threadId}/messages`, { params });
  }

  async sendChatMessage(threadId: number, message: string, attachment?: string) {
    return this.request(`/chat/threads/${threadId}/messages`, { method: 'POST', body: { message, attachment } });
  }

  async createChatThread(participantIds: number[], name?: string) {
    return this.request('/chat/threads', { method: 'POST', body: { participant_ids: participantIds, name } });
  }

  // Communication
  async getTemplates(schoolId: number) {
    return this.request(`/templates/${schoolId}`);
  }

  async createTemplate(data: any) {
    return this.request('/templates', { method: 'POST', body: data });
  }

  async sendBulkMessage(data: any) {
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

  async getAttendanceReport(params: { school_id: number; start_date: string; end_date: string; class_id?: number }) {
    return this.request('/reports/attendance', { params });
  }

  async getFinancialReport(params: { school_id: number; start_date: string; end_date: string }) {
    return this.request('/reports/financial', { params });
  }

  async getAcademicReport(params: { school_id: number; term?: number; year?: number; class_id?: number }) {
    return this.request('/reports/academic', { params });
  }

  async getPredictions(schoolId: number) {
    return this.request(`/analytics/predictions/${schoolId}`);
  }

  // Admissions
  async getAdmissions(params?: { status?: string; school_id?: number }) {
    return this.request('/admissions', { params });
  }

  async getAdmission(id: number) {
    return this.request(`/admissions/${id}`);
  }

  async submitAdmission(data: any) {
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

  async getUnreadMessages() {
    return this.request('/messages/unread');
  }

  async getRecentActivity(limit?: number) {
    return this.request('/dashboard/activity', { params: { limit } });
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
  async deleteTeacher(id: number) {
    return this.request(`/teachers/${id}`, { method: 'DELETE' });
  }

  async deleteParent(id: number) {
    return this.request(`/parents/${id}`, { method: 'DELETE' });
  }

  async deleteStaff(id: number) {
    return this.request(`/staff/${id}`, { method: 'DELETE' });
  }

  async deleteClass(id: number) {
    return this.request(`/classes/${id}`, { method: 'DELETE' });
  }

  async deleteSubject(id: number) {
    return this.request(`/subjects/${id}`, { method: 'DELETE' });
  }

  async deleteExam(id: number) {
    return this.request(`/exams/${id}`, { method: 'DELETE' });
  }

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

  async deleteTask(id: number) {
    return this.request(`/tasks/${id}`, { method: 'DELETE' });
  }

  async deleteHealthRecord(studentId: number) {
    return this.request(`/health/${studentId}`, { method: 'DELETE' });
  }

  async deleteDisciplineRecord(id: number) {
    return this.request(`/discipline/${id}`, { method: 'DELETE' });
  }

  async deleteEvent(id: number) {
    return this.request(`/events/${id}`, { method: 'DELETE' });
  }

  // Notifications
  async getNotifications(params?: { limit?: number }) {
    return this.request('/notifications', { params });
  }

  async markNotificationRead(id: number) {
    return this.request(`/notifications/${id}/read`, { method: 'POST' });
  }

  async markAllNotificationsRead() {
    return this.request('/notifications/read-all', { method: 'POST' });
  }

  // Setup/Seed
  async seedDatabase() {
    return this.request('/setup/seed', { method: 'POST' });
  }
}

export const api = new ApiService();
export default api;
