import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { 
  Settings as SettingsIcon, 
  School, 
  Users, 
  Bell, 
  Shield, 
  Database,
  Mail,
  MessageSquare,
  CreditCard,
  Palette,
  Globe,
  Save,
  Plus,
  Trash2,
  Key,
  Lock
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useAuth, UserRole } from "@/contexts/AuthContext";

// Define which tabs each role can access
const roleTabAccess: Record<UserRole, string[]> = {
  developer: ["school", "users", "notifications", "security", "customfields", "integrations"],
  master: ["school", "users", "notifications", "security", "integrations"],
  admin: ["school", "users", "notifications", "customfields"],
  teacher: ["notifications", "customfields"],
  student: ["notifications"],
  parent: ["notifications"],
  staff: ["notifications", "customfields", "integrations"],
};

const Settings = () => {
  const { currentViewRole } = useAuth();
  
  // Get allowed tabs for current role
  const allowedTabs = roleTabAccess[currentViewRole] || ["notifications"];
  const defaultTab = allowedTabs[0] || "notifications";

  const [schoolSettings, setSchoolSettings] = useState({
    name: "Academixy Demo School",
    code: "DEMO001",
    email: "admin@academixy.com",
    phone: "+27 11 123 4567",
    address: "123 Education Street, Johannesburg",
    logo: "",
    timezone: "Africa/Johannesburg",
    language: "en",
    academicYearStart: "January",
    currency: "ZAR"
  });

  const [notificationSettings, setNotificationSettings] = useState({
    emailNotifications: true,
    smsNotifications: true,
    pushNotifications: false,
    attendanceAlerts: true,
    feeReminders: true,
    examNotifications: true,
    eventReminders: true
  });

  const [securitySettings, setSecuritySettings] = useState({
    twoFactorAuth: false,
    sessionTimeout: "30",
    passwordExpiry: "90",
    minPasswordLength: "8",
    requireSpecialChars: true,
    loginAttempts: "5"
  });

  const [customFields, setCustomFields] = useState([
    { id: 1, entity: "student", name: "blood_type", label: "Blood Type", type: "select", options: ["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"] },
    { id: 2, entity: "student", name: "uniform_size", label: "Uniform Size", type: "select", options: ["XS", "S", "M", "L", "XL"] },
    { id: 3, entity: "teacher", name: "sace_number", label: "SACE Number", type: "text", options: [] }
  ]);

  const [users, setUsers] = useState([
    { id: 1, name: "Admin User", email: "admin@academixy.com", role: "admin", status: "active", lastLogin: "2024-01-15 09:30" },
    { id: 2, name: "Teacher Demo", email: "teacher@academixy.com", role: "teacher", status: "active", lastLogin: "2024-01-15 08:45" },
    { id: 3, name: "Developer Admin", email: "developer@academixy.com", role: "developer", status: "active", lastLogin: "2024-01-15 10:00" }
  ]);

  const handleSaveSchool = () => {
    toast.success("School settings saved successfully");
  };

  const handleSaveNotifications = () => {
    toast.success("Notification settings saved successfully");
  };

  const handleSaveSecurity = () => {
    toast.success("Security settings saved successfully");
  };

  const handleAddCustomField = () => {
    const newField = {
      id: customFields.length + 1,
      entity: "student",
      name: "",
      label: "",
      type: "text",
      options: []
    };
    setCustomFields([...customFields, newField]);
  };

  const handleDeleteCustomField = (id: number) => {
    setCustomFields(customFields.filter(f => f.id !== id));
    toast.success("Custom field deleted");
  };

  const isTabAllowed = (tab: string) => allowedTabs.includes(tab);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
            <p className="text-muted-foreground">
              Manage your {currentViewRole === "developer" || currentViewRole === "master" || currentViewRole === "admin" ? "school system" : "personal"} configuration
            </p>
          </div>
          <Badge variant="outline" className="capitalize">
            <Lock className="w-3 h-3 mr-1" />
            {currentViewRole} Access
          </Badge>
        </div>

        <Tabs defaultValue={defaultTab} className="space-y-6">
          <TabsList className={`grid w-full gap-2`} style={{ gridTemplateColumns: `repeat(${Math.min(allowedTabs.length, 6)}, 1fr)` }}>
            {isTabAllowed("school") && (
              <TabsTrigger value="school" className="flex items-center gap-2">
                <School className="h-4 w-4" />
                <span className="hidden sm:inline">School</span>
              </TabsTrigger>
            )}
            {isTabAllowed("users") && (
              <TabsTrigger value="users" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                <span className="hidden sm:inline">Users</span>
              </TabsTrigger>
            )}
            {isTabAllowed("notifications") && (
              <TabsTrigger value="notifications" className="flex items-center gap-2">
                <Bell className="h-4 w-4" />
                <span className="hidden sm:inline">Notifications</span>
              </TabsTrigger>
            )}
            {isTabAllowed("security") && (
              <TabsTrigger value="security" className="flex items-center gap-2">
                <Shield className="h-4 w-4" />
                <span className="hidden sm:inline">Security</span>
              </TabsTrigger>
            )}
            {isTabAllowed("customfields") && (
              <TabsTrigger value="customfields" className="flex items-center gap-2">
                <Database className="h-4 w-4" />
                <span className="hidden sm:inline">Custom Fields</span>
              </TabsTrigger>
            )}
            {isTabAllowed("integrations") && (
              <TabsTrigger value="integrations" className="flex items-center gap-2">
                <Key className="h-4 w-4" />
                <span className="hidden sm:inline">Integrations</span>
              </TabsTrigger>
            )}
          </TabsList>

          {/* School Settings */}
          {isTabAllowed("school") && (
            <TabsContent value="school">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <School className="h-5 w-5" />
                    School Information
                  </CardTitle>
                  <CardDescription>Update your school's basic information and branding</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="schoolName">School Name</Label>
                      <Input 
                        id="schoolName" 
                        value={schoolSettings.name}
                        onChange={(e) => setSchoolSettings({...schoolSettings, name: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="schoolCode">School Code</Label>
                      <Input 
                        id="schoolCode" 
                        value={schoolSettings.code}
                        onChange={(e) => setSchoolSettings({...schoolSettings, code: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email Address</Label>
                      <Input 
                        id="email" 
                        type="email"
                        value={schoolSettings.email}
                        onChange={(e) => setSchoolSettings({...schoolSettings, email: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone Number</Label>
                      <Input 
                        id="phone" 
                        value={schoolSettings.phone}
                        onChange={(e) => setSchoolSettings({...schoolSettings, phone: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="address">Address</Label>
                      <Textarea 
                        id="address" 
                        value={schoolSettings.address}
                        onChange={(e) => setSchoolSettings({...schoolSettings, address: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="timezone">Timezone</Label>
                      <Select value={schoolSettings.timezone} onValueChange={(v) => setSchoolSettings({...schoolSettings, timezone: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Africa/Johannesburg">Africa/Johannesburg (SAST)</SelectItem>
                          <SelectItem value="Africa/Lagos">Africa/Lagos (WAT)</SelectItem>
                          <SelectItem value="Africa/Nairobi">Africa/Nairobi (EAT)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="currency">Currency</Label>
                      <Select value={schoolSettings.currency} onValueChange={(v) => setSchoolSettings({...schoolSettings, currency: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ZAR">South African Rand (ZAR)</SelectItem>
                          <SelectItem value="USD">US Dollar (USD)</SelectItem>
                          <SelectItem value="NGN">Nigerian Naira (NGN)</SelectItem>
                          <SelectItem value="KES">Kenyan Shilling (KES)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <Button onClick={handleSaveSchool} className="flex items-center gap-2">
                    <Save className="h-4 w-4" />
                    Save Changes
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Users */}
          {isTabAllowed("users") && (
            <TabsContent value="users">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      User Management
                    </CardTitle>
                    <CardDescription>Manage system users and their roles</CardDescription>
                  </div>
                  <Button className="flex items-center gap-2" onClick={() => toast.success("Add user dialog would open")}>
                    <Plus className="h-4 w-4" />
                    Add User
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="rounded-md border">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="p-3 text-left font-medium">Name</th>
                          <th className="p-3 text-left font-medium">Email</th>
                          <th className="p-3 text-left font-medium">Role</th>
                          <th className="p-3 text-left font-medium">Status</th>
                          <th className="p-3 text-left font-medium">Last Login</th>
                          <th className="p-3 text-left font-medium">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((user) => (
                          <tr key={user.id} className="border-b">
                            <td className="p-3">{user.name}</td>
                            <td className="p-3">{user.email}</td>
                            <td className="p-3">
                              <Badge variant={user.role === 'developer' ? 'default' : 'secondary'}>
                                {user.role}
                              </Badge>
                            </td>
                            <td className="p-3">
                              <Badge variant={user.status === 'active' ? 'default' : 'destructive'}>
                                {user.status}
                              </Badge>
                            </td>
                            <td className="p-3 text-muted-foreground">{user.lastLogin}</td>
                            <td className="p-3">
                              <Button variant="ghost" size="sm" onClick={() => toast.success("Edit user dialog would open")}>Edit</Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Notifications */}
          {isTabAllowed("notifications") && (
            <TabsContent value="notifications">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Bell className="h-5 w-5" />
                    Notification Preferences
                  </CardTitle>
                  <CardDescription>Configure how and when notifications are sent</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="space-y-4">
                    <h3 className="font-semibold">Channels</h3>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>Email Notifications</Label>
                          <p className="text-sm text-muted-foreground">Receive notifications via email</p>
                        </div>
                        <Switch 
                          checked={notificationSettings.emailNotifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, emailNotifications: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>SMS Notifications</Label>
                          <p className="text-sm text-muted-foreground">Receive notifications via SMS</p>
                        </div>
                        <Switch 
                          checked={notificationSettings.smsNotifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, smsNotifications: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>Push Notifications</Label>
                          <p className="text-sm text-muted-foreground">Receive browser push notifications</p>
                        </div>
                        <Switch 
                          checked={notificationSettings.pushNotifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, pushNotifications: v})}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h3 className="font-semibold">Notification Types</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Attendance Alerts</Label>
                        <Switch 
                          checked={notificationSettings.attendanceAlerts}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, attendanceAlerts: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Fee Reminders</Label>
                        <Switch 
                          checked={notificationSettings.feeReminders}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, feeReminders: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Exam Notifications</Label>
                        <Switch 
                          checked={notificationSettings.examNotifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, examNotifications: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Event Reminders</Label>
                        <Switch 
                          checked={notificationSettings.eventReminders}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, eventReminders: v})}
                        />
                      </div>
                    </div>
                  </div>

                  <Button onClick={handleSaveNotifications} className="flex items-center gap-2">
                    <Save className="h-4 w-4" />
                    Save Changes
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Security */}
          {isTabAllowed("security") && (
            <TabsContent value="security">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Security Settings
                  </CardTitle>
                  <CardDescription>Configure security and authentication options</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="space-y-0.5">
                        <Label>Two-Factor Authentication</Label>
                        <p className="text-sm text-muted-foreground">Require 2FA for all users</p>
                      </div>
                      <Switch 
                        checked={securitySettings.twoFactorAuth}
                        onCheckedChange={(v) => setSecuritySettings({...securitySettings, twoFactorAuth: v})}
                      />
                    </div>
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="space-y-0.5">
                        <Label>Require Special Characters</Label>
                        <p className="text-sm text-muted-foreground">In passwords</p>
                      </div>
                      <Switch 
                        checked={securitySettings.requireSpecialChars}
                        onCheckedChange={(v) => setSecuritySettings({...securitySettings, requireSpecialChars: v})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Session Timeout (minutes)</Label>
                      <Select value={securitySettings.sessionTimeout} onValueChange={(v) => setSecuritySettings({...securitySettings, sessionTimeout: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="15">15 minutes</SelectItem>
                          <SelectItem value="30">30 minutes</SelectItem>
                          <SelectItem value="60">1 hour</SelectItem>
                          <SelectItem value="120">2 hours</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Password Expiry (days)</Label>
                      <Select value={securitySettings.passwordExpiry} onValueChange={(v) => setSecuritySettings({...securitySettings, passwordExpiry: v})}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="30">30 days</SelectItem>
                          <SelectItem value="60">60 days</SelectItem>
                          <SelectItem value="90">90 days</SelectItem>
                          <SelectItem value="never">Never</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Minimum Password Length</Label>
                      <Input 
                        type="number" 
                        value={securitySettings.minPasswordLength}
                        onChange={(e) => setSecuritySettings({...securitySettings, minPasswordLength: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Max Login Attempts</Label>
                      <Input 
                        type="number" 
                        value={securitySettings.loginAttempts}
                        onChange={(e) => setSecuritySettings({...securitySettings, loginAttempts: e.target.value})}
                      />
                    </div>
                  </div>
                  <Button onClick={handleSaveSecurity} className="flex items-center gap-2">
                    <Save className="h-4 w-4" />
                    Save Changes
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Custom Fields */}
          {isTabAllowed("customfields") && (
            <TabsContent value="customfields">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Database className="h-5 w-5" />
                      Custom Fields
                    </CardTitle>
                    <CardDescription>Add custom data fields to student, teacher, and other records</CardDescription>
                  </div>
                  <Button onClick={handleAddCustomField} className="flex items-center gap-2">
                    <Plus className="h-4 w-4" />
                    Add Field
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {customFields.map((field, index) => (
                      <div key={field.id} className="flex items-center gap-4 p-4 border rounded-lg">
                        <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-4">
                          <div className="space-y-1">
                            <Label className="text-xs">Entity</Label>
                            <Select value={field.entity}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="student">Student</SelectItem>
                                <SelectItem value="teacher">Teacher</SelectItem>
                                <SelectItem value="parent">Parent</SelectItem>
                                <SelectItem value="staff">Staff</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Field Name</Label>
                            <Input value={field.name} placeholder="field_name" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Label</Label>
                            <Input value={field.label} placeholder="Display Label" />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Type</Label>
                            <Select value={field.type}>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="text">Text</SelectItem>
                                <SelectItem value="number">Number</SelectItem>
                                <SelectItem value="date">Date</SelectItem>
                                <SelectItem value="select">Dropdown</SelectItem>
                                <SelectItem value="checkbox">Checkbox</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => handleDeleteCustomField(field.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Integrations */}
          {isTabAllowed("integrations") && (
            <TabsContent value="integrations">
              <div className="grid gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CreditCard className="h-5 w-5" />
                      Payment Gateway
                    </CardTitle>
                    <CardDescription>Configure online payment processing</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Provider</Label>
                        <Select defaultValue="stripe">
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="stripe">Stripe</SelectItem>
                            <SelectItem value="paygate">PayGate</SelectItem>
                            <SelectItem value="payfast">PayFast</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>API Key</Label>
                        <Input type="password" placeholder="sk_live_..." />
                      </div>
                    </div>
                    <Button variant="outline" onClick={() => toast.success("Connection test successful")}>Test Connection</Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <MessageSquare className="h-5 w-5" />
                      SMS Gateway
                    </CardTitle>
                    <CardDescription>Configure SMS messaging service</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Provider</Label>
                        <Select defaultValue="clickatell">
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="clickatell">Clickatell</SelectItem>
                            <SelectItem value="twilio">Twilio</SelectItem>
                            <SelectItem value="africas_talking">Africa's Talking</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>API Key</Label>
                        <Input type="password" placeholder="Enter API key" />
                      </div>
                    </div>
                    <Button variant="outline" onClick={() => toast.success("Connection test successful")}>Test Connection</Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Mail className="h-5 w-5" />
                      Email Service
                    </CardTitle>
                    <CardDescription>Configure email delivery service</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Provider</Label>
                        <Select defaultValue="sendgrid">
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="sendgrid">SendGrid</SelectItem>
                            <SelectItem value="resend">Resend</SelectItem>
                            <SelectItem value="smtp">Custom SMTP</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>API Key</Label>
                        <Input type="password" placeholder="Enter API key" />
                      </div>
                    </div>
                    <Button variant="outline" onClick={() => toast.success("Connection test successful")}>Test Connection</Button>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>
          )}
        </Tabs>
      </div>
    </DashboardLayout>
  );
};

export default Settings;
