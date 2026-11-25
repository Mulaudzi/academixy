import { isSchoolType } from "@/lib/schoolProfile";

export const registrationPatterns = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  phone: /^\+?[0-9][0-9\s().-]{6,24}$/,
  name: /^[\p{L}\p{M}][\p{L}\p{M}\s'.-]*$/u,
};

export const REGISTRATION_PASSWORD_MIN_LENGTH = 8;

export const validateRegistrationField = (field: string, value: string): string | undefined => {
  const clean = value.trim();
  if (["firstName", "lastName", "principalName"].includes(field)) {
    if (clean.length < 2 || clean.length > 100 || !registrationPatterns.name.test(clean)) return "Enter a valid name";
  }
  if (["email", "schoolEmail", "groupEmail", "billingEmail"].includes(field) && clean && !registrationPatterns.email.test(clean)) return "Enter a valid email address";
  if (["phone", "schoolPhone", "groupPhone"].includes(field) && clean && !registrationPatterns.phone.test(clean)) return "Enter a valid phone number";
  if (field === "website" && clean) {
    try { const url = new URL(clean); if (!['http:', 'https:'].includes(url.protocol)) return "Use an http or https URL"; }
    catch { return "Enter a valid website URL"; }
  }
  if (field === "yearFounded" && clean) {
    const year = Number(clean);
    if (!Number.isInteger(year) || year < 1600 || year > new Date().getFullYear()) return "Enter a valid founding year";
  }
  if (field === "schoolType" && !isSchoolType(clean)) return "Select a school type";
  if (field === "schoolRegistration" && clean && (clean.length < 2 || /[\p{Cc}\p{Cf}]/u.test(clean))) {
    return "Enter a valid school registration number";
  }
  const limits: Record<string, number> = {
    schoolName: 255, city: 100, province: 100, address: 1000,
    schoolRegistration: 100, organizationName: 255, groupCity: 100,
    groupProvince: 100, groupAddress: 1000,
  };
  if (limits[field] && clean.length > limits[field]) return "Value is too long";
  if (field === "schoolName" && clean && clean.length < 2) return "Enter a valid school name";
  return undefined;
};

export const validateRegistrationPassword = (value: string): string | undefined => {
  if (value.length < REGISTRATION_PASSWORD_MIN_LENGTH || value.length > 1024 || !/\p{L}/u.test(value) || !/[0-9]/.test(value)) {
    return "Use 8 to 1024 characters with at least one letter and one number";
  }
  return undefined;
};
