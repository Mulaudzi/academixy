import { useConfirmAction } from "@/components/ui/confirm-action";
import { useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Database, Play, Trash2, RefreshCw, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

const SeedDatabase = () => {
  const confirmAction = useConfirmAction();
  const [loading, setLoading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [result, setResult] = useState<{success: boolean; message?: string; data?: Record<string, unknown>}>(null);
  const [config, setConfig] = useState({
    schools: 3,
    students: 100,
    teachers: 20,
    parents: 80,
    staff: 15,
  });

  const handleSeed = async () => {
    setLoading(true);
    setResult(null);
    
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || '/api'}/setup/seed.php?` + 
        new URLSearchParams({
          schools: config.schools.toString(),
          students: config.students.toString(),
          teachers: config.teachers.toString(),
          parents: config.parents.toString(),
          staff: config.staff.toString(),
        })
      );
      const data = await response.json();
      setResult(data);
      
      if (data.success) {
        toast({
          title: "Database Seeded",
          description: `Successfully created ${data.data?.students || 0} students, ${data.data?.teachers || 0} teachers, and more.`,
        });
      } else {
        toast({
          title: "Seeding Failed",
          description: data.message,
          variant: "destructive",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to seed database. Check console for details.",
        variant: "destructive",
      });
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = async () => {
    if (!await confirmAction({ title: 'Clear all data?', description: 'This cannot be undone.', action: 'Clear data', destructive: true })) return;
    
    setClearing(true);
    
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || '/api'}/setup/seed.php?action=clear`
      );
      const data = await response.json();
      setResult(data);
      
      if (data.success) {
        toast({
          title: "Database Cleared",
          description: "All data has been removed.",
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to clear database.",
        variant: "destructive",
      });
    } finally {
      setClearing(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold font-display">Database Seeder</h1>
          <p className="text-muted-foreground">
            Populate the database with realistic test data for development and testing.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="w-5 h-5" />
                Seed Configuration
              </CardTitle>
              <CardDescription>
                Configure how much data to generate
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="schools">Schools</Label>
                  <Input
                    id="schools"
                    type="number"
                    min="1"
                    max="10"
                    value={config.schools}
                    onChange={(e) => setConfig({ ...config, schools: parseInt(e.target.value) || 1 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="students">Students</Label>
                  <Input
                    id="students"
                    type="number"
                    min="10"
                    max="500"
                    value={config.students}
                    onChange={(e) => setConfig({ ...config, students: parseInt(e.target.value) || 10 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="teachers">Teachers</Label>
                  <Input
                    id="teachers"
                    type="number"
                    min="5"
                    max="100"
                    value={config.teachers}
                    onChange={(e) => setConfig({ ...config, teachers: parseInt(e.target.value) || 5 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="parents">Parents</Label>
                  <Input
                    id="parents"
                    type="number"
                    min="10"
                    max="300"
                    value={config.parents}
                    onChange={(e) => setConfig({ ...config, parents: parseInt(e.target.value) || 10 })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="staff">Staff</Label>
                  <Input
                    id="staff"
                    type="number"
                    min="5"
                    max="50"
                    value={config.staff}
                    onChange={(e) => setConfig({ ...config, staff: parseInt(e.target.value) || 5 })}
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <Button onClick={handleSeed} disabled={loading} className="flex-1">
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Seeding...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 mr-2" />
                      Seed Database
                    </>
                  )}
                </Button>
                <Button variant="destructive" onClick={handleClear} disabled={clearing}>
                  {clearing ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {result?.success ? (
                  <CheckCircle className="w-5 h-5 text-success" />
                ) : result ? (
                  <AlertCircle className="w-5 h-5 text-destructive" />
                ) : (
                  <RefreshCw className="w-5 h-5" />
                )}
                Results
              </CardTitle>
              <CardDescription>
                {result?.message || "Run the seeder to see results"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {result?.data ? (
                <div className="space-y-3">
                  {Object.entries(result.data).map(([key, value]) => (
                    <div key={key} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <span className="capitalize font-medium">{key}</span>
                      <Badge variant="outline" className="text-lg">
                        {String(value)}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Database className="w-12 h-12 mx-auto mb-3 opacity-50" />
                  <p>No results yet. Click "Seed Database" to generate test data.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>What Gets Created</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="p-4 rounded-lg border border-border">
                <h4 className="font-medium mb-2">Schools & Classes</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Multiple schools with details</li>
                  <li>• Classes per grade (8-12)</li>
                  <li>• Subjects with codes</li>
                </ul>
              </div>
              <div className="p-4 rounded-lg border border-border">
                <h4 className="font-medium mb-2">People</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Students with profiles</li>
                  <li>• Teachers with departments</li>
                  <li>• Parents linked to students</li>
                  <li>• Staff with positions</li>
                </ul>
              </div>
              <div className="p-4 rounded-lg border border-border">
                <h4 className="font-medium mb-2">Academic Data</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• 30 days of attendance</li>
                  <li>• Grades for subjects</li>
                  <li>• Term reports</li>
                </ul>
              </div>
              <div className="p-4 rounded-lg border border-border">
                <h4 className="font-medium mb-2">Finance & Events</h4>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Invoices with payments</li>
                  <li>• Upcoming events</li>
                  <li>• Notification messages</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default SeedDatabase;
