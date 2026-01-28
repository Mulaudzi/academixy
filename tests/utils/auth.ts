import { Page } from '@playwright/test';

/**
 * Authentication utilities for testing with different user roles
 */

interface UserCredentials {
  email: string;
  password: string;
  role: string;
}

const ROLE_CREDENTIALS: Record<string, UserCredentials> = {
  admin: {
    email: 'admin@academixy.com',
    password: 'password',
    role: 'admin',
  },
  developer: {
    email: 'developer@academixy.com',
    password: 'password',
    role: 'developer',
  },
  teacher: {
    email: 'teacher@academixy.com',
    password: 'password',
    role: 'teacher',
  },
  student: {
    email: 'student@academixy.com',
    password: 'password',
    role: 'student',
  },
  parent: {
    email: 'parent@academixy.com',
    password: 'password',
    role: 'parent',
  },
  staff: {
    email: 'staff@academixy.com',
    password: 'password',
    role: 'staff',
  },
};

/**
 * Login with a specific role
 */
export async function loginAs(page: Page, role: string): Promise<string> {
  const credentials = ROLE_CREDENTIALS[role.toLowerCase()];
  
  if (!credentials) {
    throw new Error(`Unknown role: ${role}`);
  }

  // Navigate to login
  await page.goto('/login');
  
  // Fill login form
  await page.fill('input[type="email"]', credentials.email);
  await page.fill('input[type="password"]', credentials.password);
  
  // Submit
  await page.click('button[type="submit"]');
  
  // Wait for navigation to dashboard
  await page.waitForNavigation({ waitUntil: 'networkidle' });
  await page.waitForTimeout(500); // Small delay to ensure auth is processed
  
  // Extract and store token from localStorage
  const token = await page.evaluate(() => {
    return localStorage.getItem('auth_token') || '';
  });
  
  return token;
}

/**
 * Logout current user
 */
export async function logout(page: Page): Promise<void> {
  await page.evaluate(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user');
  });
  
  await page.goto('/login');
}

/**
 * Get current auth token
 */
export async function getAuthToken(page: Page): Promise<string> {
  return await page.evaluate(() => {
    return localStorage.getItem('auth_token') || '';
  });
}

/**
 * Check if user is authenticated
 */
export async function isAuthenticated(page: Page): Promise<boolean> {
  const token = await getAuthToken(page);
  return !!token;
}

/**
 * Get current user info
 */
export async function getCurrentUser(page: Page): Promise<any> {
  return await page.evaluate(() => {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  });
}

/**
 * Set auth token (for API calls)
 */
export async function setAuthToken(page: Page, token: string): Promise<void> {
  await page.evaluate((t) => {
    localStorage.setItem('auth_token', t);
  }, token);
}

export { ROLE_CREDENTIALS };
