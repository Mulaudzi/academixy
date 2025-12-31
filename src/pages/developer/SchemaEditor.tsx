import { useState } from "react";
import { motion } from "framer-motion";
import {
  Database,
  Table,
  Key,
  RefreshCw,
  Download,
  Plus,
  Eye,
  Edit,
  Trash2,
  Search,
  ChevronRight,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table as DataTable,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

// Database schema definition
const databaseSchema = [
  {
    name: "users",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "email", type: "VARCHAR(255)", key: "", nullable: false },
      { name: "password_hash", type: "VARCHAR(255)", key: "", nullable: false },
      { name: "role", type: "ENUM", key: "", nullable: false },
      { name: "school_id", type: "INT", key: "FK", nullable: true },
      { name: "created_at", type: "TIMESTAMP", key: "", nullable: false },
    ],
    rows: 156,
  },
  {
    name: "students",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "user_id", type: "INT", key: "FK", nullable: false },
      { name: "admission_number", type: "VARCHAR(50)", key: "UQ", nullable: false },
      { name: "first_name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "last_name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "date_of_birth", type: "DATE", key: "", nullable: false },
      { name: "gender", type: "ENUM", key: "", nullable: false },
      { name: "class_id", type: "INT", key: "FK", nullable: true },
      { name: "school_id", type: "INT", key: "FK", nullable: false },
    ],
    rows: 1247,
  },
  {
    name: "teachers",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "user_id", type: "INT", key: "FK", nullable: false },
      { name: "employee_id", type: "VARCHAR(50)", key: "UQ", nullable: false },
      { name: "first_name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "last_name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "department", type: "VARCHAR(100)", key: "", nullable: true },
      { name: "school_id", type: "INT", key: "FK", nullable: false },
    ],
    rows: 89,
  },
  {
    name: "parents",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "user_id", type: "INT", key: "FK", nullable: false },
      { name: "first_name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "last_name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "phone", type: "VARCHAR(20)", key: "", nullable: false },
      { name: "email", type: "VARCHAR(255)", key: "", nullable: false },
    ],
    rows: 892,
  },
  {
    name: "classes",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "name", type: "VARCHAR(100)", key: "", nullable: false },
      { name: "grade", type: "VARCHAR(20)", key: "", nullable: false },
      { name: "section", type: "VARCHAR(10)", key: "", nullable: true },
      { name: "class_teacher_id", type: "INT", key: "FK", nullable: true },
      { name: "school_id", type: "INT", key: "FK", nullable: false },
    ],
    rows: 48,
  },
  {
    name: "invoices",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "invoice_number", type: "VARCHAR(50)", key: "UQ", nullable: false },
      { name: "student_id", type: "INT", key: "FK", nullable: false },
      { name: "amount", type: "DECIMAL(10,2)", key: "", nullable: false },
      { name: "status", type: "ENUM", key: "", nullable: false },
      { name: "due_date", type: "DATE", key: "", nullable: false },
      { name: "school_id", type: "INT", key: "FK", nullable: false },
    ],
    rows: 3420,
  },
  {
    name: "payments",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "invoice_id", type: "INT", key: "FK", nullable: false },
      { name: "amount", type: "DECIMAL(10,2)", key: "", nullable: false },
      { name: "payment_method", type: "ENUM", key: "", nullable: false },
      { name: "transaction_ref", type: "VARCHAR(100)", key: "", nullable: true },
      { name: "created_at", type: "TIMESTAMP", key: "", nullable: false },
    ],
    rows: 2856,
  },
  {
    name: "schools",
    columns: [
      { name: "id", type: "INT", key: "PK", nullable: false },
      { name: "name", type: "VARCHAR(255)", key: "", nullable: false },
      { name: "code", type: "VARCHAR(20)", key: "UQ", nullable: false },
      { name: "subscription_tier", type: "ENUM", key: "", nullable: false },
      { name: "is_active", type: "BOOLEAN", key: "", nullable: false },
    ],
    rows: 12,
  },
];

const SchemaEditor = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedTables, setExpandedTables] = useState<string[]>(["users", "students"]);

  const filteredTables = databaseSchema.filter((table) =>
    table.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const toggleTable = (tableName: string) => {
    setExpandedTables((prev) =>
      prev.includes(tableName)
        ? prev.filter((t) => t !== tableName)
        : [...prev, tableName]
    );
  };

  const getKeyBadge = (key: string) => {
    switch (key) {
      case "PK":
        return <Badge variant="default" className="text-xs">PK</Badge>;
      case "FK":
        return <Badge variant="outline" className="text-xs">FK</Badge>;
      case "UQ":
        return <Badge variant="gold" className="text-xs">UQ</Badge>;
      default:
        return null;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold text-foreground">Schema Editor</h1>
            <p className="text-muted-foreground font-body mt-1">
              View and manage database schema for Academixy
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline">
              <RefreshCw className="w-4 h-4 mr-2" />
              Sync Schema
            </Button>
            <Button variant="outline">
              <Download className="w-4 h-4 mr-2" />
              Export SQL
            </Button>
            <Button variant="gold">
              <Plus className="w-4 h-4 mr-2" />
              New Migration
            </Button>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-primary/10 flex items-center justify-center">
                <Database className="w-6 h-6 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">{databaseSchema.length}</p>
                <p className="text-sm text-muted-foreground font-body">Tables</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent/10 flex items-center justify-center">
                <Table className="w-6 h-6 text-accent" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {databaseSchema.reduce((sum, t) => sum + t.columns.length, 0)}
                </p>
                <p className="text-sm text-muted-foreground font-body">Columns</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-success/10 flex items-center justify-center">
                <Key className="w-6 h-6 text-success" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {databaseSchema.reduce((sum, t) => sum + t.columns.filter(c => c.key === 'FK').length, 0)}
                </p>
                <p className="text-sm text-muted-foreground font-body">Foreign Keys</p>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border">
            <CardContent className="p-4 flex items-center gap-4">
              <div className="w-12 h-12 rounded-lg bg-warning/10 flex items-center justify-center">
                <Database className="w-6 h-6 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-display font-bold text-foreground">
                  {databaseSchema.reduce((sum, t) => sum + t.rows, 0).toLocaleString()}
                </p>
                <p className="text-sm text-muted-foreground font-body">Total Rows</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search tables..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </CardContent>
        </Card>

        {/* Tables List */}
        <div className="space-y-4">
          {filteredTables.map((table, index) => (
            <motion.div
              key={table.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
            >
              <Card className="border-border">
                <Collapsible
                  open={expandedTables.includes(table.name)}
                  onOpenChange={() => toggleTable(table.name)}
                >
                  <CollapsibleTrigger className="w-full">
                    <CardHeader className="flex flex-row items-center justify-between py-4">
                      <div className="flex items-center gap-3">
                        <ChevronRight
                          className={cn(
                            "w-5 h-5 transition-transform",
                            expandedTables.includes(table.name) && "rotate-90"
                          )}
                        />
                        <Table className="w-5 h-5 text-primary" />
                        <CardTitle className="text-lg font-display">{table.name}</CardTitle>
                        <Badge variant="secondary">{table.columns.length} columns</Badge>
                        <Badge variant="outline">{table.rows.toLocaleString()} rows</Badge>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="ghost" size="iconSm">
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="iconSm">
                          <Edit className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="iconSm" className="text-destructive">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardHeader>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <CardContent className="pt-0">
                      <DataTable>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Column</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Key</TableHead>
                            <TableHead>Nullable</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {table.columns.map((column) => (
                            <TableRow key={column.name}>
                              <TableCell className="font-mono text-sm">{column.name}</TableCell>
                              <TableCell className="text-muted-foreground">{column.type}</TableCell>
                              <TableCell>{getKeyBadge(column.key)}</TableCell>
                              <TableCell>
                                {column.nullable ? (
                                  <span className="text-muted-foreground">NULL</span>
                                ) : (
                                  <span className="text-success">NOT NULL</span>
                                )}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </DataTable>
                    </CardContent>
                  </CollapsibleContent>
                </Collapsible>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default SchemaEditor;
