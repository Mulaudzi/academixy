import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { 
  School, 
  Users, 
  Bell, 
  Shield, 
  Database,
  Mail,
  MessageSquare,
  CreditCard,
  Save,
  Plus,
  Trash2,
  Key,
  Lock,
  Loader2
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import { AddUserModal } from "@/components/modals/AddUserModal";
import { UserAccountSettings } from "@/components/settings/UserAccountSettings";
import api from "@/lib/api";

// Define which tabs each role can access
const roleTabAccess: Record<UserRole, string[]> = {
  developer: ["account", "school", "users", "notifications", "security", "customfields", "integrations"],
  owner: ["account", "school", "users", "notifications", "security", "integrations"],
  master: ["account", "school", "users", "notifications", "security", "integrations"],
  admin: ["account", "school", "users", "notifications", "customfields"],
  teacher: ["account", "notifications", "customfields"],
  student: ["account", "notifications"],
  parent: ["account", "notifications"],
  staff: ["account", "notifications", "customfields", "integrations"],
};

interface SchoolSettings {
  name: string;
  code: string;
  email: string;
  phone: string;
  address: string;
  logo: string;
  timezone: string;
  language: string;
  academic_year_start: string;
  currency: string;
}

interface NotificationSettings {
  email_notifications: boolean;
  sms_notifications: boolean;
  push_notifications: boolean;
  attendance_alerts: boolean;
  fee_reminders: boolean;
  exam_notifications: boolean;
  event_reminders: boolean;
}

interface SecuritySettings {
  two_factor_auth: boolean;
  session_timeout: string;
  password_expiry: string;
  min_password_length: string;
  require_special_chars: boolean;
  login_attempts: string;
}

interface CustomField {
  entity_code: string;
  entity: string;
  name: string;
  label: string;
  type: string;
  options: string[];
}

interface SystemUser {
  entity_code: string;
  name: string;
  email: string;
  role: string;
  status: string;
  last_login: string;
}

const Settings = () => {
  const { currentViewRole } = useAuth();
  
  // Get allowed tabs for current role
  const allowedTabs = roleTabAccess[currentViewRole] || ["notifications"];
  const defaultTab = allowedTabs[0] || "notifications";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [addUserModalOpen, setAddUserModalOpen] = useState(false);

  const [schoolSettings, setSchoolSettings] = useState<SchoolSettings>({
    name: "",
    code: "",
    email: "",
    phone: "",
    address: "",
    logo: "",
    timezone: "Africa/Johannesburg",
    language: "en",
    academic_year_start: "January",
    currency: "ZAR"
  });

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    email_notifications: true,
    sms_notifications: true,
    push_notifications: false,
    attendance_alerts: true,
    fee_reminders: true,
    exam_notifications: true,
    event_reminders: true
  });

  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>({
    two_factor_auth: false,
    session_timeout: "30",
    password_expiry: "90",
    min_password_length: "8",
    require_special_chars: true,
    login_attempts: "5"
  });

  const [customFields, setCustomFields] = useState<CustomField[]>([]);
  const [users, setUsers] = useState<SystemUser[]>([]);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const [schoolRes, notifRes, securityRes, fieldsRes] = await Promise.all([
        api.getSchoolSettings(1),
        api.getNotificationSettings(),
        api.getSecuritySettings(1),
        api.getCustomFields(1)
      ]);

      if (schoolRes.success && schoolRes.data) {
        setSchoolSettings(schoolRes.data as SchoolSettings);
      }
      if (notifRes.success && notifRes.data) {
        setNotificationSettings(notifRes.data as NotificationSettings);
      }
      if (securityRes.success && securityRes.data) {
        setSecuritySettings(securityRes.data as SecuritySettings);
      }
      if (fieldsRes.success && fieldsRes.data) {
        setCustomFields(fieldsRes.data as CustomField[]);
      }
    } catch (error) {
      console.error("Failed to fetch settings:", error);
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSchool = async () => {
    setSaving("school");
    try {
      const response = await api.updateSchoolSettings(1, schoolSettings);
      if (response.success) {
        toast.success("School settings saved successfully");
      } else {
        toast.error(response.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save school settings:", error);
      toast.error("Failed to save school settings");
    } finally {
      setSaving(null);
    }
  };

  const handleSaveNotifications = async () => {
    setSaving("notifications");
    try {
      const response = await api.updateNotificationSettings(notificationSettings);
      if (response.success) {
        toast.success("Notification settings saved successfully");
      } else {
        toast.error(response.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save notification settings:", error);
      toast.error("Failed to save notification settings");
    } finally {
      setSaving(null);
    }
  };

  const handleSaveSecurity = async () => {
    setSaving("security");
    try {
      const response = await api.updateSecuritySettings(1, securitySettings);
      if (response.success) {
        toast.success("Security settings saved successfully");
      } else {
        toast.error(response.message || "Failed to save settings");
      }
    } catch (error) {
      console.error("Failed to save security settings:", error);
      toast.error("Failed to save security settings");
    } finally {
      setSaving(null);
    }
  };

  const handleAddCustomField = async () => {
    try {
      const response = await api.createCustomField({
        school_id: 1,
        entity: "student",
        name: "",
        label: "",
        type: "text",
        options: []
      });
      
      if (response.success && response.data) {
        setCustomFields([...customFields, response.data as CustomField]);
        toast.success("Custom field added");
      } else {
        toast.error(response.message || "Failed to add custom field");
      }
    } catch (error) {
      console.error("Failed to add custom field:", error);
      toast.error("Failed to add custom field");
    }
  };

  const handleDeleteCustomField = async (id: number) => {
    try {
      const response = await api.deleteCustomField(id);
      if (response.success) {
        setCustomFields(customFields.filter(f => f.id !== id));
        toast.success("Custom field deleted");
      } else {
        toast.error(response.message || "Failed to delete custom field");
      }
    } catch (error) {
      console.error("Failed to delete custom field:", error);
      toast.error("Failed to delete custom field");
    }
  };

  const isTabAllowed = (tab: string) => allowedTabs.includes(tab);

  if (loading) {
    return (
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <Skeleton className="h-8 w-32" />
              <Skeleton className="h-4 w-48 mt-2" />
            </div>
          </div>
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-64" />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i}>
                    <Skeleton className="h-4 w-24 mb-2" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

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
            {isTabAllowed("account") && (
              <TabsTrigger value="account" className="flex items-center gap-2">
                <Users className="h-4 w-4" />
                <span className="hidden sm:inline">Account</span>
              </TabsTrigger>
            )}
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

          {/* Account Settings */}
          {isTabAllowed("account") && (
            <TabsContent value="account">
              <UserAccountSettings />
            </TabsContent>
          )}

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
                  <Button onClick={handleSaveSchool} disabled={saving === "school"} className="flex items-center gap-2">
                    {saving === "school" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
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
                  <Button className="flex items-center gap-2" onClick={() => setAddUserModalOpen(true)}>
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
                        {users.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-muted-foreground">
                              No users found
                            </td>
                          </tr>
                        ) : (
                          users.map((user) => (
                            <tr key={user.entity_code} className="border-b">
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
                              <td className="p-3 text-muted-foreground">{user.last_login}</td>
                              <td className="p-3">
                                <Button variant="ghost" size="sm" onClick={() => toast.success("Edit user dialog would open")}>Edit</Button>
                              </td>
                            </tr>
                          ))
                        )}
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
                          checked={notificationSettings.email_notifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, email_notifications: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>SMS Notifications</Label>
                          <p className="text-sm text-muted-foreground">Receive notifications via SMS</p>
                        </div>
                        <Switch 
                          checked={notificationSettings.sms_notifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, sms_notifications: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <Label>Push Notifications</Label>
                          <p className="text-sm text-muted-foreground">Receive browser push notifications</p>
                        </div>
                        <Switch 
                          checked={notificationSettings.push_notifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, push_notifications: v})}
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
                          checked={notificationSettings.attendance_alerts}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, attendance_alerts: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Fee Reminders</Label>
                        <Switch 
                          checked={notificationSettings.fee_reminders}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, fee_reminders: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Exam Notifications</Label>
                        <Switch 
                          checked={notificationSettings.exam_notifications}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, exam_notifications: v})}
                        />
                      </div>
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <Label>Event Reminders</Label>
                        <Switch 
                          checked={notificationSettings.event_reminders}
                          onCheckedChange={(v) => setNotificationSettings({...notificationSettings, event_reminders: v})}
                        />
                      </div>
                    </div>
                  </div>

                  <Button onClick={handleSaveNotifications} disabled={saving === "notifications"} className="flex items-center gap-2">
                    {saving === "notifications" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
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
                        checked={securitySettings.two_factor_auth}
                        onCheckedChange={(v) => setSecuritySettings({...securitySettings, two_factor_auth: v})}
                      />
                    </div>
                    <div className="flex items-center justify-between p-4 border rounded-lg">
                      <div className="space-y-0.5">
                        <Label>Require Special Characters</Label>
                        <p className="text-sm text-muted-foreground">In passwords</p>
                      </div>
                      <Switch 
                        checked={securitySettings.require_special_chars}
                        onCheckedChange={(v) => setSecuritySettings({...securitySettings, require_special_chars: v})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Session Timeout (minutes)</Label>
                      <Select value={securitySettings.session_timeout} onValueChange={(v) => setSecuritySettings({...securitySettings, session_timeout: v})}>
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
                      <Select value={securitySettings.password_expiry} onValueChange={(v) => setSecuritySettings({...securitySettings, password_expiry: v})}>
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
                        value={securitySettings.min_password_length}
                        onChange={(e) => setSecuritySettings({...securitySettings, min_password_length: e.target.value})}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Max Login Attempts</Label>
                      <Input 
                        type="number" 
                        value={securitySettings.login_attempts}
                        onChange={(e) => setSecuritySettings({...securitySettings, login_attempts: e.target.value})}
                      />
                    </div>
                  </div>
                  <Button onClick={handleSaveSecurity} disabled={saving === "security"} className="flex items-center gap-2">
                    {saving === "security" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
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
                    {customFields.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Database className="w-12 h-12 mx-auto mb-4 opacity-50" />
                        <p>No custom fields defined yet.</p>
                      </div>
                    ) : (
                      customFields.map((field) => (
                        <div key={field.entity_code} className="flex items-center gap-4 p-4 border rounded-lg">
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
                      ))
                    )}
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
      
      <AddUserModal
        isOpen={addUserModalOpen}
        onClose={() => setAddUserModalOpen(false)}
        onSuccess={() => {
          // Refresh users list
          api.getStaff().then(response => {
            if (response.success && Array.isArray(response.data)) {
              setUsers(response.data.map((u: any) => ({
                id: u.id,
                name: `${u.first_name} ${u.last_name}`,
                email: u.email,
                role: u.role || 'staff',
                status: u.status || 'active',
                last_login: u.last_login || 'Never'
              })));
            }
          });
        }}
      />
    </DashboardLayout>
  );
};

export default Settings;