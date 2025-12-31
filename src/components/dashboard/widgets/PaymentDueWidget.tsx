import { CreditCard, AlertCircle, CheckCircle, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";

interface PaymentDue {
  id: number;
  description: string;
  amount: number;
  dueDate: string;
  status: "paid" | "pending" | "overdue";
}

interface PaymentDueWidgetProps {
  payments?: PaymentDue[];
  totalDue?: number;
  totalPaid?: number;
  onPayNow?: () => void;
  onViewAll?: () => void;
}

export const PaymentDueWidget = ({
  payments = [
    { id: 1, description: "Term 4 Fees", amount: 15000, dueDate: "Dec 15", status: "pending" },
    { id: 2, description: "Transport Fee", amount: 2500, dueDate: "Dec 1", status: "overdue" },
    { id: 3, description: "Library Fine", amount: 50, dueDate: "Nov 30", status: "paid" },
  ],
  totalDue = 17500,
  totalPaid = 45000,
  onPayNow,
  onViewAll,
}: PaymentDueWidgetProps) => {
  const paymentProgress = Math.round((totalPaid / (totalPaid + totalDue)) * 100);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "paid":
        return <Badge variant="outline" className="bg-success/10 text-success border-success/20">Paid</Badge>;
      case "overdue":
        return <Badge variant="destructive">Overdue</Badge>;
      default:
        return <Badge variant="secondary">Pending</Badge>;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "paid": return <CheckCircle className="w-4 h-4 text-success" />;
      case "overdue": return <AlertCircle className="w-4 h-4 text-destructive" />;
      default: return <Clock className="w-4 h-4 text-muted-foreground" />;
    }
  };

  return (
    <Card className="border-border h-full">
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="font-display text-lg flex items-center gap-2">
          <CreditCard className="w-5 h-5" />
          Payment Status
        </CardTitle>
        {onPayNow && (
          <Button size="sm" onClick={onPayNow}>
            Pay Now
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Payment Progress</span>
            <span className="font-medium">{paymentProgress}%</span>
          </div>
          <Progress value={paymentProgress} className="h-2" />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Paid: R{totalPaid.toLocaleString()}</span>
            <span>Due: R{totalDue.toLocaleString()}</span>
          </div>
        </div>

        <div className="space-y-2">
          {payments.slice(0, 3).map((payment) => (
            <div
              key={payment.id}
              className="flex items-center justify-between p-2 rounded-lg bg-muted/30"
            >
              <div className="flex items-center gap-2">
                {getStatusIcon(payment.status)}
                <div>
                  <p className="text-sm font-medium">{payment.description}</p>
                  <p className="text-xs text-muted-foreground">Due: {payment.dueDate}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-medium">R{payment.amount.toLocaleString()}</p>
                {getStatusBadge(payment.status)}
              </div>
            </div>
          ))}
        </div>

        {onViewAll && (
          <Button variant="outline" size="sm" className="w-full" onClick={onViewAll}>
            View All Payments
          </Button>
        )}
      </CardContent>
    </Card>
  );
};
