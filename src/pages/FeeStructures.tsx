import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Plus,
  Edit,
  Trash2,
  DollarSign,
  BookOpen,
  Bus,
  Home,
  Utensils,
  Briefcase,
  MoreVertical,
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

interface FeeStructure {
  id: string;
  entity_code?: string;
  name: string;
  category: "tuition" | "transport" | "boarding" | "meals" | "books" | "activities" | "other";
  amount: number;
  frequency: "once" | "monthly" | "quarterly" | "annually";
  grades: string[];
  mandatory: boolean;
  vatIncluded: boolean;
  status: "active" | "inactive";
}

const initialFees: FeeStructure[] = [
  { id: "1", name: "Annual Tuition Fee", category: "tuition", amount: 45000, frequency: "annually", grades: ["Grade 8", "Grade 9", "Grade 10"], mandatory: true, vatIncluded: true, status: "active" },
  { id: "2", name: "Senior Tuition Fee", category: "tuition", amount: 52000, frequency: "annually", grades: ["Grade 11", "Grade 12"], mandatory: true, vatIncluded: true, status: "active" },
  { id: "3", name: "Transport - Zone A", category: "transport", amount: 1500, frequency: "monthly", grades: [], mandatory: false, vatIncluded: true, status: "active" },
  { id: "4", name: "Transport - Zone B", category: "transport", amount: 2000, frequency: "monthly", grades: [], mandatory: false, vatIncluded: true, status: "active" },
  { id: "5", name: "Boarding - Full", category: "boarding", amount: 8500, frequency: "monthly", grades: [], mandatory: false, vatIncluded: true, status: "active" },
  { id: "6", name: "Meals - Day Scholar", category: "meals", amount: 1200, frequency: "monthly", grades: [], mandatory: false, vatIncluded: true, status: "active" },
  { id: "7", name: "Textbooks", category: "books", amount: 3500, frequency: "annually", grades: [], mandatory: true, vatIncluded: true, status: "active" },
  { id: "8", name: "Sports & Activities", category: "activities", amount: 2500, frequency: "annually", grades: [], mandatory: false, vatIncluded: true, status: "active" },
];

const categoryIcons: Record<string, import('lucide-react').LucideIcon> = {
  tuition: BookOpen,
  transport: Bus,
  boarding: Home,
  meals: Utensils,
  books: BookOpen,
  activities: Briefcase,
  other: DollarSign,
};

const FeeStructures = () => {
  const [fees, setFees] = useState<FeeStructure[]>(() => {
    const stored = localStorage.getItem("feeStructures");
    return stored ? JSON.parse(stored) : initialFees;
  });
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingFee, setEditingFee] = useState<FeeStructure | null>(null);
  const [newFee, setNewFee] = useState<Partial<FeeStructure>>({
    name: "",
    category: "tuition",
    amount: 0,
    frequency: "annually",
    grades: [],
    mandatory: false,
    vatIncluded: true,
    status: "active",
  });
  const { toast } = useToast();

  // Save fees to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem("feeStructures", JSON.stringify(fees));
  }, [fees]);

  const totalAnnualRevenue = fees
    .filter(f => f.status === "active" && f.mandatory)
    .reduce((sum, f) => {
      const multiplier = f.frequency === "monthly" ? 12 : f.frequency === "quarterly" ? 4 : 1;
      return sum + (f.amount * multiplier);
    }, 0);

  const handleAddFee = () => {
    const fee: FeeStructure = {
      id: String(fees.length + 1),
      name: newFee.name || "",
      category: newFee.category as FeeStructure["category"],
      amount: newFee.amount || 0,
      frequency: newFee.frequency as FeeStructure["frequency"],
      grades: newFee.grades || [],
      mandatory: newFee.mandatory || false,
      vatIncluded: newFee.vatIncluded ?? true,
      status: "active",
    };
    setFees([...fees, fee]);
    setNewFee({ name: "", category: "tuition", amount: 0, frequency: "annually", grades: [], mandatory: false, vatIncluded: true, status: "active" });
    setIsAddOpen(false);
    toast({ title: "Fee Structure Added", description: `${fee.name} has been created.` });
  };

  const handleUpdateFee = () => {
    if (!editingFee) return;
    setFees(fees.map(f => f.id === editingFee.entity_code ? editingFee : f));
    setEditingFee(null);
    toast({ title: "Fee Updated", description: "Fee structure has been updated." });
  };

  const handleDeleteFee = (id: string) => {
    setFees(fees.filter(f => f.id !== id));
    toast({ title: "Fee Deleted", variant: "destructive" });
  };

  const formatCurrency = (amount: number) => `R ${amount.toLocaleString()}`;

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Fee Structures</h1>
            <p className="text-muted-foreground font-body mt-1">Define and manage school fee categories</p>
          </div>
          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button variant="gold"><Plus className="w-4 h-4 mr-2" />Add Fee Structure</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add Fee Structure</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div>
                  <Label>Fee Name</Label>
                  <Input value={newFee.name} onChange={e => setNewFee({ ...newFee, name: e.target.value })} placeholder="e.g., Annual Tuition" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Category</Label>
                    <Select value={newFee.category} onValueChange={v => setNewFee({ ...newFee, category: v as FeeStructure['category'] })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="tuition">Tuition</SelectItem>
                        <SelectItem value="transport">Transport</SelectItem>
                        <SelectItem value="boarding">Boarding</SelectItem>
                        <SelectItem value="meals">Meals</SelectItem>
                        <SelectItem value="books">Books</SelectItem>
                        <SelectItem value="activities">Activities</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Frequency</Label>
                    <Select value={newFee.frequency} onValueChange={v => setNewFee({ ...newFee, frequency: v as FeeStructure['frequency'] })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="once">Once-off</SelectItem>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                        <SelectItem value="annually">Annually</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Amount (R)</Label>
                  <Input type="number" value={newFee.amount} onChange={e => setNewFee({ ...newFee, amount: parseFloat(e.target.value) || 0 })} />
                </div>
                <div className="flex items-center justify-between">
                  <Label>Mandatory for all students</Label>
                  <Switch checked={newFee.mandatory} onCheckedChange={v => setNewFee({ ...newFee, mandatory: v })} />
                </div>
                <div className="flex items-center justify-between">
                  <Label>VAT Included (15%)</Label>
                  <Switch checked={newFee.vatIncluded} onCheckedChange={v => setNewFee({ ...newFee, vatIncluded: v })} />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => setIsAddOpen(false)}>Cancel</Button>
                <Button variant="gold" onClick={handleAddFee}>Add Fee</Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{fees.length}</p>
                <p className="text-sm text-muted-foreground">Fee Types</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{fees.filter(f => f.mandatory).length}</p>
                <p className="text-sm text-muted-foreground">Mandatory</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold">{formatCurrency(totalAnnualRevenue)}</p>
                <p className="text-sm text-muted-foreground">Est. Annual/Student</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border">
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fee Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Frequency</TableHead>
                  <TableHead className="hidden md:table-cell">Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fees.map((fee, index) => {
                  const Icon = categoryIcons[fee.category] || DollarSign;
                  return (
                    <motion.tr key={fee.entity_code} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: index * 0.03 }} className="group">
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Icon className="w-4 h-4 text-primary" />
                          </div>
                          <span className="font-medium">{fee.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="capitalize">{fee.category}</TableCell>
                      <TableCell className="font-mono">{formatCurrency(fee.amount)}</TableCell>
                      <TableCell className="capitalize">{fee.frequency}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant={fee.mandatory ? "default" : "outline"}>{fee.mandatory ? "Mandatory" : "Optional"}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge className={fee.status === "active" ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"}>{fee.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="opacity-0 group-hover:opacity-100"><MoreVertical className="w-4 h-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setEditingFee(fee)}><Edit className="w-4 h-4 mr-2" />Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteFee(fee.id)}><Trash2 className="w-4 h-4 mr-2" />Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </motion.tr>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={!!editingFee} onOpenChange={() => setEditingFee(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Edit Fee Structure</DialogTitle></DialogHeader>
            {editingFee && (
              <div className="grid gap-4 py-4">
                <div><Label>Fee Name</Label><Input value={editingFee.name} onChange={e => setEditingFee({ ...editingFee, name: e.target.value })} /></div>
                <div><Label>Amount (R)</Label><Input type="number" value={editingFee.amount} onChange={e => setEditingFee({ ...editingFee, amount: parseFloat(e.target.value) || 0 })} /></div>
                <div className="flex items-center justify-between"><Label>Status</Label>
                  <Select value={editingFee.status} onValueChange={v => setEditingFee({ ...editingFee, status: v as FeeStructure['status'] })}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="active">Active</SelectItem><SelectItem value="inactive">Inactive</SelectItem></SelectContent>
                  </Select>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-3"><Button variant="outline" onClick={() => setEditingFee(null)}>Cancel</Button><Button variant="gold" onClick={handleUpdateFee}>Save</Button></div>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
};

export default FeeStructures;
