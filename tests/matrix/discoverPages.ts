/**
 * Dynamic page discovery and route mapping for test matrix execution
 * Discovers all pages/routes and builds a testable matrix
 */

export interface PageRoute {
  path: string;
  name: string;
  component?: string;
  roles: string[]; // Which roles can access this page
  operations: CRUDOperation[];
  interactive: boolean; // Has clickable elements
  forms: boolean; // Has form inputs
  requires?: {
    parentEntity?: string; // e.g., 'class_id' for class detail pages
  };
}

export type CRUDOperation = 'CREATE' | 'READ' | 'UPDATE' | 'DELETE';

export interface TestMatrix {
  pages: PageRoute[];
  roles: string[];
  totalCombinations: number;
}

/**
 * Complete routes mapping from dashboard
 * Maps all pages in the application with metadata
 */
export const COMPLETE_ROUTES: PageRoute[] = [
  // Dashboard Pages
  {
    path: '/dashboard',
    name: 'Admin Dashboard',
    roles: ['admin', 'developer'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/teacher/dashboard',
    name: 'Teacher Dashboard',
    roles: ['teacher'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/student/dashboard',
    name: 'Student Dashboard',
    roles: ['student', 'parent'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },

  // Authentication Pages
  {
    path: '/login',
    name: 'Login Page',
    roles: ['public'],
    operations: ['READ'],
    interactive: true,
    forms: true,
  },
  {
    path: '/register',
    name: 'Registration Page',
    roles: ['public'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/forgot-password',
    name: 'Forgot Password',
    roles: ['public'],
    operations: ['READ'],
    interactive: true,
    forms: true,
  },

  // Student Management
  {
    path: '/admin/students',
    name: 'Students List',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/students/create',
    name: 'Create Student',
    roles: ['admin', 'developer'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/students/:id',
    name: 'Student Detail',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
    requires: { parentEntity: 'student_id' },
  },

  // Teacher Management
  {
    path: '/admin/teachers',
    name: 'Teachers List',
    roles: ['admin', 'developer'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/teachers/create',
    name: 'Create Teacher',
    roles: ['admin', 'developer'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/teachers/:id',
    name: 'Teacher Detail',
    roles: ['admin', 'developer'],
    operations: ['READ', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
    requires: { parentEntity: 'teacher_id' },
  },

  // Class Management
  {
    path: '/admin/classes',
    name: 'Classes List',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/classes/create',
    name: 'Create Class',
    roles: ['admin', 'developer'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/classes/:id',
    name: 'Class Detail',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
    requires: { parentEntity: 'class_id' },
  },

  // Subject Management
  {
    path: '/admin/subjects',
    name: 'Subjects List',
    roles: ['admin', 'developer'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/subjects/create',
    name: 'Create Subject',
    roles: ['admin', 'developer'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/subjects/:id',
    name: 'Subject Detail',
    roles: ['admin', 'developer'],
    operations: ['READ', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
    requires: { parentEntity: 'subject_id' },
  },

  // Assignment Management
  {
    path: '/assignments',
    name: 'Assignments List',
    roles: ['student', 'teacher', 'parent'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/teacher/assignments/create',
    name: 'Create Assignment',
    roles: ['teacher'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/assignments/:id',
    name: 'Assignment Detail',
    roles: ['student', 'teacher', 'parent'],
    operations: ['READ', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
    requires: { parentEntity: 'assignment_id' },
  },

  // Grade Management
  {
    path: '/admin/grades',
    name: 'Grades List',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/teacher/grades/record',
    name: 'Record Grades',
    roles: ['teacher'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/student/grades',
    name: 'My Grades',
    roles: ['student', 'parent'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },

  // Attendance Management
  {
    path: '/admin/attendance',
    name: 'Attendance List',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/teacher/attendance/mark',
    name: 'Mark Attendance',
    roles: ['teacher'],
    operations: ['CREATE', 'UPDATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/student/attendance',
    name: 'My Attendance',
    roles: ['student', 'parent'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },

  // Exam Management
  {
    path: '/admin/exams',
    name: 'Exams List',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/exams/create',
    name: 'Create Exam',
    roles: ['admin', 'developer'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/exams/:id',
    name: 'Exam Detail',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
  },

  // Timetable Management
  {
    path: '/timetable',
    name: 'Timetable',
    roles: ['student', 'teacher', 'parent'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/timetable/manage',
    name: 'Manage Timetable',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['CREATE', 'UPDATE'],
    interactive: true,
    forms: true,
  },

  // Communication
  {
    path: '/messages',
    name: 'Messages',
    roles: ['student', 'teacher', 'parent', 'admin'],
    operations: ['READ', 'CREATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/announcements',
    name: 'Announcements',
    roles: ['student', 'teacher', 'parent', 'admin'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },

  // Payment Management
  {
    path: '/invoices',
    name: 'Invoices',
    roles: ['parent', 'student', 'admin'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/payments',
    name: 'Payments',
    roles: ['parent', 'student', 'admin'],
    operations: ['READ', 'CREATE'],
    interactive: true,
    forms: true,
  },

  // Library Management
  {
    path: '/library',
    name: 'Library Catalog',
    roles: ['student', 'teacher', 'parent'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/library/manage',
    name: 'Manage Library',
    roles: ['admin', 'developer'],
    operations: ['CREATE', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
  },

  // Transport Management
  {
    path: '/transport',
    name: 'Transport',
    roles: ['student', 'parent', 'admin'],
    operations: ['READ'],
    interactive: true,
    forms: false,
  },
  {
    path: '/admin/transport/manage',
    name: 'Manage Transport',
    roles: ['admin', 'developer'],
    operations: ['CREATE', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
  },

  // Settings & Admin
  {
    path: '/admin/settings',
    name: 'System Settings',
    roles: ['admin', 'developer'],
    operations: ['READ', 'UPDATE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/users',
    name: 'User Management',
    roles: ['admin', 'developer'],
    operations: ['READ', 'CREATE', 'UPDATE', 'DELETE'],
    interactive: true,
    forms: true,
  },
  {
    path: '/profile',
    name: 'User Profile',
    roles: ['student', 'teacher', 'parent', 'admin', 'developer'],
    operations: ['READ', 'UPDATE'],
    interactive: true,
    forms: true,
  },

  // Reports
  {
    path: '/admin/reports',
    name: 'Reports',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['READ'],
    interactive: true,
    forms: true,
  },
  {
    path: '/admin/reports/export',
    name: 'Export Reports',
    roles: ['admin', 'developer', 'teacher'],
    operations: ['CREATE'],
    interactive: true,
    forms: true,
  },
];

/**
 * Discover all pages and build test matrix
 */
export function discoverPages(): TestMatrix {
  const allRoles = ['admin', 'developer', 'teacher', 'student', 'parent', 'staff'];
  const accessiblePages = COMPLETE_ROUTES.filter((page) =>
    page.roles.some((role) => allRoles.includes(role) || role === 'public')
  );

  const totalCombinations = accessiblePages.reduce(
    (total, page) => {
      const rolesWithAccess = page.roles.length > 0 ? page.roles.length : 1;
      return total + rolesWithAccess;
    },
    0
  );

  return {
    pages: accessiblePages,
    roles: allRoles,
    totalCombinations,
  };
}

/**
 * Get pages accessible by a specific role
 */
export function getPagesByRole(role: string): PageRoute[] {
  return COMPLETE_ROUTES.filter(
    (page) => page.roles.includes(role) || page.roles.includes('public')
  );
}

/**
 * Get pages that support a specific operation
 */
export function getPagesByOperation(operation: CRUDOperation): PageRoute[] {
  return COMPLETE_ROUTES.filter((page) => page.operations.includes(operation));
}

/**
 * Get test matrix for a specific role
 */
export function getTestMatrixForRole(role: string): {
  role: string;
  pages: PageRoute[];
  totalTests: number;
} {
  const pages = getPagesByRole(role);
  const totalTests = pages.reduce(
    (total, page) => total + (page.operations.length * (page.interactive ? 2 : 1)),
    0
  );

  return {
    role,
    pages,
    totalTests,
  };
}

/**
 * Get test summary
 */
export function getTestSummary(): {
  totalPages: number;
  totalRoles: number;
  totalCombinations: number;
  operationCounts: Record<string, number>;
} {
  const matrix = discoverPages();
  const operationCounts: Record<string, number> = {
    CREATE: 0,
    READ: 0,
    UPDATE: 0,
    DELETE: 0,
  };

  COMPLETE_ROUTES.forEach((page) => {
    page.operations.forEach((op) => {
      operationCounts[op]++;
    });
  });

  return {
    totalPages: matrix.pages.length,
    totalRoles: matrix.roles.length,
    totalCombinations: matrix.totalCombinations,
    operationCounts,
  };
}
