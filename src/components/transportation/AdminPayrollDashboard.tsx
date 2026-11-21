interface PayrollDisplayRow { id: number; driver_name: string; base_pay: number; bonus: number; deductions: number; hours: number; total_amount: number; trips_count: number; status: string; }
import React, { useState, useEffect, useCallback } from 'react';
import { DollarSign, Download, Check } from 'lucide-react';

export default function AdminPayrollDashboard() {
  const [payrollData, setPayrollData] = useState<PayrollDisplayRow[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(false);

  const fetchPayrollData = useCallback(async () => {
    setLoading(true);
    try {
      const schoolId = localStorage.getItem('school_id') || 1;
      const response = await fetch(
        `/api/transportation/payroll?month=${selectedMonth}&school_id=${schoolId}`
      );

      if (response.ok) {
        const data = await response.json();
        setPayrollData(data.data || []);
      }
    } catch (err) {
      console.error('Error fetching payroll:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedMonth]);

  useEffect(() => {
    void fetchPayrollData();
  }, [fetchPayrollData]);

  const handleApprovePayroll = async (payrollId: number) => {
    try {
      const response = await fetch(`/api/transportation/payroll/${payrollId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      if (response.ok) {
        fetchPayrollData();
      }
    } catch (err) {
      console.error('Error approving payroll:', err);
    }
  };

  const handleExportCSV = async () => {
    try {
      const schoolId = localStorage.getItem('school_id') || 1;
      const response = await fetch(
        `/api/transportation/payroll/export?month=${selectedMonth}&school_id=${schoolId}`
      );

      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `payroll_${selectedMonth}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Error exporting CSV:', err);
    }
  };

  const totalAmount = payrollData.reduce((sum, item) => sum + (item.total_amount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <DollarSign size={24} className="text-indigo-600" />
          <h3 className="text-2xl font-bold text-gray-800">Payroll Management</h3>
        </div>
        <button
          onClick={handleExportCSV}
          className="flex items-center space-x-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg font-semibold transition"
        >
          <Download size={20} />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Month Selector */}
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <label className="block text-sm font-semibold text-gray-700 mb-2">
          Select Month
        </label>
        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="border border-gray-300 rounded px-4 py-2 text-gray-700"
        />
      </div>

      {/* Payroll Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <p className="text-gray-600 text-sm">Total Drivers</p>
          <p className="text-3xl font-bold text-gray-800">{payrollData.length}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <p className="text-gray-600 text-sm">Total Payroll</p>
          <p className="text-3xl font-bold text-green-600">${totalAmount.toFixed(2)}</p>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <p className="text-gray-600 text-sm">Pending Approvals</p>
          <p className="text-3xl font-bold text-yellow-600">
            {payrollData.filter(p => p.status !== 'approved').length}
          </p>
        </div>
      </div>

      {/* Payroll Table */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Driver Name</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Trips</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Hours</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Base Pay</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Bonus</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Deductions</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Total</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Status</th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="px-6 py-8 text-center text-gray-600">
                  Loading payroll data...
                </td>
              </tr>
            ) : payrollData.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-8 text-center text-gray-600">
                  No payroll data available for this month
                </td>
              </tr>
            ) : (
              payrollData.map((row, idx) => (
                <tr key={idx} className="border-b border-gray-200 hover:bg-gray-50 transition">
                  <td className="px-6 py-4 font-semibold text-gray-800">{row.driver_name}</td>
                  <td className="px-6 py-4 text-gray-600">{row.trips_count || 0}</td>
                  <td className="px-6 py-4 text-gray-600">{row.hours || 0}</td>
                  <td className="px-6 py-4 text-gray-600">${row.base_pay?.toFixed(2) || 0}</td>
                  <td className="px-6 py-4 text-green-600 font-semibold">${row.bonus?.toFixed(2) || 0}</td>
                  <td className="px-6 py-4 text-red-600">${row.deductions?.toFixed(2) || 0}</td>
                  <td className="px-6 py-4 font-bold text-gray-800">${row.total_amount?.toFixed(2) || 0}</td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        row.status === 'approved'
                          ? 'bg-green-100 text-green-800'
                          : 'bg-yellow-100 text-yellow-800'
                      }`}
                    >
                      {row.status || 'Pending'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    {row.status !== 'approved' && (
                      <button
                        onClick={() => handleApprovePayroll(row.id)}
                        className="flex items-center space-x-1 text-green-600 hover:text-green-800 font-semibold"
                      >
                        <Check size={16} />
                        <span>Approve</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
