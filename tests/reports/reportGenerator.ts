/**
 * Test report generator
 * Generates comprehensive HTML and JSON reports from test results
 */

import { TestExecutionSummary, PageTestResult } from '../matrix/runMatrix';

/**
 * Generate HTML report
 */
export function generateReportHTML(results: TestExecutionSummary): string {
  const timestamp = new Date().toISOString();
  const successRate = ((results.passed / results.totalTests) * 100).toFixed(1);
  const duration = (results.duration / 1000).toFixed(2);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Academixy - System Verification Report</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      padding: 20px;
      min-height: 100vh;
    }
    
    .container {
      max-width: 1400px;
      margin: 0 auto;
      background: white;
      border-radius: 12px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      overflow: hidden;
    }
    
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 40px;
      text-align: center;
    }
    
    .header h1 {
      font-size: 2.5em;
      margin-bottom: 10px;
      font-weight: 700;
    }
    
    .header p {
      font-size: 1.1em;
      opacity: 0.95;
      margin-bottom: 20px;
    }
    
    .header-meta {
      display: flex;
      justify-content: center;
      gap: 40px;
      flex-wrap: wrap;
      margin-top: 20px;
      opacity: 0.9;
    }
    
    .meta-item {
      text-align: center;
    }
    
    .meta-value {
      font-size: 1.8em;
      font-weight: 700;
      display: block;
      margin-bottom: 5px;
    }
    
    .meta-label {
      font-size: 0.9em;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    
    .content {
      padding: 40px;
    }
    
    .summary-cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 20px;
      margin-bottom: 40px;
    }
    
    .card {
      background: #f8f9fa;
      border-left: 4px solid #667eea;
      padding: 20px;
      border-radius: 8px;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    
    .card:hover {
      transform: translateY(-2px);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    }
    
    .card.success {
      border-left-color: #10b981;
    }
    
    .card.warning {
      border-left-color: #f59e0b;
    }
    
    .card.error {
      border-left-color: #ef4444;
    }
    
    .card-value {
      font-size: 2em;
      font-weight: 700;
      color: #1f2937;
      margin-bottom: 5px;
    }
    
    .card-label {
      color: #6b7280;
      font-size: 0.9em;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    
    .chart-section {
      margin-bottom: 40px;
    }
    
    .section-title {
      font-size: 1.5em;
      font-weight: 700;
      color: #1f2937;
      margin-bottom: 20px;
      padding-bottom: 10px;
      border-bottom: 2px solid #e5e7eb;
    }
    
    .progress-item {
      margin-bottom: 20px;
    }
    
    .progress-label {
      display: flex;
      justify-content: space-between;
      margin-bottom: 8px;
      font-size: 0.95em;
    }
    
    .progress-bar {
      width: 100%;
      height: 8px;
      background: #e5e7eb;
      border-radius: 4px;
      overflow: hidden;
    }
    
    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #667eea, #764ba2);
      transition: width 0.3s ease;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      padding-right: 5px;
      font-size: 0.7em;
      color: white;
      font-weight: 700;
    }
    
    .footer {
      background: #f8f9fa;
      padding: 20px 40px;
      text-align: center;
      color: #6b7280;
      font-size: 0.9em;
      border-top: 1px solid #e5e7eb;
    }
    
    .status-badge {
      display: inline-block;
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 0.8em;
      font-weight: 600;
      margin-right: 5px;
    }
    
    .status-pass {
      background: #d1fae5;
      color: #065f46;
    }
    
    .status-fail {
      background: #fee2e2;
      color: #991b1b;
    }
    
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-bottom: 40px;
    }
    
    @media (max-width: 768px) {
      .grid-2 {
        grid-template-columns: 1fr;
      }
      
      .header-meta {
        flex-direction: column;
        gap: 20px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎯 System Verification Report</h1>
      <p>Comprehensive End-to-End Testing Results</p>
      <div class="header-meta">
        <div class="meta-item">
          <span class="meta-value">${results.totalTests}</span>
          <span class="meta-label">Total Tests</span>
        </div>
        <div class="meta-item">
          <span class="meta-value" style="color: #10b981;">${results.passed}</span>
          <span class="meta-label">Passed</span>
        </div>
        <div class="meta-item">
          <span class="meta-value" style="color: #f59e0b;">${results.failed}</span>
          <span class="meta-label">Failed</span>
        </div>
        <div class="meta-item">
          <span class="meta-value">${successRate}%</span>
          <span class="meta-label">Success Rate</span>
        </div>
      </div>
    </div>
    
    <div class="content">
      <div class="summary-cards">
        <div class="card success">
          <div class="card-value">${results.passed}</div>
          <div class="card-label">Passed Tests</div>
        </div>
        <div class="card error">
          <div class="card-value">${results.failed}</div>
          <div class="card-label">Failed Tests</div>
        </div>
        <div class="card warning">
          <div class="card-value">${results.skipped}</div>
          <div class="card-label">Skipped Tests</div>
        </div>
        <div class="card">
          <div class="card-value">${duration}s</div>
          <div class="card-label">Total Duration</div>
        </div>
      </div>
      
      <div class="grid-2">
        <div class="chart-section">
          <h2 class="section-title">📊 Results by Role</h2>
          ${Object.entries(results.byRole)
            .map(
              ([role, data]: any) => `
            <div class="progress-item">
              <div class="progress-label">
                <span><strong>${role}</strong></span>
                <span>${data.passed}/${data.total} (${data.percentage}%)</span>
              </div>
              <div class="progress-bar">
                <div class="progress-fill" style="width: ${data.percentage}%;"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
        
        <div class="chart-section">
          <h2 class="section-title">🔄 Results by Operation</h2>
          ${Object.entries(results.byOperation)
            .map(
              ([op, data]: any) => `
            <div class="progress-item">
              <div class="progress-label">
                <span><strong>${op}</strong></span>
                <span>${data.passed}/${data.total} (${data.percentage}%)</span>
              </div>
              <div class="progress-bar">
                <div class="progress-fill" style="width: ${data.percentage}%;"></div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
      
      <div class="chart-section">
        <h2 class="section-title">✅ Test Status Breakdown</h2>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 15px;">
          <div class="card success">
            <div class="card-value">${results.passed}</div>
            <div class="card-label">Passed</div>
            <span class="status-badge status-pass">Success</span>
          </div>
          <div class="card error">
            <div class="card-value">${results.failed}</div>
            <div class="card-label">Failed</div>
            <span class="status-badge status-fail">Issues</span>
          </div>
          <div class="card warning">
            <div class="card-value">${results.skipped}</div>
            <div class="card-label">Skipped</div>
          </div>
          <div class="card">
            <div class="card-value">${results.blocked}</div>
            <div class="card-label">Blocked</div>
          </div>
        </div>
      </div>
    </div>
    
    <div class="footer">
      <p>Generated on ${timestamp}</p>
      <p>Academixy Ultimate System Verification Framework</p>
    </div>
  </div>
</body>
</html>
  `;
}

/**
 * Generate JSON report
 */
export function generateReportJSON(results: TestExecutionSummary): string {
  return JSON.stringify(
    {
      metadata: {
        title: 'Academixy System Verification Report',
        timestamp: new Date().toISOString(),
        framework: 'Playwright + Ultimate Test Dashboard',
      },
      summary: {
        totalTests: results.totalTests,
        passed: results.passed,
        failed: results.failed,
        skipped: results.skipped,
        blocked: results.blocked,
        duration: results.duration,
        successRate: ((results.passed / results.totalTests) * 100).toFixed(1),
      },
      byRole: results.byRole,
      byOperation: results.byOperation,
    },
    null,
    2
  );
}

/**
 * Generate detailed CSV report
 */
export function generateReportCSV(testResults: PageTestResult[]): string {
  const headers = ['Page', 'Path', 'Role', 'Operation', 'Status', 'StatusCode', 'Duration (ms)', 'Timestamp'];

  const rows = testResults.map((result) => [
    result.page,
    result.path,
    result.role,
    result.operation,
    result.status,
    result.statusCode || 'N/A',
    result.duration,
    result.timestamp.toISOString(),
  ]);

  const csv = [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');

  return csv;
}
