/**
 * Test fixtures and deterministic test data management
 * Handles creation, cleanup, and tracking of test entities
 */

import { randomUUID as uuidv4 } from 'node:crypto';

interface TestFixture {
  id: string;
  entityType: string;
  entityId?: unknown;
  schoolId: number;
  createdAt: Date;
  createdBy: string;
  cleaned: boolean;
}

interface StudentFixture {
  id: string;
  enrollment_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  school_id: number;
}

interface TeacherFixture {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  subject: string;
  school_id: number;
}

interface ClassFixture {
  id: string;
  name: string;
  form: string;
  level: number;
  stream: string;
  school_id: number;
}

interface SubjectFixture {
  id: string;
  name: string;
  code: string;
  school_id: number;
}

interface AssignmentFixture {
  id: string;
  title: string;
  description: string;
  class_id: string;
  subject_id: string;
  teacher_id: string;
  due_date: string;
  school_id: number;
}

class FixtureManager {
  private fixtures: TestFixture[] = [];
  private schoolId: number;
  private createdBy: string;

  constructor(schoolId: number = 1, createdBy: string = 'test-admin') {
    this.schoolId = schoolId;
    this.createdBy = createdBy;
  }

  /**
   * Generate a test student
   */
  generateStudent(): StudentFixture {
    const id = uuidv4();
    return {
      id,
      enrollment_id: `STU-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      first_name: `Test-${Math.random().toString(36).substr(2, 5)}`,
      last_name: 'Student',
      email: `student-${Date.now()}@academixy.com`,
      phone: `254${Math.floor(Math.random() * 900000000 + 100000000)}`,
      school_id: this.schoolId,
    };
  }

  /**
   * Generate a test teacher
   */
  generateTeacher(): TeacherFixture {
    const id = uuidv4();
    return {
      id,
      first_name: `Test-${Math.random().toString(36).substr(2, 5)}`,
      last_name: 'Teacher',
      email: `teacher-${Date.now()}@academixy.com`,
      phone: `254${Math.floor(Math.random() * 900000000 + 100000000)}`,
      subject: ['Mathematics', 'English', 'Science', 'History'][Math.floor(Math.random() * 4)],
      school_id: this.schoolId,
    };
  }

  /**
   * Generate a test class
   */
  generateClass(): ClassFixture {
    const levels = [1, 2, 3, 4];
    const forms = ['A', 'B', 'C', 'D'];
    
    return {
      id: uuidv4(),
      name: `${forms[Math.floor(Math.random() * forms.length)]}-${Date.now()}`,
      form: forms[Math.floor(Math.random() * forms.length)],
      level: levels[Math.floor(Math.random() * levels.length)],
      stream: 'Science',
      school_id: this.schoolId,
    };
  }

  /**
   * Generate a test subject
   */
  generateSubject(): SubjectFixture {
    const subjects = [
      'Mathematics',
      'English',
      'Physics',
      'Chemistry',
      'Biology',
      'History',
      'Geography',
      'Computer Science',
    ];
    
    const subject = subjects[Math.floor(Math.random() * subjects.length)];
    
    return {
      id: uuidv4(),
      name: subject,
      code: subject.substring(0, 3).toUpperCase(),
      school_id: this.schoolId,
    };
  }

  /**
   * Generate a test assignment
   */
  generateAssignment(
    classId: string,
    subjectId: string,
    teacherId: string
  ): AssignmentFixture {
    const daysFromNow = Math.floor(Math.random() * 14) + 1;
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + daysFromNow);

    return {
      id: uuidv4(),
      title: `Assignment-${Date.now()}`,
      description: 'Test assignment for automated testing',
      class_id: classId,
      subject_id: subjectId,
      teacher_id: teacherId,
      due_date: dueDate.toISOString().split('T')[0],
      school_id: this.schoolId,
    };
  }

  /**
   * Track a created fixture
   */
  trackFixture(
    entityType: string,
    entityId?: unknown
  ): TestFixture {
    const fixture: TestFixture = {
      id: uuidv4(),
      entityType,
      entityId,
      schoolId: this.schoolId,
      createdAt: new Date(),
      createdBy: this.createdBy,
      cleaned: false,
    };

    this.fixtures.push(fixture);
    return fixture;
  }

  /**
   * Mark fixture as cleaned up
   */
  markCleaned(fixtureId: string): void {
    const fixture = this.fixtures.find((f) => f.id === fixtureId);
    if (fixture) {
      fixture.cleaned = true;
    }
  }

  /**
   * Get all uncleaned fixtures
   */
  getUncleanedFixtures(): TestFixture[] {
    return this.fixtures.filter((f) => !f.cleaned);
  }

  /**
   * Get fixtures by entity type
   */
  getFixturesByType(entityType: string): TestFixture[] {
    return this.fixtures.filter((f) => f.entityType === entityType && !f.cleaned);
  }

  /**
   * Clear all fixtures
   */
  clearAllFixtures(): void {
    this.fixtures = [];
  }

  /**
   * Get fixture summary
   */
  getSummary(): Record<string, number> {
    const summary: Record<string, number> = {};
    
    this.fixtures.forEach((f) => {
      if (!summary[f.entityType]) {
        summary[f.entityType] = 0;
      }
      summary[f.entityType]++;
    });

    return summary;
  }
}

/**
 * Generate test data for common scenarios
 */
export const testDataScenarios = {
  /**
   * Complete student enrollment scenario
   */
  studentEnrollment(): {
    student: StudentFixture;
    class: ClassFixture;
    parent: unknown;
  } {
    const manager = new FixtureManager();
    return {
      student: manager.generateStudent(),
      class: manager.generateClass(),
      parent: {
        first_name: 'Parent',
        last_name: 'Test',
        email: `parent-${Date.now()}@academixy.com`,
        phone: `254${Math.floor(Math.random() * 900000000 + 100000000)}`,
        school_id: 1,
      },
    };
  },

  /**
   * Complete assignment workflow scenario
   */
  assignmentWorkflow(): {
    teacher: TeacherFixture;
    class: ClassFixture;
    subject: SubjectFixture;
    assignment: AssignmentFixture;
  } {
    const manager = new FixtureManager();
    const teacher = manager.generateTeacher();
    const classData = manager.generateClass();
    const subject = manager.generateSubject();
    const assignment = manager.generateAssignment(classData.id, subject.id, teacher.id);

    return {
      teacher,
      class: classData,
      subject,
      assignment,
    };
  },

  /**
   * Complete grade recording scenario
   */
  gradeRecording(): {
    teacher: TeacherFixture;
    student: StudentFixture;
    subject: SubjectFixture;
    exam: unknown;
  } {
    const manager = new FixtureManager();
    return {
      teacher: manager.generateTeacher(),
      student: manager.generateStudent(),
      subject: manager.generateSubject(),
      exam: {
        id: uuidv4(),
        name: `Exam-${Date.now()}`,
        term: 1,
        max_score: 100,
        school_id: 1,
      },
    };
  },

  /**
   * Complete class management scenario
   */
  classManagement(): {
    class: ClassFixture;
    teachers: TeacherFixture[];
    students: StudentFixture[];
  } {
    const manager = new FixtureManager();
    return {
      class: manager.generateClass(),
      teachers: [manager.generateTeacher(), manager.generateTeacher()],
      students: [manager.generateStudent(), manager.generateStudent(), manager.generateStudent()],
    };
  },
};

export { FixtureManager };
export type { TestFixture, StudentFixture, TeacherFixture, ClassFixture, SubjectFixture, AssignmentFixture };
