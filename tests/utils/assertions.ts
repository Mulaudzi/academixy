/**
 * Standardized assertions for test verification
 * Used to validate API responses, UI elements, and database state
 */

export interface AssertionResult {
  passed: boolean;
  message: string;
  expected?: unknown;
  actual?: unknown;
  timestamp: Date;
}

/**
 * Assert that an HTTP response has the expected status code
 */
export function assertStatus(
  actual: number,
  expected: number = 200
): AssertionResult {
  const passed = actual === expected;
  return {
    passed,
    message: passed
      ? `✓ Status ${actual} as expected`
      : `✗ Expected status ${expected}, got ${actual}`,
    expected,
    actual,
    timestamp: new Date(),
  };
}

/**
 * Assert that a response is successful (2xx status)
 */
export function assertSuccess(statusCode: number): AssertionResult {
  const passed = statusCode >= 200 && statusCode < 300;
  return {
    passed,
    message: passed
      ? `✓ Response successful (${statusCode})`
      : `✗ Expected 2xx status, got ${statusCode}`,
    expected: '2xx',
    actual: statusCode,
    timestamp: new Date(),
  };
}

/**
 * Assert that a response is an error (4xx or 5xx)
 */
export function assertError(statusCode: number): AssertionResult {
  const passed = statusCode >= 400;
  return {
    passed,
    message: passed
      ? `✓ Response error (${statusCode})`
      : `✗ Expected 4xx/5xx status, got ${statusCode}`,
    expected: '4xx/5xx',
    actual: statusCode,
    timestamp: new Date(),
  };
}

/**
 * Assert that an object has a property
 */
export function assertHasProperty(
  obj: unknown,
  property: string
): AssertionResult {
  const passed = typeof obj === 'object' && obj !== null && property in obj;
  return {
    passed,
    message: passed
      ? `✓ Property '${property}' exists`
      : `✗ Property '${property}' not found`,
    expected: property,
    actual: Object.keys(obj || {}),
    timestamp: new Date(),
  };
}

/**
 * Assert that an object property equals a value
 */
export function assertEqual(
  actual: unknown,
  expected: unknown,
  path: string = 'value'
): AssertionResult {
  const passed = actual === expected;
  return {
    passed,
    message: passed
      ? `✓ ${path} equals ${expected}`
      : `✗ ${path}: expected '${expected}', got '${actual}'`,
    expected,
    actual,
    timestamp: new Date(),
  };
}

/**
 * Assert that a value is truthy
 */
export function assertTrue(value: unknown, label: string = 'value'): AssertionResult {
  const passed = !!value;
  return {
    passed,
    message: passed ? `✓ ${label} is truthy` : `✗ ${label} is not truthy`,
    expected: true,
    actual: value,
    timestamp: new Date(),
  };
}

/**
 * Assert that a value is falsy
 */
export function assertFalse(value: unknown, label: string = 'value'): AssertionResult {
  const passed = !value;
  return {
    passed,
    message: passed ? `✓ ${label} is falsy` : `✗ ${label} is not falsy`,
    expected: false,
    actual: value,
    timestamp: new Date(),
  };
}

/**
 * Assert that an array contains an element
 */
export function assertContains(
  array: unknown[],
  element: unknown,
  label: string = 'array'
): AssertionResult {
  const passed = Array.isArray(array) && array.includes(element);
  return {
    passed,
    message: passed
      ? `✓ ${label} contains '${element}'`
      : `✗ ${label} does not contain '${element}'`,
    expected: element,
    actual: array,
    timestamp: new Date(),
  };
}

/**
 * Assert that an array has a minimum length
 */
export function assertMinLength(
  array: unknown[],
  minLength: number,
  label: string = 'array'
): AssertionResult {
  const passed = Array.isArray(array) && array.length >= minLength;
  return {
    passed,
    message: passed
      ? `✓ ${label} has at least ${minLength} items`
      : `✗ ${label} has only ${array?.length || 0} items (expected >= ${minLength})`,
    expected: minLength,
    actual: array?.length,
    timestamp: new Date(),
  };
}

/**
 * Assert that a string matches a regex pattern
 */
export function assertMatches(
  value: string,
  pattern: RegExp,
  label: string = 'value'
): AssertionResult {
  const passed = pattern.test(value);
  return {
    passed,
    message: passed
      ? `✓ ${label} matches pattern ${pattern}`
      : `✗ ${label} does not match pattern ${pattern}`,
    expected: pattern.toString(),
    actual: value,
    timestamp: new Date(),
  };
}

/**
 * Assert that a page/element is visible
 */
export function assertVisible(isVisible: boolean, label: string = 'element'): AssertionResult {
  const passed = isVisible;
  return {
    passed,
    message: passed
      ? `✓ ${label} is visible`
      : `✗ ${label} is not visible`,
    expected: true,
    actual: isVisible,
    timestamp: new Date(),
  };
}

/**
 * Assert that a page/element exists
 */
export function assertExists(exists: boolean, label: string = 'element'): AssertionResult {
  const passed = exists;
  return {
    passed,
    message: passed
      ? `✓ ${label} exists`
      : `✗ ${label} does not exist`,
    expected: true,
    actual: exists,
    timestamp: new Date(),
  };
}

/**
 * Assert that an element has text content
 */
export function assertTextContent(
  actual: string,
  expected: string,
  label: string = 'element'
): AssertionResult {
  const passed = actual && actual.includes(expected);
  return {
    passed,
    message: passed
      ? `✓ ${label} contains text '${expected}'`
      : `✗ ${label}: expected text '${expected}', got '${actual}'`,
    expected,
    actual,
    timestamp: new Date(),
  };
}

/**
 * Assert that a button is clickable (visible and enabled)
 */
export function assertClickable(
  isVisible: boolean,
  isEnabled: boolean,
  label: string = 'button'
): AssertionResult {
  const passed = isVisible && isEnabled;
  return {
    passed,
    message: passed
      ? `✓ ${label} is clickable`
      : `✗ ${label} is not clickable (visible: ${isVisible}, enabled: ${isEnabled})`,
    expected: { visible: true, enabled: true },
    actual: { visible: isVisible, enabled: isEnabled },
    timestamp: new Date(),
  };
}

/**
 * Assert that form validation shows error
 */
export function assertValidationError(
  hasError: boolean,
  field: string
): AssertionResult {
  const passed = hasError;
  return {
    passed,
    message: passed
      ? `✓ Validation error shown for '${field}'`
      : `✗ No validation error for '${field}'`,
    expected: true,
    actual: hasError,
    timestamp: new Date(),
  };
}

/**
 * Assert that a redirect occurred
 */
export function assertRedirect(
  currentUrl: string,
  expectedUrl: string
): AssertionResult {
  const passed = currentUrl.includes(expectedUrl);
  return {
    passed,
    message: passed
      ? `✓ Redirected to ${expectedUrl}`
      : `✗ Expected redirect to ${expectedUrl}, got ${currentUrl}`,
    expected: expectedUrl,
    actual: currentUrl,
    timestamp: new Date(),
  };
}

/**
 * Assert CRUD operation permission
 */
export function assertCRUDPermission(
  operation: 'CREATE' | 'READ' | 'UPDATE' | 'DELETE',
  statusCode: number,
  hasPermission: boolean
): AssertionResult {
  const success = statusCode >= 200 && statusCode < 300;
  const passed = success === hasPermission;

  return {
    passed,
    message: passed
      ? `✓ ${operation} permission as expected (${statusCode})`
      : `✗ ${operation} permission denied (${statusCode}) but expected ${hasPermission ? 'allowed' : 'denied'}`,
    expected: { operation, hasPermission },
    actual: { operation, statusCode, success },
    timestamp: new Date(),
  };
}

/**
 * Combine multiple assertions into a single result
 */
export function combineAssertions(
  assertions: AssertionResult[],
  label: string = 'combined'
): AssertionResult {
  const allPassed = assertions.every((a) => a.passed);
  const failedCount = assertions.filter((a) => !a.passed).length;

  return {
    passed: allPassed,
    message: allPassed
      ? `✓ All ${assertions.length} assertions passed`
      : `✗ ${failedCount} of ${assertions.length} assertions failed`,
    expected: assertions.length,
    actual: assertions.filter((a) => a.passed).length,
    timestamp: new Date(),
  };
}

/**
 * Generate a summary of assertion results
 */
export function summarizeAssertions(assertions: AssertionResult[]): {
  total: number;
  passed: number;
  failed: number;
  percentage: number;
} {
  const total = assertions.length;
  const passed = assertions.filter((a) => a.passed).length;
  const failed = total - passed;

  return {
    total,
    passed,
    failed,
    percentage: total > 0 ? Math.round((passed / total) * 100) : 0,
  };
}
