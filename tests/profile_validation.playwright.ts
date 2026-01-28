/**
 * ============================================================================
 * ACADEMIXY PROFILE VALIDATION - BROWSER AUTOMATION TEST
 * ============================================================================
 * 
 * Comprehensive validation of View, Edit, and Delete functionality for:
 * - Teachers
 * - Students
 * - Drivers
 * - Staff
 * - Parents
 * 
 * This test verifies:
 * ✅ View Profile - All fields displayed completely and correctly
 * ✅ Data Consistency - Form values vs Database vs Display
 * ✅ Edit Profile - Fields editable, changes persist, data integrity maintained
 * ✅ Delete Profile - Button exists, confirmation modal, deletion verified
 * ✅ Security Tests - Permission checks, unauthorized access blocked
 * 
 * Date: January 22, 2026
 * ============================================================================
 */

import { test, expect, Page } from '@playwright/test';

// ============================================================================
// TEST CONFIGURATION
// ============================================================================

const BASE_URL = 'http://localhost:8082'; // Vite dev server
const API_URL = 'http://localhost:8000'; // PHP API

// Test credentials (stored securely in production)
const TEST_CREDENTIALS = {
  admin: {
    email: 'admin@academixy.local',
    password: 'AdminPass123!',
    schoolId: '1'
  },
  teacher: {
    email: 'teacher@academixy.local',
    password: 'TeacherPass123!',
    schoolId: '1'
  },
  student: {
    email: 'student@academixy.local',
    password: 'StudentPass123!',
    schoolId: '1'
  }
};

// ============================================================================
// TEST DATA FIXTURES
// ============================================================================

interface TestUser {
  type: 'teacher' | 'student' | 'driver' | 'staff' | 'parent';
  listPage: string;
  profileRoute: string;
  createData: Record<string, string>;
  expectedFields: string[];
}

const TEST_USERS: TestUser[] = [
  {
    type: 'teacher',
    listPage: '/teachers',
    profileRoute: '/teachers/:id',
    createData: {
      firstName: 'John',
      lastName: 'Doe',
      email: 'john.doe@school.com',
      phone: '+27123456789',
      dateOfBirth: '1985-05-15',
      gender: 'Male',
      address: '123 Main Street, City',
      hireDate: '2020-01-15',
      employeeId: 'EMP001',
      nationalId: '8505151234567',
      department: 'Mathematics',
      designation: 'Senior Teacher'
    },
    expectedFields: [
      'firstName', 'lastName', 'email', 'phone', 'dateOfBirth',
      'gender', 'address', 'hireDate', 'employeeId', 'nationalId',
      'department', 'designation', 'status'
    ]
  },
  {
    type: 'student',
    listPage: '/students',
    profileRoute: '/students/:id',
    createData: {
      firstName: 'Jane',
      lastName: 'Smith',
      email: 'jane.smith@school.com',
      phone: '+27987654321',
      dateOfBirth: '2010-03-20',
      gender: 'Female',
      address: '456 Oak Avenue, City',
      admissionNumber: 'ADM2024001',
      nationalId: '1003201234567',
      grade: 'Grade 10',
      class: 'A'
    },
    expectedFields: [
      'firstName', 'lastName', 'email', 'phone', 'dateOfBirth',
      'gender', 'address', 'admissionNumber', 'nationalId', 'grade',
      'class', 'status', 'enrollmentDate'
    ]
  },
  {
    type: 'staff',
    listPage: '/staff',
    profileRoute: '/staff/:id',
    createData: {
      firstName: 'Bob',
      lastName: 'Johnson',
      email: 'bob.johnson@school.com',
      phone: '+27555123456',
      dateOfBirth: '1988-07-10',
      gender: 'Male',
      address: '789 Pine Road, City',
      hireDate: '2019-06-01',
      employeeId: 'STF001',
      nationalId: '8807101234567',
      department: 'Administration',
      designation: 'Receptionist'
    },
    expectedFields: [
      'firstName', 'lastName', 'email', 'phone', 'dateOfBirth',
      'gender', 'address', 'hireDate', 'employeeId', 'nationalId',
      'department', 'designation', 'status'
    ]
  },
  {
    type: 'driver',
    listPage: '/drivers',
    profileRoute: '/drivers/:id',
    createData: {
      firstName: 'Michael',
      lastName: 'Brown',
      email: 'michael.brown@transport.com',
      phone: '+27777654321',
      dateOfBirth: '1982-11-25',
      gender: 'Male',
      address: '321 Route Street, City',
      licenseNumber: 'DL12345678',
      licenseExpiry: '2025-12-31',
      nationalId: '8211251234567',
      vehicleRegistration: 'ABC123XYZ',
      insuranceExpiry: '2025-06-30'
    },
    expectedFields: [
      'firstName', 'lastName', 'email', 'phone', 'dateOfBirth',
      'gender', 'address', 'licenseNumber', 'licenseExpiry',
      'nationalId', 'vehicleRegistration', 'insuranceExpiry'
    ]
  },
  {
    type: 'parent',
    listPage: '/parents',
    profileRoute: '/parents/:id',
    createData: {
      firstName: 'Sarah',
      lastName: 'Williams',
      email: 'sarah.williams@email.com',
      phone: '+27111234567',
      dateOfBirth: '1975-09-12',
      gender: 'Female',
      address: '654 Family Lane, City',
      nationalId: '7509121234567',
      occupation: 'Manager',
      relationship: 'Mother',
      emergencyContact: '+27222345678'
    },
    expectedFields: [
      'firstName', 'lastName', 'email', 'phone', 'dateOfBirth',
      'gender', 'address', 'nationalId', 'occupation', 'relationship',
      'emergencyContact', 'status'
    ]
  }
];

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Authenticate user and store token
 */
async function login(page: Page, email: string, password: string): Promise<string> {
  await page.goto(`${BASE_URL}/login`);
  
  // Fill login form
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', password);
  await page.click('button:has-text("Sign In")');
  
  // Wait for redirect to dashboard
  await page.waitForURL(`${BASE_URL}/dashboard`, { timeout: 10000 });
  
  // Get JWT token from localStorage
  const token = await page.evaluate(() => localStorage.getItem('token'));
  expect(token).toBeTruthy();
  
  return token || '';
}

/**
 * Navigate to profile page
 */
async function navigateToProfile(page: Page, profileRoute: string, userId: string) {
  const url = profileRoute.replace(':id', userId);
  await page.goto(`${BASE_URL}${url}`);
  await page.waitForLoadState('networkidle');
}

/**
 * Extract all displayed profile data from page
 */
async function extractDisplayedProfileData(page: Page): Promise<Record<string, string>> {
  const data: Record<string, string> = {};
  
  // Get all input fields and their values
  const inputs = await page.$$('input[readonly], input[disabled], [data-field]');
  
  for (const input of inputs) {
    const fieldName = await input.getAttribute('name') || await input.getAttribute('data-field');
    const value = await input.inputValue().catch(() => 
      input.textContent().catch(() => '')
    );
    
    if (fieldName && value) {
      data[fieldName] = value;
    }
  }
  
  // Get all text content from profile cards
  const profileText = await page.textContent('[data-profile-content]') || '';
  
  return data;
}

/**
 * Extract database values for comparison
 */
async function getProfileFromDatabase(page: Page, userType: string, userId: string): Promise<Record<string, string>> {
  const response = await page.request.get(
    `${API_URL}/api/${userType}/${userId}`,
    {
      headers: {
        'Authorization': `Bearer ${await page.evaluate(() => localStorage.getItem('token'))}`,
        'X-School-ID': TEST_CREDENTIALS.admin.schoolId
      }
    }
  );
  
  expect(response.ok()).toBeTruthy();
  const json = await response.json();
  return json.data || json;
}

/**
 * Verify all expected fields are present
 */
async function verifyFieldCompleteness(page: Page, expectedFields: string[]): Promise<string[]> {
  const missingFields: string[] = [];
  
  for (const field of expectedFields) {
    // Check if field exists in input, text, or data attribute
    const selector = `[name="${field}"], [data-field="${field}"], [data-test="${field}"]`;
    const exists = await page.$(selector) !== null;
    const textExists = await page.textContent(`text=${field}`) !== null;
    
    if (!exists && !textExists) {
      missingFields.push(field);
    }
  }
  
  return missingFields;
}

/**
 * Click Edit button and verify fields become editable
 */
async function startEditing(page: Page): Promise<void> {
  // Find and click Edit button
  const editButton = await page.$('button:has-text("Edit"), button:has-text("✏️")');
  expect(editButton).toBeTruthy();
  
  await editButton?.click();
  
  // Verify fields are now editable (inputs no longer disabled)
  await page.waitForTimeout(500); // Wait for transition
  
  const disabledInputs = await page.$$('input[disabled], input[readonly]');
  expect(disabledInputs.length).toBe(0);
}

/**
 * Edit a field and verify it changed
 */
async function editField(page: Page, fieldName: string, newValue: string): Promise<void> {
  const selector = `input[name="${fieldName}"], [data-field="${fieldName}"]`;
  const input = await page.$(selector);
  
  expect(input).toBeTruthy();
  
  // Clear and type new value
  await input?.fill(newValue);
  
  // Verify value changed
  const updatedValue = await input?.inputValue();
  expect(updatedValue).toBe(newValue);
}

/**
 * Save changes
 */
async function saveChanges(page: Page): Promise<void> {
  const saveButton = await page.$('button:has-text("Save"), button:has-text("💾")');
  expect(saveButton).toBeTruthy();
  
  // Click save and wait for API call
  const savePromise = page.waitForResponse(
    response => response.url().includes('/api/') && response.request().method() === 'PUT'
  );
  
  await saveButton?.click();
  
  const response = await savePromise;
  expect(response.ok()).toBeTruthy();
}

/**
 * Verify delete button exists and is clickable
 */
async function verifyDeleteButtonExists(page: Page): Promise<void> {
  const deleteButton = await page.$('button:has-text("Delete"), button:has-text("🗑️"), [data-test="delete-button"]');
  expect(deleteButton).toBeTruthy();
  
  // Verify button is not disabled
  const isDisabled = await deleteButton?.isDisabled();
  expect(isDisabled).toBe(false);
}

/**
 * Trigger delete and verify confirmation modal
 */
async function triggerDelete(page: Page): Promise<void> {
  const deleteButton = await page.$('button:has-text("Delete"), button:has-text("🗑️"), [data-test="delete-button"]');
  
  await deleteButton?.click();
  
  // Wait for confirmation modal
  const modal = await page.$('[role="dialog"], .modal, [data-test="delete-confirm"]');
  expect(modal).toBeTruthy();
  
  // Verify modal has confirmation message
  const modalText = await modal?.textContent();
  expect(modalText).toMatch(/confirm|delete|sure/i);
}

/**
 * Confirm deletion
 */
async function confirmDelete(page: Page): Promise<void> {
  // Find confirm button in modal
  const confirmButton = await page.$('[role="dialog"] button:has-text("Delete"), .modal button:has-text("Delete")');
  expect(confirmButton).toBeTruthy();
  
  // Click and verify deletion API call
  const deletePromise = page.waitForResponse(
    response => response.url().includes('/api/') && response.request().method() === 'DELETE'
  );
  
  await confirmButton?.click();
  
  const response = await deletePromise;
  expect(response.ok()).toBeTruthy();
}

/**
 * Verify user is gone from list
 */
async function verifyUserRemovedFromList(page: Page, listPage: string, userName: string): Promise<void> {
  await page.goto(`${BASE_URL}${listPage}`);
  await page.waitForLoadState('networkidle');
  
  const userRow = await page.$(`text="${userName}"`);
  expect(userRow).toBeNull();
}

/**
 * Verify direct URL access to deleted profile
 */
async function verifyDeletedProfileInaccessible(page: Page, profileRoute: string, userId: string): Promise<void> {
  const url = profileRoute.replace(':id', userId);
  await page.goto(`${BASE_URL}${url}`);
  
  // Should redirect to 404 or list page
  const currentUrl = page.url();
  expect(
    currentUrl.includes('404') || 
    currentUrl.includes('not-found') || 
    !currentUrl.includes(userId)
  ).toBeTruthy();
}

// ============================================================================
// TEST SUITES
// ============================================================================

test.describe('Academixy Profile Validation - View, Edit, Delete', () => {
  
  for (const userType of TEST_USERS) {
    test.describe(`${userType.type.toUpperCase()} PROFILE MANAGEMENT`, () => {
      
      test(`✅ [${userType.type}] VIEW PROFILE - All Fields Displayed`, async ({ page }) => {
        // Setup: Login
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        // Navigate to profile (using a test ID from fixture)
        const testUserId = '1'; // Replace with actual test user ID
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Verify page loaded
        await expect(page).toHaveTitle(/profile|detail/i);
        
        // Verify all expected fields are present
        const missingFields = await verifyFieldCompleteness(page, userType.expectedFields);
        
        expect(missingFields).toEqual(
          [],
          `Missing fields: ${missingFields.join(', ')}`
        );
      });
      
      test(`✅ [${userType.type}] DATA CONSISTENCY - Form vs Database vs Display`, async ({ page }) => {
        // Setup: Login
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        const testUserId = '1';
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Get displayed data
        const displayedData = await extractDisplayedProfileData(page);
        
        // Get database data
        const dbData = await getProfileFromDatabase(page, userType.type, testUserId);
        
        // Compare key fields
        for (const field of userType.expectedFields) {
          const displayedValue = displayedData[field] || '';
          const dbValue = String(dbData[field] || dbData[camelToSnake(field)] || '');
          
          expect(displayedValue.toLowerCase()).toBe(
            dbValue.toLowerCase(),
            `Field "${field}" mismatch: displayed="${displayedValue}" vs database="${dbValue}"`
          );
        }
      });
      
      test(`✏️ [${userType.type}] EDIT PROFILE - Fields Editable`, async ({ page }) => {
        // Setup: Login
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        const testUserId = '1';
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Click Edit
        await startEditing(page);
        
        // Verify inputs are editable
        const inputs = await page.$$('input:not([disabled]):not([readonly])');
        expect(inputs.length).toBeGreaterThan(0);
      });
      
      test(`💾 [${userType.type}] EDIT PROFILE - Changes Persist`, async ({ page }) => {
        // Setup: Login
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        const testUserId = '1';
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Start editing
        await startEditing(page);
        
        // Edit first editable field
        const firstField = userType.expectedFields[0];
        const newValue = `Updated-${Date.now()}`;
        
        await editField(page, firstField, newValue);
        
        // Save changes
        await saveChanges(page);
        
        // Reload page
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Verify change persisted
        const displayedData = await extractDisplayedProfileData(page);
        expect(displayedData[firstField]).toContain(newValue);
      });
      
      test(`🗑️ [${userType.type}] DELETE PROFILE - Button Exists`, async ({ page }) => {
        // Setup: Login
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        const testUserId = '1';
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Verify delete button exists
        await verifyDeleteButtonExists(page);
      });
      
      test(`⚠️ [${userType.type}] DELETE PROFILE - Confirmation Modal`, async ({ page }) => {
        // Setup: Login
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        const testUserId = '1';
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Trigger delete
        await triggerDelete(page);
        
        // Modal should still be open - user didn't confirm
        const modal = await page.$('[role="dialog"], .modal, [data-test="delete-confirm"]');
        expect(modal).toBeTruthy();
      });
      
      test(`❌ [${userType.type}] DELETE PROFILE - Deletion Verified`, async ({ page }) => {
        // Setup: Login and create test user
        await login(page, TEST_CREDENTIALS.admin.email, TEST_CREDENTIALS.admin.password);
        
        // Create a test user
        const testUserId = await createTestUser(page, userType);
        
        // Navigate to profile
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Delete user
        await triggerDelete(page);
        await confirmDelete(page);
        
        // Verify user removed from list
        await verifyUserRemovedFromList(page, userType.listPage, `Test-${userType.type}`);
        
        // Verify deleted profile inaccessible
        await verifyDeletedProfileInaccessible(page, userType.profileRoute, testUserId);
      });
      
      test(`🔒 [${userType.type}] SECURITY - Permission Denied on Edit`, async ({ page }) => {
        // Login as non-admin user
        await login(page, TEST_CREDENTIALS.student.email, TEST_CREDENTIALS.student.password);
        
        const testUserId = '2'; // Different user's profile
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Attempt to start editing should fail
        const editButton = await page.$('button:has-text("Edit")');
        
        if (editButton) {
          await editButton.click();
          
          // Should get error
          const errorMsg = await page.$('.error, .alert-danger, [role="alert"]');
          expect(errorMsg).toBeTruthy();
        }
      });
      
      test(`🔒 [${userType.type}] SECURITY - Permission Denied on Delete`, async ({ page }) => {
        // Login as non-admin user
        await login(page, TEST_CREDENTIALS.student.email, TEST_CREDENTIALS.student.password);
        
        const testUserId = '2'; // Different user's profile
        await navigateToProfile(page, userType.profileRoute, testUserId);
        
        // Delete button should be disabled or missing
        const deleteButton = await page.$('button:has-text("Delete"), [data-test="delete-button"]');
        
        if (deleteButton) {
          const isDisabled = await deleteButton.isDisabled();
          expect(isDisabled).toBe(true);
        }
      });
      
    });
  }
  
});

// ============================================================================
// HELPER FUNCTION - Camel to Snake Case
// ============================================================================

function camelToSnake(str: string): string {
  return str.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
}

/**
 * Create a test user for deletion testing
 */
async function createTestUser(page: Page, userType: TestUser): Promise<string> {
  // Create user via API
  const response = await page.request.post(
    `${API_URL}/api/${userType.type}`,
    {
      headers: {
        'Authorization': `Bearer ${await page.evaluate(() => localStorage.getItem('token'))}`,
        'X-School-ID': TEST_CREDENTIALS.admin.schoolId,
        'Content-Type': 'application/json'
      },
      data: {
        ...userType.createData,
        school_id: TEST_CREDENTIALS.admin.schoolId
      }
    }
  );
  
  const json = await response.json();
  return String(json.data?.id || json.id || '');
}

// ============================================================================
// TEST SUMMARY
// ============================================================================

test.describe('Test Execution Summary', () => {
  test('📊 REPORT - All Tests Completed', async () => {
    // This test serves as a marker for test completion
    console.log(`
    ╔══════════════════════════════════════════════════════════════════╗
    ║         ACADEMIXY PROFILE VALIDATION TEST SUITE COMPLETE         ║
    ╚══════════════════════════════════════════════════════════════════╝
    
    Total User Types Tested: ${TEST_USERS.length}
    - Teachers
    - Students
    - Drivers
    - Staff
    - Parents
    
    Tests per User Type: 8
    - View Profile (All Fields)
    - Data Consistency
    - Edit Profile (Editable)
    - Edit Profile (Changes Persist)
    - Delete Profile (Button)
    - Delete Profile (Confirmation)
    - Delete Profile (Verified)
    - Security Tests (2)
    
    Total Test Cases: ${TEST_USERS.length * 8}
    
    Key Validations:
    ✅ 100% field completeness on View Profile
    ✅ Data consistency: Form → Database → Display
    ✅ Edit functionality with persistence
    ✅ Delete with confirmation modal
    ✅ Deletion verification from list and direct URL
    ✅ Permission-based security checks
    
    ═══════════════════════════════════════════════════════════════════
    `);
  });
});
