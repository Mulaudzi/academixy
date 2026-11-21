import { useState } from "react";
import { motion } from "framer-motion";
import {
  Search,
  Download,
  Plus,
  FileText,
  TrendingUp,
  TrendingDown,
  DollarSign,
  BarChart3,
  PieChart,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Progress } from "@/components/ui/progress";

interface LedgerEntry {
  id: string;
  entity_code?: string;
  date: string;
  reference: string;
  description: string;
  account: string;
  accountCode: string;
  debit: number;
  credit: number;
  balance: number;
}

interface Account {
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "income" | "expense";
  balance: number;
}

const mockLedger: LedgerEntry[] = [
  { id: "1", date: "2024-01-20", reference: "INV-001", description: "Invoice - Sarah Johnson", account: "Accounts Receivable", accountCode: "1100", debit: 55775, credit: 0, balance: 55775 },
  { id: "2", date: "2024-01-20", reference: "INV-001", description: "Invoice - Sarah Johnson", account: "Fee Revenue", accountCode: "4100", debit: 0, credit: 48500, balance: 48500 },
  { id: "3", date: "2024-01-20", reference: "INV-001", description: "VAT Output", account: "VAT Payable", accountCode: "2200", debit: 0, credit: 7275, balance: 7275 },
  { id: "4", date: "2024-01-20", reference: "RCP-001", description: "Payment - Sarah Johnson", account: "Bank Account", accountCode: "1000", debit: 55775, credit: 0, balance: 155775 },
  { id: "5", date: "2024-01-20", reference: "RCP-001", description: "Payment - Sarah Johnson", account: "Accounts Receivable", accountCode: "1100", debit: 0, credit: 55775, balance: 0 },
  { id: "6", date: "2024-01-22", reference: "INV-002", description: "Invoice - Thabo Molefe", account: "Accounts Receivable", accountCode: "1100", debit: 61525, credit: 0, balance: 61525 },
  { id: "7", date: "2024-01-22", reference: "RCP-002", description: "Partial Payment - Thabo Molefe", account: "Bank Account", accountCode: "1000", debit: 30000, credit: 0, balance: 185775 },
];

const chartOfAccounts: Account[] = [
  { code: "1000", name: "Bank Account", type: "asset", balance: 185775 },
  { code: "1100", name: "Accounts Receivable", type: "asset", balance: 145375 },
  { code: "1200", name: "Prepaid Expenses", type: "asset", balance: 12000 },
  { code: "2100", name: "Accounts Payable", type: "liability", balance: 25000 },
  { code: "2200", name: "VAT Payable", type: "liability", balance: 21825 },
  { code: "3000", name: "Retained Earnings", type: "equity", balance: 150000 },
  { code: "4100", name: "Tuition Revenue", type: "income", balance: 245000 },
  { code: "4200", name: "Transport Revenue", type: "income", balance: 35000 },
  { code: "4300", name: "Boarding Revenue", type: "income", balance: 68000 },
  { code: "5100", name: "Salaries Expense", type: "expense", balance: 120000 },
  { code: "5200", name: "Utilities Expense", type: "expense", balance: 15000 },
  { code: "5300", name: "Supplies Expense", type: "expense", balance: 8500 },
];

const AccountingLedger = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState("2024-01");
  const [accountFilter, setAccountFilter] = useState("all");

  const filteredLedger = mockLedger.filter(entry => {
    const matchesSearch = entry.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.reference.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesAccount = accountFilter === "all" || entry.accountCode === accountFilter;
    return matchesSearch && matchesAccount;
  });

  const totalDebits = mockLedger.reduce((s, e) => s + e.debit, 0);
  const totalCredits = mockLedger.reduce((s, e) => s + e.credit, 0);
  const totalAssets = chartOfAccounts.filter(a => a.type === "asset").reduce((s, a) => s + a.balance, 0);
  const totalLiabilities = chartOfAccounts.filter(a => a.type === "liability").reduce((s, a) => s + a.balance, 0);
  const totalIncome = chartOfAccounts.filter(a => a.type === "income").reduce((s, a) => s + a.balance, 0);
  const totalExpenses = chartOfAccounts.filter(a => a.type === "expense").reduce((s, a) => s + a.balance, 0);

  const formatCurrency = (amount: number) => `R ${amount.toLocaleString()}`;

  const getAccountTypeBadge = (type: Account["type"]) => {
    const styles: Record<string, string> = {
      asset: "bg-primary/10 text-primary",
      liability: "bg-warning/10 text-warning",
      equity: "bg-accent/10 text-accent",
      income: "bg-success/10 text-success",
      expense: "bg-destructive/10 text-destructive",
    };
    return <Badge className={styles[type]}>{type}</Badge>;
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Accounting</h1>
            <p className="text-muted-foreground font-body mt-1">General ledger, chart of accounts, and financial reports</p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline"><Download className="w-4 h-4 mr-2" />Export</Button>
            <Button variant="gold"><Plus className="w-4 h-4 mr-2" />Journal Entry</Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <TrendingUp className="w-8 h-8 text-success" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(totalAssets)}</p>
                  <p className="text-xs text-muted-foreground">Total Assets</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <TrendingDown className="w-8 h-8 text-warning" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(totalLiabilities)}</p>
                  <p className="text-xs text-muted-foreground">Total Liabilities</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <DollarSign className="w-8 h-8 text-primary" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(totalIncome)}</p>
                  <p className="text-xs text-muted-foreground">Total Revenue</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <BarChart3 className="w-8 h-8 text-accent" />
                <div>
                  <p className="text-xl font-display font-bold">{formatCurrency(totalIncome - totalExpenses)}</p>
                  <p className="text-xs text-muted-foreground">Net Income</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="ledger" className="space-y-6">
          <TabsList>
            <TabsTrigger value="ledger">General Ledger</TabsTrigger>
            <TabsTrigger value="accounts">Chart of Accounts</TabsTrigger>
            <TabsTrigger value="trial">Trial Balance</TabsTrigger>
            <TabsTrigger value="summary">Financial Summary</TabsTrigger>
          </TabsList>

          <TabsContent value="ledger" className="space-y-6">
            <Card className="border-border">
              <CardContent className="p-4">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input placeholder="Search entries..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="pl-10" />
                  </div>
                  <Select value={periodFilter} onValueChange={setPeriodFilter}>
                    <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="2024-01">January 2024</SelectItem>
                      <SelectItem value="2024-02">February 2024</SelectItem>
                      <SelectItem value="2024-03">March 2024</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={accountFilter} onValueChange={setAccountFilter}>
                    <SelectTrigger className="w-48"><SelectValue placeholder="All Accounts" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Accounts</SelectItem>
                      {chartOfAccounts.map(a => (
                        <SelectItem key={a.code} value={a.code}>{a.code} - {a.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Reference</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLedger.map((entry, index) => (
                      <motion.tr key={entry.entity_code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }}>
                        <TableCell>{entry.date}</TableCell>
                        <TableCell className="font-mono text-sm">{entry.reference}</TableCell>
                        <TableCell>{entry.description}</TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium">{entry.account}</p>
                            <p className="text-xs text-muted-foreground">{entry.accountCode}</p>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono">{entry.debit > 0 ? formatCurrency(entry.debit) : "-"}</TableCell>
                        <TableCell className="text-right font-mono">{entry.credit > 0 ? formatCurrency(entry.credit) : "-"}</TableCell>
                      </motion.tr>
                    ))}
                    <TableRow className="bg-muted/50 font-bold">
                      <TableCell colSpan={4}>Totals</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(totalDebits)}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(totalCredits)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="accounts" className="space-y-6">
            <Card className="border-border">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Account Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {chartOfAccounts.map((account, index) => (
                      <motion.tr key={account.code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }}>
                        <TableCell className="font-mono">{account.code}</TableCell>
                        <TableCell className="font-medium">{account.name}</TableCell>
                        <TableCell>{getAccountTypeBadge(account.type)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(account.balance)}</TableCell>
                      </motion.tr>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="trial" className="space-y-6">
            <Card className="border-border">
              <CardHeader><CardTitle>Trial Balance - January 2024</CardTitle></CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead className="text-right">Debit</TableHead>
                      <TableHead className="text-right">Credit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {chartOfAccounts.map(account => (
                      <TableRow key={account.code}>
                        <TableCell>{account.code} - {account.name}</TableCell>
                        <TableCell className="text-right font-mono">
                          {["asset", "expense"].includes(account.type) ? formatCurrency(account.balance) : "-"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {["liability", "equity", "income"].includes(account.type) ? formatCurrency(account.balance) : "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/50 font-bold">
                      <TableCell>Totals</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(totalAssets + totalExpenses)}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(totalLiabilities + 150000 + totalIncome)}</TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="summary" className="space-y-6">
            <div className="grid md:grid-cols-2 gap-6">
              <Card className="border-border">
                <CardHeader><CardTitle className="flex items-center gap-2"><PieChart className="w-5 h-5" />Revenue Breakdown</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {[
                    { name: "Tuition Fees", amount: 245000, percent: 70 },
                    { name: "Boarding Fees", amount: 68000, percent: 19 },
                    { name: "Transport Fees", amount: 35000, percent: 10 },
                    { name: "Other", amount: 5000, percent: 1 },
                  ].map(item => (
                    <div key={item.name} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span>{item.name}</span>
                        <span className="font-mono">{formatCurrency(item.amount)}</span>
                      </div>
                      <Progress value={item.percent} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="border-border">
                <CardHeader><CardTitle className="flex items-center gap-2"><BarChart3 className="w-5 h-5" />Expense Breakdown</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  {[
                    { name: "Salaries", amount: 120000, percent: 84 },
                    { name: "Utilities", amount: 15000, percent: 10 },
                    { name: "Supplies", amount: 8500, percent: 6 },
                  ].map(item => (
                    <div key={item.name} className="space-y-1">
                      <div className="flex justify-between text-sm">
                        <span>{item.name}</span>
                        <span className="font-mono">{formatCurrency(item.amount)}</span>
                      </div>
                      <Progress value={item.percent} className="h-2" />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default AccountingLedger;
