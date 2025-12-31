import { useState } from "react";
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
import { Bell, Send, Plus, Clock, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth, UserRole } from "@/contexts/AuthContext";

interface Announcement {
  id: string;
  title: string;
  content: string;
  author: string;
  date: string;
  roles: UserRole[];
  priority: "low" | "medium" | "high";
}

const mockAnnouncements: Announcement[] = [
  {
    id: "1",
    title: "School Closed for Public Holiday",
    content: "Please note that the school will be closed on Friday, March 21st for Human Rights Day.",
    author: "Admin",
    date: "2024-03-15",
    roles: ["admin", "teacher", "student", "parent", "staff"],
    priority: "high",
  },
  {
    id: "2",
    title: "Parent-Teacher Meeting Scheduled",
    content: "Parent-teacher meetings will be held on March 25th from 2pm to 5pm.",
    author: "Principal",
    date: "2024-03-10",
    roles: ["teacher", "parent"],
    priority: "medium",
  },
  {
    id: "3",
    title: "System Maintenance Notice",
    content: "Scheduled maintenance will occur on Sunday from 2am to 6am. The system may be unavailable.",
    author: "Developer",
    date: "2024-03-08",
    roles: ["developer", "master", "admin"],
    priority: "low",
  },
];

interface AnnouncementModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AnnouncementModal({ open, onOpenChange }: AnnouncementModalProps) {
  const { currentViewRole } = useAuth();
  const [announcements] = useState<Announcement[]>(mockAnnouncements);
  const [newAnnouncement, setNewAnnouncement] = useState({
    title: "",
    content: "",
    priority: "medium" as "low" | "medium" | "high",
    roles: [] as UserRole[],
  });

  const canCreate = ["developer", "master", "admin"].includes(currentViewRole);

  const filteredAnnouncements = announcements.filter(
    (a) => a.roles.includes(currentViewRole) || currentViewRole === "developer"
  );

  const handleCreateAnnouncement = () => {
    if (!newAnnouncement.title || !newAnnouncement.content) {
      toast.error("Please fill in all fields");
      return;
    }
    toast.success("Announcement created successfully");
    setNewAnnouncement({ title: "", content: "", priority: "medium", roles: [] });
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
                        />
                        <span className="text-sm capitalize">{role}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <Button onClick={handleCreateAnnouncement} className="w-full">
                  <Send className="h-4 w-4 mr-2" />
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
