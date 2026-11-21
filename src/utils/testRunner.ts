import React from 'react';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
  duration: number;
}

interface TestSuite {
  name: string;
  tests: TestResult[];
  totalTests: number;
  passedTests: number;
  failedTests: number;
  totalDuration: number;
  passRate: number;
}

class TestRunner {
  private testSuites: TestSuite[] = [];

  async runTest(name: string, testFn: () => Promise<void> | void): Promise<TestResult> {
    const startTime = performance.now();
    let passed = true;
    let error: string | undefined;

    try {
      await Promise.resolve(testFn());
    } catch (e) {
      passed = false;
      error = e instanceof Error ? e.message : String(e);
    }

    const duration = performance.now() - startTime;
    return { name, passed, error, duration };
  }

  async runSuite(suiteName: string, tests: { name: string; fn: () => Promise<void> | void }[]): Promise<TestSuite> {
    const results: TestResult[] = [];
    const startTime = performance.now();

    for (const test of tests) {
      const result = await this.runTest(test.name, test.fn);
      results.push(result);
    }

    const totalDuration = performance.now() - startTime;
    const passedTests = results.filter(t => t.passed).length;
    const failedTests = results.length - passedTests;

    const suite: TestSuite = {
      name: suiteName,
      tests: results,
      totalTests: results.length,
      passedTests,
      failedTests,
      totalDuration,
      passRate: (passedTests / results.length) * 100
    };

    this.testSuites.push(suite);
    return suite;
  }

  getResults(): TestSuite[] {
    return this.testSuites;
  }

  getTotalStats() {
    const totalTests = this.testSuites.reduce((sum, s) => sum + s.totalTests, 0);
    const totalPassed = this.testSuites.reduce((sum, s) => sum + s.passedTests, 0);
    const totalFailed = this.testSuites.reduce((sum, s) => sum + s.failedTests, 0);

    return {
      totalTests,
      totalPassed,
      totalFailed,
      overallPassRate: totalTests > 0 ? (totalPassed / totalTests) * 100 : 0
    };
  }

  reset() {
    this.testSuites = [];
  }
}

// Assertion helpers
export const assert = {
  equal: (actual: unknown, expected: unknown, message?: string) => {
    if (actual !== expected) {
      throw new Error(message || `Expected ${expected}, but got ${actual}`);
    }
  },

  deepEqual: (actual: unknown, expected: unknown, message?: string) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(message || `Expected ${JSON.stringify(expected)}, but got ${JSON.stringify(actual)}`);
    }
  },

  isTrue: (value: boolean, message?: string) => {
    if (value !== true) {
      throw new Error(message || `Expected true, but got ${value}`);
    }
  },

  isFalse: (value: boolean, message?: string) => {
    if (value !== false) {
      throw new Error(message || `Expected false, but got ${value}`);
    }
  },

  throws: async (fn: () => Promise<void> | void, message?: string) => {
    let threw = false;
    try {
      await Promise.resolve(fn());
    } catch (e) {
      threw = true;
    }
    if (!threw) {
      throw new Error(message || 'Expected function to throw an error');
    }
  },

  doesNotThrow: async (fn: () => Promise<void> | void, message?: string) => {
    try {
      await Promise.resolve(fn());
    } catch (e) {
      throw new Error(message || `Expected no error, but got: ${e}`);
    }
  },

  ok: (value: unknown, message?: string) => {
    if (!value) {
      throw new Error(message || `Expected truthy value, but got ${value}`);
    }
  }
};

export const testRunner = new TestRunner();
export type { TestSuite, TestResult };
