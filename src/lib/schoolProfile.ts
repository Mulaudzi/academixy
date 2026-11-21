export const schoolTypes = ["primary", "high_school", "combined", "college", "university"] as const;

export type SchoolType = (typeof schoolTypes)[number];
export const schoolCapabilityNames=['parents','health','discipline','transport','alumni'] as const;
export type SchoolCapability=typeof schoolCapabilityNames[number];
export type SchoolCapabilities=Partial<Record<SchoolCapability,boolean>>;

export const schoolTypeLabels: Record<SchoolType, string> = {
  primary: "Primary school",
  high_school: "High school",
  combined: "Primary and high school",
  college: "College",
  university: "University",
};

export const isSchoolType = (value: unknown): value is SchoolType =>
  typeof value === "string" && schoolTypes.includes(value as SchoolType);

export const schoolTerminology = (type?: SchoolType | null) => {
  const tertiary = type === "college" || type === "university";
  return {
    learnerSingular: tertiary ? "Student" : "Learner",
    learnerPlural: tertiary ? "Students" : "Learners",
    classSingular: tertiary ? "Course" : "Class",
    classPlural: tertiary ? "Courses" : "Classes",
    subjectSingular: tertiary ? "Module" : "Subject",
    subjectPlural: tertiary ? "Modules" : "Subjects",
    educatorSingular: tertiary ? "Lecturer" : "Teacher",
    educatorPlural: tertiary ? "Lecturers" : "Teachers",
    guardianSingular: tertiary ? "Emergency contact" : "Parent",
    guardianPlural: tertiary ? "Emergency contacts" : "Parents",
    assessmentSingular: tertiary ? "Assessment" : "Exam",
    assessmentPlural: tertiary ? "Assessments" : "Exams",
    gradeSingular: tertiary ? "Result" : "Grade",
    gradePlural: tertiary ? "Results" : "Grades",
    levelLabel: tertiary ? "Programme / level" : "Grade",
  };
};

export const defaultSchoolCapabilities=(type?:SchoolType|null):Record<SchoolCapability,boolean>=>({
  parents:type!=='college'&&type!=='university',
  health:type!=='college'&&type!=='university',
  discipline:type!=='college'&&type!=='university',
  transport:true,
  alumni:true,
});
export const schoolCapabilities=(type?:SchoolType|null,overrides?:SchoolCapabilities)=>({...defaultSchoolCapabilities(type),...overrides});
