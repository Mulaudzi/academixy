import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  Eye,
  Users,
  Calendar,
  MoreVertical,
  Edit,
  Trash2,
  Loader2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { ExportDropdown } from "@/components/export/ExportDropdown";
import { DeleteConfirmationModal } from "@/components/modals";
import api from "@/lib/api";

interface Task {
  entity_code: string;
  title: string;
  description?: string;
  assignee_id?: number;
  assignee_name?: string;
  status: "pending" | "in_progress" | "completed" | "overdue";
  priority: "low" | "medium" | "high";
  due_date?: string;
  due_time?: string;
  collaborators?: any[];
  created_by_name?: string;
  created_at: string;
  updated_at?: string;
}

const statusConfig = {
  pending: { label: "Pending", color: "bg-gray-500/10 text-gray-500", icon: Clock },
  in_progress: { label: "In Progress", color: "bg-blue-500/10 text-blue-500", icon: AlertCircle },
  completed: { label: "Completed", color: "bg-green-500/10 text-green-500", icon: CheckCircle2 },
  overdue: { label: "Overdue", color: "bg-red-500/10 text-red-500", icon: AlertCircle },
};

const priorityConfig = {
  low: { label: "Low", color: "bg-gray-200 text-gray-700" },
  medium: { label: "Medium", color: "bg-yellow-100 text-yellow-700" },
  high: { label: "High", color: "bg-red-100 text-red-700" },
};

const Tasks = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    assignee_id: "",
    due_date: "",
    priority: "medium" as "low" | "medium" | "high",
  });

  // Load tasks on mount
  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    try {
      setLoading(true);
      const response = await api.getTasks();
      if (response.success && response.data?.tasks) {
        setTasks(response.data.tasks);
      } else {
        toast.error("Failed to load tasks");
      }
    } catch (error: any) {
      console.error("Error loading tasks:", error);
      toast.error("Failed to load tasks");
    } finally {
      setLoading(false);
    }
  };

  const filteredTasks = tasks.filter(task => {
    if (filter === "all") return true;
    return task.status === filter;
  });

  const handleCreateTask = async () => {
    if (!newTask.title) {
      toast.error("Please enter a task title");
      return;
    }

    setIsSubmitting(true);
    try {
      const taskData = {
        title: newTask.title,
        description: newTask.description || undefined,
        assignee_id: newTask.assignee_id ? parseInt(newTask.assignee_id) : undefined,
        due_date: newTask.due_date || undefined,
        priority: newTask.priority,
      };

      const response = await api.createTask(taskData);
      if (response.success) {
        toast.success("Task created successfully");
        setIsDialogOpen(false);
        setNewTask({
          title: "",
          description: "",
          assignee_id: "",
          due_date: "",
          priority: "medium",
        });
        await loadTasks();
      } else {
        toast.error(response.message || "Failed to create task");
      }
    } catch (error: any) {
      console.error("Error creating task:", error);
      toast.error("Failed to create task");
    } finally {
      setIsSubmitting(false);
    }
  };

  const updateTaskStatus = async (taskId: number, status: Task["status"]) => {
    try {
      const response = await api.updateTask(taskId, { status });
      if (response.success) {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status } : t));
        toast.success("Task status updated");
      } else {
        toast.error("Failed to update task");
      }
    } catch (error: any) {
      console.error("Error updating task:", error);
      toast.error("Failed to update task");
    }
  };

  const handleDeleteClick = (task: Task) => {
    setTaskToDelete(task);
    setDeleteModalOpen(true);
  };

  const handleDeleteConfirm = async () => {
    if (!taskToDelete) return;
    setIsDeleting(true);
    try {
      const response = await api.deleteTask(taskToDelete.id);
      if (response.success) {
        setTasks(tasks.filter(t => t.id !== taskToDelete.id));
        toast.success(`Task "${taskToDelete.title}" has been deleted.`);
      } else {
        toast.error(response.message || "Failed to delete task");
      }
    } catch (error: any) {
      console.error("Error deleting task:", error);
      toast.error("Failed to delete task");
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setTaskToDelete(null);
    }
  };

  const stats = {
    total: tasks.length,
    pending: tasks.filter(t => t.status === "pending").length,
    inProgress: tasks.filter(t => t.status === "in_progress").length,
    completed: tasks.filter(t => t.status === "completed").length,
    overdue: tasks.filter(t => t.status === "overdue").length,
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {loading ? (
          <div className="flex items-center justify-center min-h-screen">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-muted-foreground">Loading tasks...</p>
            </div>
          </div>
        ) : (
          <>
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold text-foreground">Tasks & Activities</h1>
                <p className="text-muted-foreground mt-1">Manage staff tasks and collaborate on activities</p>
              </div>
              <div className="flex gap-3">
                <ExportDropdown 
                  module="tasks" 
                  data={filteredTasks.map(t => ({
                    title: t.title,
                    description: t.description || "",
                    assignee: t.assignee_name || "Unassigned",
                    collaborators: t.collaborators?.length || 0,
                    due_date: t.due_date || "No due date",
                    status: t.status,
                    priority: t.priority,
                    created_by: t.created_by_name || "Unknown",
                    created_at: t.created_at,
                  }))}
                  filename="tasks_export"
                />
                <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="w-4 h-4 mr-2" />
                      Create Task
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>Create New Task</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 mt-4">
                      <div>
                        <label className="text-sm font-medium">Title *</label>
                        <Input
                          value={newTask.title}
                          onChange={e => setNewTask({ ...newTask, title: e.target.value })}
                          placeholder="Task title"
                        />
                      </div>
                      <div>
                        <label className="text-sm font-medium">Description</label>
                        <Textarea
                          value={newTask.description}
                          onChange={e => setNewTask({ ...newTask, description: e.target.value })}
                          placeholder="Task description"
                          rows={3}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="text-sm font-medium">Priority</label>
                          <Select value={newTask.priority} onValueChange={v => setNewTask({ ...newTask, priority: v as "low" | "medium" | "high" })}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="low">Low</SelectItem>
                              <SelectItem value="medium">Medium</SelectItem>
                              <SelectItem value="high">High</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <label className="text-sm font-medium">Due Date</label>
                          <Input
                            type="date"
                            value={newTask.due_date}
                            onChange={e => setNewTask({ ...newTask, due_date: e.target.value })}
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-3 pt-4">
                        <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleCreateTask} disabled={isSubmitting}>
                          {isSubmitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                          Create Task
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              {[
                { label: "Total", value: stats.total, color: "bg-primary/10 text-primary" },
                { label: "Pending", value: stats.pending, color: "bg-gray-500/10 text-gray-500" },
                { label: "In Progress", value: stats.in_progress, color: "bg-blue-500/10 text-blue-500" },
                { label: "Completed", value: stats.completed, color: "bg-green-500/10 text-green-500" },
                { label: "Overdue", value: stats.overdue, color: "bg-red-500/10 text-red-500" },
              ].map((stat) => (
                <Card key={stat.label} className="cursor-pointer hover:border-primary/50 transition-colors">
                  <CardContent className="py-4">
                    <div className={`text-2xl font-bold ${stat.color}`}>{stat.value}</div>
                    <div className="text-sm text-muted-foreground">{stat.label}</div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Filter */}
            <div className="flex gap-2 flex-wrap">
              {["all", "pending", "in_progress", "completed", "overdue"].map((status) => (
                <Button
                  key={status}
                  variant={filter === status ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter(status)}
                >
                  {status === "all" ? "All" : statusConfig[status as keyof typeof statusConfig]?.label || status}
                </Button>
              ))}
            </div>

            {/* Task List */}
            <div className="space-y-4">
              {filteredTasks.map((task, index) => {
                const StatusIcon = statusConfig[task.status].icon;
                return (
                  <motion.div
                    key={task.entity_code}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <Card className="hover:border-primary/30 transition-colors">
                      <CardContent className="p-4">
                        <div className="flex items-start gap-4">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${statusConfig[task.status].color}`}>
                            <StatusIcon className="w-5 h-5" />
                          </div>
                          
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-4">
                              <div>
                                <h3 className="font-medium text-foreground">{task.title}</h3>
                                {task.description && (
                                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{task.description}</p>
                                )}
                              </div>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="sm">
                                    <MoreVertical className="w-4 h-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem asChild>
                                    <Link to={`/dashboard/tasks/${task.entity_code}`}>
                                      <Eye className="w-4 h-4 mr-2" /> View
                                    </Link>
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => updateTaskStatus(task.id, "in_progress")}>
                                    <Clock className="w-4 h-4 mr-2" /> Mark In Progress
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => updateTaskStatus(task.id, "completed")}>
                                    <CheckCircle2 className="w-4 h-4 mr-2" /> Mark Complete
                                  </DropdownMenuItem>
                                  <DropdownMenuItem>
                                    <Edit className="w-4 h-4 mr-2" /> Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteClick(task)}>
                                    <Trash2 className="w-4 h-4 mr-2" /> Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 mt-3">
                              <Badge className={priorityConfig[task.priority].color}>
                                {priorityConfig[task.priority].label}
                              </Badge>
                              <Badge variant="outline" className={statusConfig[task.status].color}>
                                {statusConfig[task.status].label}
                              </Badge>
                              
                              {task.due_date && (
                                <div className="flex items-center gap-1 text-sm text-muted-foreground">
                                  <Calendar className="w-4 h-4" />
                                  <span>Due: {task.due_date}</span>
                                </div>
                              )}

                              {task.assignee_name && (
                                <div className="flex items-center gap-2">
                                  <span className="text-sm text-muted-foreground">Assigned to:</span>
                                  <div className="flex items-center gap-1">
                                    <Avatar className="w-6 h-6">
                                      <AvatarFallback className="text-xs">
                                        {task.assignee_name.split(" ").map(n => n[0]).join("")}
                                      </AvatarFallback>
                                    </Avatar>
                                    <span className="text-sm">{task.assignee_name}</span>
                                  </div>
                                </div>
                              )}

                              {task.collaborators && task.collaborators.length > 0 && (
                                <div className="flex items-center gap-1">
                                  <Users className="w-4 h-4 text-muted-foreground" />
                                  <span className="text-sm text-muted-foreground">
                                    +{task.collaborators.length} collaborator{task.collaborators.length > 1 ? "s" : ""}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}

              {filteredTasks.length === 0 && !loading && (
                <Card>
                  <CardContent className="py-12 text-center text-muted-foreground">
                    No tasks found. Create a new task to get started.
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        )}

        <DeleteConfirmationModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title="Delete Task"
          description={`Are you sure you want to delete "${taskToDelete?.title}"? This action cannot be undone.`}
          onConfirm={handleDeleteConfirm}
          isLoading={isDeleting}
        />
      </div>
    </DashboardLayout>
  );
};

export default Tasks;
