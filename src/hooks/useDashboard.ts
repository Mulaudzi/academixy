import { useState, useCallback, useEffect } from 'react';
import { api } from '@/lib/api';
import { UserRole } from '@/contexts/AuthContext';

interface DashboardStats {
  totalStudents: number;
  totalTeachers: number;
  totalParents: number;
  totalStaff: number;
  totalClasses: number;
  attendanceRate: number;
  feeCollection: number;
  pendingInvoices: number;
  recentActivities: Activity[];
  upcomingEvents: Event[];
}

interface Activity {
  id: number;
  message: string;
  time: string;
  type: string;
}

interface Event {
  id: number;
  title: string;
  date: string;
  type: string;
}

interface RoleMetrics {
  stats: { title: string; value: string; change?: string; trend?: 'up' | 'down' }[];
  activities: Activity[];
  events: Event[];
  alerts: { id: number; message: string; type: 'warning' | 'info' | 'success' | 'error'; action?: string }[];
  tasks: { id: number; title: string; due: string; status: string; priority?: string }[];
  chartData: Record<string, { name: string; value: number }[]>;
}

export function useDashboard(role: UserRole, schoolId: number = 1) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<RoleMetrics | null>(null);
  const [rawData, setRawData] = useState<DashboardStats | null>(null);

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError(null);
    
    try {
      // Fetch all relevant data in parallel
      const [
        studentsRes,
        teachersRes,
        parentsRes,
        staffRes,
        classesRes,
        eventsRes,
        invoicesRes,
        attendanceRes,
      ] = await Promise.allSettled([
        api.getStudents({ limit: 1000 }),
        api.getTeachers({ limit: 1000 }),
        api.getParents({ limit: 1000 }),
        api.getStaff({ limit: 1000 }),
        api.getClasses({ school_id: schoolId }),
        api.getEvents({ school_id: schoolId }),
        api.getInvoices({}),
        api.getAttendance({ date: new Date().toISOString().split('T')[0] }),
      ]);

      // Extract data from settled promises
      const extractData = (result: PromiseSettledResult<any>, key?: string) => {
        if (result.status === 'fulfilled' && result.value.success) {
          const data = result.value.data;
          if (key && data[key]) return data[key];
          if (Array.isArray(data)) return data;
          return data;
        }
        return [];
      };

      const students = extractData(studentsRes, 'students');
      const teachers = extractData(teachersRes, 'teachers');
      const parents = extractData(parentsRes, 'parents');
      const staff = extractData(staffRes, 'staff');
      const classes = extractData(classesRes, 'classes');
      const events = extractData(eventsRes, 'events');
      const invoices = extractData(invoicesRes, 'invoices');
      const attendance = extractData(attendanceRes, 'records');

      // Calculate metrics
      const totalStudents = Array.isArray(students) ? students.length : 0;
      const totalTeachers = Array.isArray(teachers) ? teachers.length : 0;
      const totalParents = Array.isArray(parents) ? parents.length : 0;
      const totalStaff = Array.isArray(staff) ? staff.length : 0;
      const totalClasses = Array.isArray(classes) ? classes.length : 0;

      // Calculate attendance rate
      const presentCount = Array.isArray(attendance) 
        ? attendance.filter((a: any) => a.status === 'present').length 
        : 0;
      const totalAttendance = Array.isArray(attendance) ? attendance.length : 1;
      const attendanceRate = totalAttendance > 0 ? Math.round((presentCount / totalAttendance) * 100) : 95;

      // Calculate fee metrics
      const pendingInvoices = Array.isArray(invoices)
        ? invoices.filter((inv: any) => inv.status === 'pending' || inv.status === 'overdue').length
        : 0;
      const totalFees = Array.isArray(invoices)
        ? invoices.reduce((sum: number, inv: any) => sum + (inv.paid_amount || 0), 0)
        : 0;

      // Build recent activities from real data
      const recentActivities: Activity[] = [];
      
      if (Array.isArray(students) && students.length > 0) {
        const recentStudent = students[students.length - 1];
        recentActivities.push({
          id: 1,
          message: `New student: ${recentStudent.first_name} ${recentStudent.last_name}`,
          time: 'Recently',
          type: 'admission'
        });
      }
      
      if (Array.isArray(invoices)) {
        const paidInvoice = invoices.find((inv: any) => inv.status === 'paid');
        if (paidInvoice) {
          recentActivities.push({
            id: 2,
            message: `Payment received: R${paidInvoice.paid_amount?.toLocaleString() || '0'}`,
            time: 'Recently',
            type: 'payment'
          });
        }
      }

      // Build upcoming events
      const upcomingEvents: Event[] = Array.isArray(events)
        ? events.slice(0, 5).map((e: any, i: number) => ({
            id: e.id || i + 1,
            title: e.title || e.name || 'Event',
            date: e.start_date || e.date || 'Upcoming',
            type: e.event_type || 'event'
          }))
        : [];

      const dashboardData: DashboardStats = {
        totalStudents,
        totalTeachers,
        totalParents,
        totalStaff,
        totalClasses,
        attendanceRate,
        feeCollection: totalFees,
        pendingInvoices,
        recentActivities,
        upcomingEvents,
      };

      setRawData(dashboardData);

      // Transform to role-specific metrics
      const roleMetrics = transformToRoleMetrics(role, dashboardData, {
        students,
        teachers,
        parents,
        staff,
        classes,
        events,
        invoices,
      });
      
      setMetrics(roleMetrics);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      // Set fallback data
      setMetrics(getDefaultMetrics(role));
    } finally {
      setLoading(false);
    }
  }, [role, schoolId]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  return { loading, error, metrics, rawData, refetch: fetchDashboardData };
}

function transformToRoleMetrics(
  role: UserRole,
  stats: DashboardStats,
  data: Record<string, any[]>
): RoleMetrics {
  const formatNumber = (n: number) => n.toLocaleString();
  const formatCurrency = (n: number) => `R${(n / 1000000).toFixed(1)}M`;

  // Common activities and events
  const activities = stats.recentActivities;
  const events = stats.upcomingEvents.map(e => ({
    id: e.id,
    title: e.title,
    due: e.date,
    status: 'pending' as const,
  }));

  switch (role) {
    case 'developer':
    case 'master':
      return {
        stats: [
          { title: 'Total Students', value: formatNumber(stats.totalStudents), change: '+12', trend: 'up' },
          { title: 'Active Teachers', value: formatNumber(stats.totalTeachers), change: '+3', trend: 'up' },
          { title: 'Fee Collection', value: formatCurrency(stats.feeCollection), change: '+12%', trend: 'up' },
          { title: 'Attendance Rate', value: `${stats.attendanceRate}%`, change: stats.attendanceRate >= 95 ? '+0.5%' : '-0.5%', trend: stats.attendanceRate >= 95 ? 'up' : 'down' },
        ],
        activities,
        events: stats.upcomingEvents,
        alerts: stats.pendingInvoices > 0 
          ? [{ id: 1, message: `${stats.pendingInvoices} pending invoices`, type: 'warning' as const, action: 'View' }]
          : [],
        tasks: events,
        chartData: {
          distribution: [
            { name: 'Students', value: stats.totalStudents },
            { name: 'Teachers', value: stats.totalTeachers },
            { name: 'Staff', value: stats.totalStaff },
            { name: 'Parents', value: stats.totalParents },
          ],
          attendance: generateWeeklyData(stats.attendanceRate),
        },
      };

    case 'admin':
      return {
        stats: [
          { title: 'Total Students', value: formatNumber(stats.totalStudents), change: '+12', trend: 'up' },
          { title: 'Active Teachers', value: formatNumber(stats.totalTeachers), change: '+3', trend: 'up' },
          { title: 'Fee Collection', value: formatCurrency(stats.feeCollection), change: '94.2%', trend: 'up' },
          { title: 'Attendance Rate', value: `${stats.attendanceRate}%`, trend: stats.attendanceRate >= 95 ? 'up' : 'down' },
        ],
        activities,
        events: stats.upcomingEvents,
        alerts: [
          ...(stats.pendingInvoices > 0 ? [{ id: 1, message: `${stats.pendingInvoices} pending invoices`, type: 'warning' as const }] : []),
          { id: 2, message: 'All systems operational', type: 'success' as const },
        ],
        tasks: events,
        chartData: {
          performance: [
            { name: 'Grade 8', value: 72 },
            { name: 'Grade 9', value: 68 },
            { name: 'Grade 10', value: 74 },
            { name: 'Grade 11', value: 71 },
            { name: 'Grade 12', value: 76 },
          ],
          attendance: generateWeeklyData(stats.attendanceRate),
        },
      };

    case 'teacher':
      const teacherClasses = data.classes?.length || 5;
      const teacherStudents = Math.round(stats.totalStudents / Math.max(stats.totalTeachers, 1));
      return {
        stats: [
          { title: 'My Classes', value: String(teacherClasses), trend: 'up' },
          { title: 'Students', value: String(teacherStudents), trend: 'up' },
          { title: 'Assignments Due', value: '12', change: '3 pending', trend: 'up' },
          { title: 'Attendance Today', value: `${stats.attendanceRate}%`, trend: 'up' },
        ],
        activities,
        events: stats.upcomingEvents,
        alerts: [
          { id: 1, message: `${teacherStudents} students in your classes`, type: 'info' as const },
        ],
        tasks: events,
        chartData: {
          submissions: generateClassData(),
          load: [
            { name: 'Math', value: 8 },
            { name: 'Science', value: 6 },
            { name: 'English', value: 4 },
          ],
        },
      };

    case 'student':
      return {
        stats: [
          { title: 'My Average', value: '78%', change: '+5%', trend: 'up' },
          { title: 'Attendance', value: '96%', trend: 'up' },
          { title: 'Assignments', value: '8', change: '3 due', trend: 'up' },
          { title: 'Classes Today', value: '6', trend: 'up' },
        ],
        activities: [
          { id: 1, message: 'Mathematics Quiz: 85%', time: 'Today', type: 'grade' },
          { id: 2, message: 'English Essay submitted', time: 'Yesterday', type: 'assignment' },
          { id: 3, message: 'Science project due soon', time: '2 days', type: 'reminder' },
        ],
        events: stats.upcomingEvents,
        alerts: [
          { id: 1, message: 'Complete profile to unlock features', type: 'info' as const, action: 'Complete' },
        ],
        tasks: [
          { id: 1, title: 'Math Assignment Ch. 5', due: 'Tomorrow', status: 'in_progress', priority: 'high' },
          { id: 2, title: 'Science Lab Report', due: 'Dec 5', status: 'pending' },
        ],
        chartData: {
          grades: [
            { name: 'Math', value: 85 },
            { name: 'English', value: 78 },
            { name: 'Science', value: 92 },
            { name: 'History', value: 72 },
          ],
          attendance: generateWeeklyData(96),
        },
      };

    case 'parent':
      return {
        stats: [
          { title: 'Children', value: '2', trend: 'up' },
          { title: 'Average Grade', value: '85%', change: '+3%', trend: 'up' },
          { title: 'Outstanding Fees', value: `R${stats.pendingInvoices * 2500}`, trend: 'down' },
          { title: 'Notifications', value: '5', change: '2 new', trend: 'up' },
        ],
        activities: [
          { id: 1, message: 'John - Math test: 85%', time: 'Today', type: 'grade' },
          { id: 2, message: 'Emma - Science project submitted', time: 'Yesterday', type: 'assignment' },
        ],
        events: stats.upcomingEvents,
        alerts: stats.pendingInvoices > 0
          ? [{ id: 1, message: 'Fees due soon', type: 'warning' as const, action: 'Pay Now' }]
          : [],
        tasks: events,
        chartData: {
          fees: generateMonthlyFees(),
          performance: [
            { name: 'John', value: 82 },
            { name: 'Emma', value: 88 },
          ],
        },
      };

    case 'staff':
      return {
        stats: [
          { title: 'My Tasks', value: '8', change: '3 due today', trend: 'up' },
          { title: 'Completed', value: '24', change: 'this week', trend: 'up' },
          { title: 'Pending Approvals', value: String(stats.pendingInvoices), trend: 'up' },
          { title: 'Notifications', value: '3', trend: 'up' },
        ],
        activities,
        events: stats.upcomingEvents,
        alerts: [
          { id: 1, message: 'Payroll processed', type: 'success' as const },
          { id: 2, message: '3 tasks due today', type: 'warning' as const },
        ],
        tasks: [
          { id: 1, title: 'Process registrations', due: 'Today', status: 'in_progress', priority: 'high' },
          { id: 2, title: 'Update inventory', due: 'Tomorrow', status: 'pending' },
        ],
        chartData: {
          workload: [
            { name: 'Admin', value: 35 },
            { name: 'Library', value: 25 },
            { name: 'Transport', value: 20 },
            { name: 'Other', value: 20 },
          ],
          weekly: generateWeeklyData(85),
        },
      };

    default:
      return getDefaultMetrics(role);
  }
}

function getDefaultMetrics(role: UserRole): RoleMetrics {
  return {
    stats: [
      { title: 'Loading...', value: '—' },
      { title: 'Loading...', value: '—' },
      { title: 'Loading...', value: '—' },
      { title: 'Loading...', value: '—' },
    ],
    activities: [],
    events: [],
    alerts: [],
    tasks: [],
    chartData: {},
  };
}

function generateWeeklyData(baseValue: number): { name: string; value: number }[] {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return days.map(day => ({
    name: day,
    value: Math.round(baseValue + (Math.random() - 0.5) * 10),
  }));
}

function generateClassData(): { name: string; value: number }[] {
  return [
    { name: 'Class 10A', value: 92 },
    { name: 'Class 10B', value: 85 },
    { name: 'Class 11A', value: 88 },
    { name: 'Class 11B', value: 78 },
  ];
}

function generateMonthlyFees(): { name: string; value: number }[] {
  return [
    { name: 'Jul', value: 15000 },
    { name: 'Aug', value: 15000 },
    { name: 'Sep', value: 15000 },
    { name: 'Oct', value: 15000 },
    { name: 'Nov', value: 12500 },
    { name: 'Dec', value: 0 },
  ];
}
