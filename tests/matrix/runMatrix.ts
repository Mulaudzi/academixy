/**
 * Test matrix orchestrator
 * Coordinates running comprehensive tests across all pages and roles
 */

import { Page } from 'playwright';
import { PageRoute, CRUDOperation, discoverPages, getPagesByRole } from './discoverPages';
import { loginAs, logout } from '../utils/auth';

export interface PageTestResult {
  page: string;
  path: string;
  role: string;
  operation: CRUDOperation;
  status: 'PASS' | 'FAIL' | 'SKIP' | 'BLOCKED';
  statusCode?: number;
  message: string;
  duration: number;
  timestamp: Date;
  errors?: string[];
  warnings?: string[];
}

export interface TestExecutionSummary {
  totalTests: number;
  passed: number;
  failed: number;
  skipped: number;
  blocked: number;
  duration: number;
  byRole: Record<string, RoleTestSummary>;
  byOperation: Record<string, OperationTestSummary>;
}

export interface RoleTestSummary {
  role: string;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  percentage: number;
}

export interface OperationTestSummary {
  operation: string;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  percentage: number;
}

/**
 * Page test executor
 */
export class PageTestExecutor {
  private results: PageTestResult[] = [];
  private page: Page;
  private currentRole: string = 'public';

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Test a page with a specific role and operation
   */
  async testPage(
    pageRoute: PageRoute,
    role: string,
    operation: CRUDOperation,
    entityId?: string
  ): Promise<PageTestResult> {
    const startTime = Date.now();
    const result: PageTestResult = {
      page: pageRoute.name,
      path: pageRoute.path,
      role,
      operation,
      status: 'PASS',
      message: '',
      duration: 0,
      timestamp: new Date(),
      errors: [],
      warnings: [],
    };

    try {
      // Check if role has access to this page
      if (!pageRoute.roles.includes(role) && !pageRoute.roles.includes('public')) {
        result.status = 'SKIP';
        result.message = `Role '${role}' not allowed on page`;
        result.statusCode = 403;
        return result;
      }

      // Check if operation is supported on this page
      if (!pageRoute.operations.includes(operation)) {
        result.status = 'SKIP';
        result.message = `Operation '${operation}' not supported on this page`;
        return result;
      }

      // Login if not public page
      if (role !== 'public') {
        const loginResult = await loginAs(this.page, role as any);
        if (!loginResult) {
          result.status = 'BLOCKED';
          result.message = `Failed to login as '${role}'`;
          result.statusCode = 401;
          result.errors?.push('Authentication failed');
          return result;
        }
        this.currentRole = role;
      }

      // Navigate to page
      const path = entityId ? pageRoute.path.replace(':id', entityId) : pageRoute.path;
      await this.page.goto(`http://localhost:8080${path}`, { waitUntil: 'networkidle' });

      // Check page load
      const pageOk = await this.validatePageLoad();
      if (!pageOk) {
        result.status = 'FAIL';
        result.message = 'Page failed to load properly';
        result.statusCode = 500;
        result.errors?.push('Page load validation failed');
        return result;
      }

      // Check for permission error
      const hasPermissionError = await this.checkPermissionError();
      if (hasPermissionError) {
        result.status = 'FAIL';
        result.message = `Permission denied for operation '${operation}'`;
        result.statusCode = 403;
        return result;
      }

      // Test specific operation
      switch (operation) {
        case 'READ':
          result.statusCode = 200;
          result.message = 'Page read successfully';
          break;

        case 'CREATE':
          if (pageRoute.forms) {
            const createResult = await this.testCreateOperation();
            result.statusCode = createResult ? 201 : 400;
            result.message = createResult ? 'Create successful' : 'Create validation failed';
          } else {
            result.status = 'SKIP';
            result.message = 'No create form on this page';
          }
          break;

        case 'UPDATE':
          if (pageRoute.forms) {
            const updateResult = await this.testUpdateOperation();
            result.statusCode = updateResult ? 200 : 400;
            result.message = updateResult ? 'Update successful' : 'Update validation failed';
          } else {
            result.status = 'SKIP';
            result.message = 'No update form on this page';
          }
          break;

        case 'DELETE':
          if (pageRoute.operations.includes('DELETE')) {
            const deleteResult = await this.testDeleteOperation();
            result.statusCode = deleteResult ? 200 : 400;
            result.message = deleteResult ? 'Delete successful' : 'Delete validation failed';
          } else {
            result.status = 'SKIP';
            result.message = 'Delete not supported on this page';
          }
          break;
      }

      // Check for interactive elements
      if (pageRoute.interactive) {
        const interactiveOk = await this.validateInteractiveElements();
        if (!interactiveOk) {
          result.warnings?.push('Some interactive elements missing or not functional');
        }
      }

      result.duration = Date.now() - startTime;
      this.results.push(result);

      return result;
    } catch (error) {
      result.status = 'FAIL';
      result.message = `Test execution failed: ${error}`;
      result.errors?.push(String(error));
      result.duration = Date.now() - startTime;
      this.results.push(result);

      return result;
    } finally {
      // Logout if needed
      if (role !== 'public') {
        await logout(this.page);
      }
    }
  }

  /**
   * Validate page load
   */
  private async validatePageLoad(): Promise<boolean> {
    try {
      // Check that page has content
      const content = await this.page.content();
      return content.length > 100;
    } catch {
      return false;
    }
  }

  /**
   * Check for permission error
   */
  private async checkPermissionError(): Promise<boolean> {
    try {
      const errorText = await this.page.innerText('body');
      return errorText.toLowerCase().includes('permission denied') ||
        errorText.toLowerCase().includes('unauthorized') ||
        errorText.toLowerCase().includes('403');
    } catch {
      return false;
    }
  }

  /**
   * Test CREATE operation
   */
  private async testCreateOperation(): Promise<boolean> {
    try {
      // Find form fields and fill with test data
      const inputs = await this.page.locator('input, textarea, select').all();
      
      for (const input of inputs) {
        const type = await input.getAttribute('type');
        const name = await input.getAttribute('name');

        if (type === 'text' || type === 'email' || type === 'password') {
          await input.fill(`test-${Date.now()}`);
        } else if (type === 'number') {
          await input.fill('1');
        } else if (name) {
          await input.fill('test-value');
        }
      }

      // Find and click submit button
      const submitButton = this.page.locator('button[type="submit"]').first();
      if (await submitButton.isVisible()) {
        await submitButton.click();
        await this.page.waitForTimeout(1000);
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Test UPDATE operation
   */
  private async testUpdateOperation(): Promise<boolean> {
    try {
      // Similar to CREATE but for update
      const inputs = await this.page.locator('input[type="text"], textarea').all();
      
      for (const input of inputs) {
        const currentValue = await input.inputValue();
        if (currentValue) {
          await input.fill(`updated-${Date.now()}`);
        }
      }

      const submitButton = this.page.locator('button[type="submit"]').first();
      if (await submitButton.isVisible()) {
        await submitButton.click();
        await this.page.waitForTimeout(1000);
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Test DELETE operation
   */
  private async testDeleteOperation(): Promise<boolean> {
    try {
      // Find delete button
      const deleteButton = this.page.locator('button:has-text("Delete"), button:has-text("Remove")').first();
      
      if (await deleteButton.isVisible()) {
        await deleteButton.click();
        
        // Handle confirmation dialog
        const confirmButton = this.page.locator('button:has-text("Confirm"), button:has-text("Yes")').first();
        if (await confirmButton.isVisible()) {
          await confirmButton.click();
        }
        
        await this.page.waitForTimeout(1000);
        return true;
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Validate interactive elements
   */
  private async validateInteractiveElements(): Promise<boolean> {
    try {
      const buttons = await this.page.locator('button').all();
      const clickableButtons = buttons.filter(async (btn) => await btn.isVisible());
      return clickableButtons.length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Get test results
   */
  getResults(): PageTestResult[] {
    return this.results;
  }

  /**
   * Get summary
   */
  getSummary(): TestExecutionSummary {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.status === 'PASS').length;
    const failed = this.results.filter((r) => r.status === 'FAIL').length;
    const skipped = this.results.filter((r) => r.status === 'SKIP').length;
    const blocked = this.results.filter((r) => r.status === 'BLOCKED').length;
    const duration = this.results.reduce((sum, r) => sum + r.duration, 0);

    // By role
    const byRole: Record<string, RoleTestSummary> = {};
    this.results.forEach((r) => {
      if (!byRole[r.role]) {
        byRole[r.role] = { role: r.role, total: 0, passed: 0, failed: 0, skipped: 0, percentage: 0 };
      }
      byRole[r.role].total++;
      if (r.status === 'PASS') byRole[r.role].passed++;
      if (r.status === 'FAIL') byRole[r.role].failed++;
      if (r.status === 'SKIP') byRole[r.role].skipped++;
      byRole[r.role].percentage = Math.round((byRole[r.role].passed / byRole[r.role].total) * 100);
    });

    // By operation
    const byOperation: Record<string, OperationTestSummary> = {};
    this.results.forEach((r) => {
      if (!byOperation[r.operation]) {
        byOperation[r.operation] = { operation: r.operation, total: 0, passed: 0, failed: 0, skipped: 0, percentage: 0 };
      }
      byOperation[r.operation].total++;
      if (r.status === 'PASS') byOperation[r.operation].passed++;
      if (r.status === 'FAIL') byOperation[r.operation].failed++;
      if (r.status === 'SKIP') byOperation[r.operation].skipped++;
      byOperation[r.operation].percentage = Math.round((byOperation[r.operation].passed / byOperation[r.operation].total) * 100);
    });

    return {
      totalTests: total,
      passed,
      failed,
      skipped,
      blocked,
      duration,
      byRole,
      byOperation,
    };
  }
}

/**
 * Matrix test coordinator
 */
export class MatrixTestCoordinator {
  private executor: PageTestExecutor;
  private results: PageTestResult[] = [];

  constructor(page: Page) {
    this.executor = new PageTestExecutor(page);
  }

  /**
   * Run complete test matrix
   */
  async runCompleteMatrix(): Promise<TestExecutionSummary> {
    const matrix = discoverPages();

    for (const role of matrix.roles) {
      const pages = getPagesByRole(role);

      for (const page of pages) {
        for (const operation of page.operations) {
          const result = await this.executor.testPage(page, role, operation);
          this.results.push(result);

          // Add small delay between tests
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
    }

    return this.getSummary();
  }

  /**
   * Run tests for specific role
   */
  async runRoleMatrix(role: string): Promise<PageTestResult[]> {
    const pages = getPagesByRole(role);

    for (const page of pages) {
      for (const operation of page.operations) {
        const result = await this.executor.testPage(page, role, operation);
        this.results.push(result);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    return this.results;
  }

  /**
   * Get summary
   */
  getSummary(): TestExecutionSummary {
    const total = this.results.length;
    const passed = this.results.filter((r) => r.status === 'PASS').length;
    const failed = this.results.filter((r) => r.status === 'FAIL').length;
    const skipped = this.results.filter((r) => r.status === 'SKIP').length;
    const blocked = this.results.filter((r) => r.status === 'BLOCKED').length;
    const duration = this.results.reduce((sum, r) => sum + r.duration, 0);

    const byRole: Record<string, RoleTestSummary> = {};
    const byOperation: Record<string, OperationTestSummary> = {};

    this.results.forEach((r) => {
      if (!byRole[r.role]) {
        byRole[r.role] = { role: r.role, total: 0, passed: 0, failed: 0, skipped: 0, percentage: 0 };
      }
      byRole[r.role].total++;
      if (r.status === 'PASS') byRole[r.role].passed++;
      if (r.status === 'FAIL') byRole[r.role].failed++;
      if (r.status === 'SKIP') byRole[r.role].skipped++;
      byRole[r.role].percentage = Math.round((byRole[r.role].passed / byRole[r.role].total) * 100);

      if (!byOperation[r.operation]) {
        byOperation[r.operation] = { operation: r.operation, total: 0, passed: 0, failed: 0, skipped: 0, percentage: 0 };
      }
      byOperation[r.operation].total++;
      if (r.status === 'PASS') byOperation[r.operation].passed++;
      if (r.status === 'FAIL') byOperation[r.operation].failed++;
      if (r.status === 'SKIP') byOperation[r.operation].skipped++;
      byOperation[r.operation].percentage = Math.round((byOperation[r.operation].passed / byOperation[r.operation].total) * 100);
    });

    return {
      totalTests: total,
      passed,
      failed,
      skipped,
      blocked,
      duration,
      byRole,
      byOperation,
    };
  }
}
