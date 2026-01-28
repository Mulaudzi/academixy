// Test data generator for form population during development/testing

const firstNames = ['James', 'Sarah', 'Michael', 'Emma', 'David', 'Sophia', 'Robert', 'Olivia'];
const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis'];
const occupations = ['Teacher', 'Engineer', 'Doctor', 'Lawyer', 'Accountant', 'Manager', 'Developer', 'Consultant'];
const cities = ['Cape Town', 'Johannesburg', 'Durban', 'Pretoria', 'Bloemfontein', 'Port Elizabeth'];
const provinces = ['Western Cape', 'Gauteng', 'KwaZulu-Natal', 'Free State', 'Eastern Cape'];
const departments = ['Mathematics', 'Science', 'English', 'History', 'Administration', 'Finance'];
const subjects = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'History', 'Geography'];
const relationships = ['Mother', 'Father', 'Guardian', 'Aunt', 'Uncle', 'Grandparent'];

function getRandomItem<T>(array: T[]): T {
  return array[Math.floor(Math.random() * array.length)];
}

function getRandomNumber(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const testDataGenerators = {
  // Parent test data
  generateParentData: () => {
    const firstName = getRandomItem(firstNames);
    const lastName = getRandomItem(lastNames);
    const emailLocal = `${firstName.toLowerCase()}.${lastName.toLowerCase()}`;
    
    return {
      firstName,
      middleName: 'Test',
      lastName,
      preferredName: firstName,
      gender: getRandomItem(['Male', 'Female']),
      dateOfBirth: formatDate(new Date(1970 + getRandomNumber(0, 30), getRandomNumber(0, 11), getRandomNumber(1, 28))),
      nationality: 'South African',
      homeLanguage: getRandomItem(['English', 'Afrikaans', 'Xhosa', 'Zulu']),
      identificationType: 'SA_ID',
      saIdNumber: `${getRandomNumber(500000, 999999)}${getRandomNumber(10, 12)}${getRandomNumber(10, 31)}${getRandomNumber(1000, 9999)}${getRandomNumber(0, 9)}`,
      passportNumber: '',
      passportCountry: '',
      email: `${emailLocal}@example.com`,
      primaryPhone: `+27${getRandomNumber(100000000, 999999999)}`,
      secondaryPhone: `+27${getRandomNumber(100000000, 999999999)}`,
      whatsappNumber: `+27${getRandomNumber(100000000, 999999999)}`,
      physicalAddress: `${getRandomNumber(1, 999)} Test Street`,
      postalAddress: `${getRandomNumber(1, 999)} Test Street`,
      city: getRandomItem(cities),
      provinceState: getRandomItem(provinces),
      postalCode: `${getRandomNumber(1000, 9999)}`,
      relationshipToStudent: getRandomItem(relationships),
      custodyStatus: getRandomItem(['Full', 'Shared', 'None']),
      primaryContact: true,
      employerName: 'Test Corporation',
      occupation: getRandomItem(occupations),
      workPhone: `+27${getRandomNumber(100000000, 999999999)}`,
      incomeBracket: getRandomItem(['0-200k', '200k-500k', '500k-1m', '1m+']),
      feeResponsibilityPercentage: 100,
      preferredContactMethod: getRandomItem(['SMS', 'Email', 'WhatsApp', 'Phone']),
      receivesAcademicReports: true,
      receivesFinancialNotifications: true,
      portalEnabled: true,
      idUploaded: false,
      proofOfAddressUploaded: false,
      notes: 'Test parent record - auto-populated for testing',
    };
  },

  // Student test data
  generateStudentData: () => {
    const firstName = getRandomItem(firstNames);
    const lastName = getRandomItem(lastNames);
    
    return {
      firstName,
      lastName,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@student.example.com`,
      phone: `+27${getRandomNumber(100000000, 999999999)}`,
      gender: getRandomItem(['Male', 'Female']),
      dateOfBirth: formatDate(new Date(2010 + getRandomNumber(0, 5), getRandomNumber(0, 11), getRandomNumber(1, 28))),
      grade: `Grade ${getRandomNumber(8, 12)}`,
      class: getRandomItem(['A', 'B', 'C', 'D']),
      admissionDate: formatDate(new Date()),
      previousSchool: 'Test Primary School',
      SACitizen: true,
      citizenship: 'South African',
      idNumber: `${getRandomNumber(500000, 999999)}${getRandomNumber(10, 12)}${getRandomNumber(10, 31)}${getRandomNumber(1000, 9999)}${getRandomNumber(0, 9)}`,
      passportNumber: '',
      emergencyContactName: 'Test Emergency Contact',
      emergencyContactPhone: `+27${getRandomNumber(100000000, 999999999)}`,
      medicalConditions: 'None',
      allergies: 'None',
      address: `${getRandomNumber(1, 999)} Test Street`,
      city: getRandomItem(cities),
      province: getRandomItem(provinces),
      postalCode: `${getRandomNumber(1000, 9999)}`,
      parentName: getRandomItem(firstNames),
      schoolFees: getRandomNumber(5000, 15000),
      uniform: 'Yes',
      transport: 'Yes',
      dietaryRestrictions: 'None',
      status: 'active',
    };
  },

  // Staff test data
  generateStaffData: () => {
    const firstName = getRandomItem(firstNames);
    const lastName = getRandomItem(lastNames);
    
    return {
      firstName,
      lastName,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@staff.example.com`,
      phone: `+27${getRandomNumber(100000000, 999999999)}`,
      gender: getRandomItem(['Male', 'Female']),
      dateOfBirth: formatDate(new Date(1975 + getRandomNumber(0, 25), getRandomNumber(0, 11), getRandomNumber(1, 28))),
      department: getRandomItem(departments),
      role: getRandomItem(['Senior', 'Junior', 'Lead', 'Coordinator']),
      position: getRandomItem(['Teacher', 'Administrator', 'Support Staff']),
      qualifications: 'B.Ed / Relevant Degree',
      idNumber: `${getRandomNumber(500000, 999999)}${getRandomNumber(10, 12)}${getRandomNumber(10, 31)}${getRandomNumber(1000, 9999)}${getRandomNumber(0, 9)}`,
      bankAccount: `${getRandomNumber(1000000000, 9999999999)}`,
      bankName: 'Test Bank',
      salary: getRandomNumber(15000, 50000),
      hireDate: formatDate(new Date(2015 + getRandomNumber(0, 9), getRandomNumber(0, 11), getRandomNumber(1, 28))),
      address: `${getRandomNumber(1, 999)} Test Street`,
      city: getRandomItem(cities),
      province: getRandomItem(provinces),
      postalCode: `${getRandomNumber(1000, 9999)}`,
      status: 'active',
    };
  },

  // Teacher test data
  generateTeacherData: () => {
    const firstName = getRandomItem(firstNames);
    const lastName = getRandomItem(lastNames);
    
    return {
      firstName,
      lastName,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@teacher.example.com`,
      phone: `+27${getRandomNumber(100000000, 999999999)}`,
      gender: getRandomItem(['Male', 'Female']),
      dateOfBirth: formatDate(new Date(1970 + getRandomNumber(0, 25), getRandomNumber(0, 11), getRandomNumber(1, 28))),
      subjects: getRandomItem(subjects),
      qualification: 'B.Ed Honours',
      experienceYears: getRandomNumber(1, 25),
      idNumber: `${getRandomNumber(500000, 999999)}${getRandomNumber(10, 12)}${getRandomNumber(10, 31)}${getRandomNumber(1000, 9999)}${getRandomNumber(0, 9)}`,
      bankAccount: `${getRandomNumber(1000000000, 9999999999)}`,
      bankName: 'Test Bank',
      salary: getRandomNumber(25000, 60000),
      hireDate: formatDate(new Date(2015 + getRandomNumber(0, 9), getRandomNumber(0, 11), getRandomNumber(1, 28))),
      address: `${getRandomNumber(1, 999)} Test Street`,
      city: getRandomItem(cities),
      province: getRandomItem(provinces),
      postalCode: `${getRandomNumber(1000, 9999)}`,
      status: 'active',
    };
  },
};
