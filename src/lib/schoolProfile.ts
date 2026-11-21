export const schoolTypes = ["primary", "high_school", "combined", "college", "university"] as const;

export type SchoolType = (typeof schoolTypes)[number];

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
    guardianPlural: tertiary ? "Emergency contacts" : "Parents",
  };
};
