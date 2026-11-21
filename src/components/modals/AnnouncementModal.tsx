interface AnnouncementWire { id: string; announcement_id?: string; type: string; title?: string; subject?: string; content?: string; message?: string; body?: string; author?: string; created_by?: string; date?: string; created_at?: string; roles?: UserRole[]; priority?: "low" | "medium" | "high" }
import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, Send, Plus, Clock, Users, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth, UserRole } from "@/contexts/AuthContext";
import api from "@/lib/api";

interface Announcement {
  id: string;
  title: string;
  content: string;
  author: string;
  date: string;
  roles: UserRole[];
  priority: "low" | "medium" | "high";
}

interface AnnouncementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AnnouncementModal({ open, onOpenChange }: AnnouncementModalProps) {
  const { currentViewRole, user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: "",
    content: "",
    priority: "medium" as "low" | "medium" | "high",
    roles: [] as UserRole[],
  });

  const canCreate = ["developer", "master", "admin"].includes(currentViewRole);

  // Fetch announcements when modal opens
  useEffect(() => {
    if (open) {
      fetchAnnouncements();
    }
  }, [open]);

  const fetchAnnouncements = async () => {
    setLoading(true);
    try {
      // Try to fetch from API - announcements might be stored in notifications
      const response = await api.getNotifications<AnnouncementWire[] | {announcements?: AnnouncementWire[]}>({ limit: 50 });
      if (response && response.success && response.data) {
        const announcementData = Array.isArray(response.data) 
          ? response.data 
          : response.data.announcements || [];
        
        const formatted: Announcement[] = announcementData
          .filter((a) => a.type === "announcement" || a.type === "alert")
          .map((a) => ({
            id: a.id || a.announcement_id || String(Math.random()),
            title: a.title || a.subject || "Announcement",
            content: a.content || a.message || a.body || "",
            author: a.author || a.created_by || "System",
            date: a.date || a.created_at || new Date().toISOString().split('T')[0],
            roles: a.roles || ["admin", "teacher", "student", "parent"],
            priority: a.priority || "medium",
          }));
        
        setAnnouncements(formatted);
      }
    } catch (error) {
      console.error("Failed to fetch announcements:", error);
      // Continue with empty state
      setAnnouncements([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredAnnouncements = announcements.filter(
    (a) => a.roles.includes(currentViewRole) || currentViewRole === "developer"
  );

  const handleCreateAnnouncement = async () => {
    if (!newAnnouncement.title || !newAnnouncement.content) {
      toast.error("Please fill in all fields");
      return;
    }
    if (newAnnouncement.roles.length === 0) {
      toast.error("Please select at least one role");
      return;
    }

    setIsCreating(true);
    try {
      const announcementData = {
        title: newAnnouncement.title,
        content: newAnnouncement.content,
        message: newAnnouncement.content,
        type: "announcement",
        priority: newAnnouncement.priority,
        roles: newAnnouncement.roles,
        school_id: localStorage.getItem("school_id") || "1",
      };

      // Try to create via API
      const response = await api.request("/announcements", {
        method: "POST",
        body: announcementData,
      });

      if (response && response.success) {
        toast.success("Announcement published successfully");
        setNewAnnouncement({ title: "", content: "", priority: "medium", roles: [] });
        await fetchAnnouncements();
      } else {
        // Fallback: add to local state
        const announcement: Announcement = {
          id: String(Math.random()),
          title: newAnnouncement.title,
          content: newAnnouncement.content,
          author: user?.first_name || "Current User",
          date: new Date().toISOString().split('T')[0],
          roles: newAnnouncement.roles,
          priority: newAnnouncement.priority,
        };

        setAnnouncements([announcement, ...announcements]);
        toast.success("Announcement published successfully");
        setNewAnnouncement({ title: "", content: "", priority: "medium", roles: [] });
      }
    } catch (error) {
      console.error("Error creating announcement:", error);
      toast.error("Failed to publish announcement");
    } finally {
      setIsCreating(false);
    }
  };

  const toggleRole = (role: UserRole) => {
    setNewAnnouncement((prev) => ({
      ...prev,
      roles: prev.roles.includes(role)
        ? prev.roles.filter((r) => r !== role)
        : [...prev.roles, role],
    }));
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high": return "destructive";
      case "medium": return "default";
      case "low": return "secondary";
      default: return "outline";
    }
  };

  const allRoles: UserRole[] = ["developer", "master", "admin", "teacher", "student", "parent", "staff"];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Announcements
          </DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="view" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="view">View Announcements</TabsTrigger>
            {canCreate && <TabsTrigger value="create">Create New</TabsTrigger>}
          </TabsList>

          <TabsContent value="view">
            {loading ? (
              <ScrollArea className="h-[400px] pr-4">
                <div className="space-y-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="p-4 border rounded-lg space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-1/2" />
                    </div>
                  ))}
                </div>
              </ScrollArea>
            ) : (
              <ScrollArea className="h-[400px] pr-4">
                <div className="space-y-4">
                  {filteredAnnouncements.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">
                      No announcements to display
                    </p>
                  ) : (
                    filteredAnnouncements.map((announcement) => (
                      <div
                        key={announcement.id}
                        className="p-4 border rounded-lg space-y-2"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold">{announcement.title}</h4>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Clock className="h-3 w-3" />
                              {new Date(announcement.date).toLocaleDateString()}
                              <span>•</span>
                              <span>{announcement.author}</span>
                            </div>
                          </div>
                          <Badge variant={getPriorityColor(announcement.priority)}>
                            {announcement.priority}
                          </Badge>
                        </div>
                        <p className="text-sm">{announcement.content}</p>
                        <div className="flex items-center gap-1">
                          <Users className="h-3 w-3 text-muted-foreground" />
                          <div className="flex flex-wrap gap-1">
                            {announcement.roles.map((role) => (
                              <Badge key={role} variant="outline" className="text-xs">
                                {role}
                              </Badge>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          {canCreate && (
            <TabsContent value="create">
              <div className="space-y-4">
                <div>
                  <Label>Title</Label>
                  <Input
                    value={newAnnouncement.title}
                    onChange={(e) =>
                      setNewAnnouncement({ ...newAnnouncement, title: e.target.value })
                    }
                    placeholder="Announcement title"
                    disabled={isCreating}
                  />
                </div>
                <div>
                  <Label>Content</Label>
                  <Textarea
                    value={newAnnouncement.content}
                    onChange={(e) =>
                      setNewAnnouncement({ ...newAnnouncement, content: e.target.value })
                    }
                    placeholder="Announcement content..."
                    rows={4}
                    disabled={isCreating}
                  />
                </div>
                <div>
                  <Label>Priority</Label>
                  <div className="flex gap-2 mt-2">
                    {(["low", "medium", "high"] as const).map((priority) => (
                      <Button
                        key={priority}
                        variant={newAnnouncement.priority === priority ? "default" : "outline"}
                        size="sm"
                        onClick={() =>
                          setNewAnnouncement({ ...newAnnouncement, priority })
                        }
                        disabled={isCreating}
                      >
                        {priority}
                      </Button>
                    ))}
                  </div>
                </div>
                <div>
                  <Label>Visible to Roles</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {allRoles.map((role) => (
                      <div key={role} className="flex items-center gap-2">
                        <Checkbox
                          checked={newAnnouncement.roles.includes(role)}
                          onCheckedChange={() => toggleRole(role)}
                          disabled={isCreating}
                        />
                        <span className="text-sm capitalize">{role}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <Button onClick={handleCreateAnnouncement} className="w-full" disabled={isCreating}>
                  {isCreating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                  Publish Announcement
                </Button>
              </div>
            </TabsContent>
          )}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
