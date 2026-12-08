import { toast } from "sonner";
import React, { useState, useEffect } from 'react';
import { CreditCard, TrendingUp, History, Zap, Mail, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { api } from '@/lib/api';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { PageErrorBoundary } from '@/components/errors/PageErrorBoundary';
import { PageLoadingFallback } from '@/components/errors/PageLoadingFallback';

interface CreditBalance {
  last_purchase_date?: string;
  last_usage_date?: string;
  school_id: number;
  sms_balance: number;
  email_balance: number;
  sms_used: number;
  email_used: number;
  total_spent: number;
  sms_value: number;
  email_value: number;
  total_balance_value: number;
}

interface Transaction {
  id: number;
  transaction_type: 'purchase' | 'usage' | 'refund';
  credits_type: 'sms' | 'email';
  credits_amount: number;
  cost: number;
  description: string;
  created_at: string;
}

export default function CreditsPage() {
  const [balance, setBalance] = useState<CreditBalance | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({
    sms_credits: 0,
    email_credits: 0,
    payment_method: 'paystack' as 'paystack' | 'payfast',
  });

  const SMS_RATE = 0.25;
  const EMAIL_RATE = 0.10;

  useEffect(() => {
    fetchBalance();
    fetchTransactions();
  }, []);

  const fetchBalance = async () => {
    try {
      const response = await api.get<{balance: CreditBalance}>('/credits/balance');
      setBalance(response.data?.balance);
    } catch (error) {
      console.error('Error fetching balance:', error);
    }
  };

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const response = await api.get<{transactions: Transaction[]}>('/credits/transactions?limit=10');
      setTransactions(response.data?.transactions || []);
    } catch (error) {
      console.error('Error fetching transactions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (purchaseForm.sms_credits === 0 && purchaseForm.email_credits === 0) {
      toast('Please select at least one credit type');
      return;
    }

    try {
      const totalCost = (purchaseForm.sms_credits * SMS_RATE) + (purchaseForm.email_credits * EMAIL_RATE);
      
      // In production, this would integrate with payment gateway
      const response = await api.post('/credits/purchase', {
        sms_credits: purchaseForm.sms_credits,
        email_credits: purchaseForm.email_credits,
        payment_method: purchaseForm.payment_method,
        payment_reference: `MANUAL_${Date.now()}`,
      });

      toast(`Purchase successful! Cost: R${totalCost.toFixed(2)}`);
      setPurchaseForm({ sms_credits: 0, email_credits: 0, payment_method: 'paystack' });
      setShowPurchaseModal(false);
      fetchBalance();
      fetchTransactions();
    } catch (error) {
      console.error('Error purchasing credits:', error);
      toast('Purchase failed. Please try again.');
    }
  };

  const calculateCost = () => {
    return (purchaseForm.sms_credits * SMS_RATE) + (purchaseForm.email_credits * EMAIL_RATE);
  };

  if (loading && !balance) {
    return <PageLoadingFallback title="Credits & Wallet" />;
  }

  return (
    <PageErrorBoundary pageName="Credits & Wallet">
      <DashboardLayout>
        <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Credits & Wallet</h1>
            <p className="text-muted-foreground mt-1">Manage your SMS and email credits</p>
          </div>
          <Button
            variant="gold"
            onClick={() => setShowPurchaseModal(true)}
          >
            <CreditCard className="w-4 h-4 mr-2" /> Buy Credits
          </Button>
        </div>

        {/* Balance Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Total Balance */}
          <Card className="bg-gradient-to-br from-primary to-primary/80 border-0 text-primary-foreground">
            <CardContent className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <p className="text-primary-foreground/80 text-sm mb-1">Total Balance Value</p>
                  <p className="text-4xl font-bold">R{Number(balance?.total_balance_value ?? 0).toFixed(2)}</p>
                </div>
                <CreditCard className="w-8 h-8 text-primary-foreground/80" />
              </div>
              <p className="text-primary-foreground/80 text-sm">Combined SMS & Email credits</p>
            </CardContent>
          </Card>

          {/* SMS Credits */}
          <Card className="border-border">
            <CardContent className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <p className="text-muted-foreground text-sm mb-1">SMS Credits</p>
                  <p className="text-3xl font-bold text-foreground">{balance?.sms_balance || 0}</p>
                </div>
                <div className="bg-primary/10 p-3 rounded-lg">
                  <Zap className="w-6 h-6 text-primary" />
                </div>
              </div>
              <div className="text-sm text-muted-foreground mb-2">
                <div className="flex justify-between mb-1">
                  <span>Rate:</span>
                <span className="font-medium">R{SMS_RATE} per SMS</span>
              </div>
              <div className="flex justify-between">
                <span>Value:</span>
                <span className="font-medium">R{Number(balance?.sms_value ?? 0).toFixed(2)}</span>
              </div>
            </div>
            <div className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">
              Used: {balance?.sms_used || 0}
            </div>
            </CardContent>
          </Card>

          {/* Email Credits */}
          <Card className="border-border">
            <CardContent className="p-6">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <p className="text-muted-foreground text-sm mb-1">Email Credits</p>
                  <p className="text-3xl font-bold text-foreground">{balance?.email_balance || 0}</p>
                </div>
                <div className="bg-success/10 p-3 rounded-lg">
                  <Mail className="w-6 h-6 text-success" />
                </div>
              </div>
              <div className="text-sm text-muted-foreground mb-2">
                <div className="flex justify-between mb-1">
                  <span>Rate:</span>
                  <span className="font-medium">R{EMAIL_RATE} per email</span>
                </div>
                <div className="flex justify-between">
                  <span>Value:</span>
                  <span className="font-medium">R{Number(balance?.email_value ?? 0).toFixed(2)}</span>
                </div>
              </div>
              <div className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">
                Used: {balance?.email_used || 0}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Spending Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp className="w-4 h-4 text-warning" />
                <p className="text-muted-foreground text-sm">Total Spent</p>
              </div>
              <p className="text-2xl font-bold text-foreground">R{Number(balance?.total_spent ?? 0).toFixed(2)}</p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <History className="w-4 h-4 text-primary" />
                <p className="text-muted-foreground text-sm">Last Purchase</p>
              </div>
              <p className="text-2xl font-bold text-foreground">
                {balance?.last_purchase_date
                  ? new Date(balance.last_purchase_date).toLocaleDateString()
                  : 'Never'}
              </p>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-2">
                <ArrowDownLeft className="w-4 h-4 text-destructive" />
                <p className="text-muted-foreground text-sm">Last Usage</p>
              </div>
              <p className="text-2xl font-bold text-foreground">
                {balance?.last_usage_date
                  ? new Date(balance.last_usage_date).toLocaleDateString()
                  : 'Never'}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Transaction History */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-6 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">Transaction History</h2>
          </div>
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Type</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Description</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Credits</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Cost</th>
                <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Date</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    Loading transactions...
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    No transactions yet
                  </td>
                </tr>
              ) : (
                transactions.map(txn => (
                  <tr key={txn.id} className="border-t border-slate-200 hover:bg-slate-50 transition">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {txn.transaction_type === 'purchase' ? (
                          <>
                            <div className="bg-green-100 p-2 rounded-lg">
                              <ArrowUpRight size={16} className="text-green-600" />
                            </div>
                            <span className="font-medium text-green-700">Purchase</span>
                          </>
                        ) : txn.transaction_type === 'usage' ? (
                          <>
                            <div className="bg-red-100 p-2 rounded-lg">
                              <ArrowDownLeft size={16} className="text-red-600" />
                            </div>
                            <span className="font-medium text-red-700">Used</span>
                          </>
                        ) : (
                          <>
                            <div className="bg-orange-100 p-2 rounded-lg">
                              <CreditCard size={16} className="text-orange-600" />
                            </div>
                            <span className="font-medium text-orange-700">Refund</span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-slate-700">{txn.description}</p>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {txn.credits_type === 'sms' ? (
                          <Zap size={16} className="text-blue-600" />
                        ) : (
                          <Mail size={16} className="text-green-600" />
                        )}
                        <span className="font-medium">{txn.credits_amount}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-medium text-slate-900">
                      {txn.transaction_type === 'purchase' ? '+' : '-'}R{Number(txn.cost).toFixed(2)}
                    </td>
                    <td className="px-6 py-4 text-slate-600">
                      {new Date(txn.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Purchase Modal */}
        {showPurchaseModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-6">Buy Credits</h2>

              <form onSubmit={handlePurchase} className="space-y-6">
              {/* SMS Credits */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  SMS Credits (R{SMS_RATE} per SMS)
                </label>
                <div className="flex gap-3">
                  <input
                    type="number"
                    min="0"
                    value={purchaseForm.sms_credits}
                    onChange={(e) => setPurchaseForm({...purchaseForm, sms_credits: parseInt(e.target.value) || 0})}
                    placeholder="0"
                    className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                  <div className="bg-slate-100 px-4 py-2 rounded-lg">
                    <p className="text-sm text-slate-600">R{(purchaseForm.sms_credits * SMS_RATE).toFixed(2)}</p>
                  </div>
                </div>
              </div>

              {/* Email Credits */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Email Credits (R{EMAIL_RATE} per email)
                </label>
                <div className="flex gap-3">
                  <input
                    type="number"
                    min="0"
                    value={purchaseForm.email_credits}
                    onChange={(e) => setPurchaseForm({...purchaseForm, email_credits: parseInt(e.target.value) || 0})}
                    placeholder="0"
                    className="flex-1 px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                  />
                  <div className="bg-slate-100 px-4 py-2 rounded-lg">
                    <p className="text-sm text-slate-600">R{(purchaseForm.email_credits * EMAIL_RATE).toFixed(2)}</p>
                  </div>
                </div>
              </div>

              {/* Payment Method */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Payment Method</label>
                <select
                  value={purchaseForm.payment_method}
                  onChange={(e) => setPurchaseForm({...purchaseForm, payment_method: e.target.value as typeof purchaseForm.payment_method})}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
                >
                  <option value="paystack">Paystack</option>
                  <option value="payfast">PayFast</option>
                </select>
              </div>

              {/* Total Cost */}
              <div className="bg-primary/5 p-4 rounded-lg border border-primary">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-foreground">Subtotal:</span>
                  <span className="font-medium text-foreground">R{calculateCost().toFixed(2)}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-primary">
                  <span className="font-medium text-foreground">Total:</span>
                  <span className="text-xl font-bold text-primary">R{calculateCost().toFixed(2)}</span>
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 pt-4">
                <Button
                  type="submit"
                  variant="gold"
                  className="flex-1"
                >
                  Proceed to Payment
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPurchaseModal(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
              </div>
            </form>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
    </PageErrorBoundary>
  );
}
