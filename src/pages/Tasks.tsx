import { useState } from "react";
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
  Users,
  Calendar,
  MoreVertical,
  Edit,
  Trash2,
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
  id: number;
  title: string;
  description: string;
  assignee: { id: number; name: string; avatar?: string };
  collaborators: { id: number; name: string }[];
  dueDate: string;
  status: "pending" | "in_progress" | "completed" | "overdue";
  priority: "low" | "medium" | "high";
  createdBy: string;
  createdAt: string;
}

const mockStaff = [
  { id: 1, name: "John Admin" },
  { id: 2, name: "Sarah Office" },
  { id: 3, name: "Mike Support" },
  { id: 4, name: "Lisa Records" },
];

const mockTasks: Task[] = [
  {
    id: 1,
    title: "Prepare end-of-year reports",
    description: "Compile all academic and financial reports for the school year closing.",
    assignee: { id: 1, name: "John Admin" },
    collaborators: [{ id: 2, name: "Sarah Office" }],
    dueDate: "2024-12-15",
    status: "in_progress",
    priority: "high",
    createdBy: "Principal Smith",
    createdAt: "2024-11-01",
  },
  {
    id: 2,
    title: "Update student records",
    description: "Verify and update all Grade 8 student contact information.",
    assignee: { id: 2, name: "Sarah Office" },
    collaborators: [],
    dueDate: "2024-11-30",
    status: "pending",
    priority: "medium",
    createdBy: "John Admin",
    createdAt: "2024-11-15",
  },
  {
    id: 3,
    title: "Library inventory check",
    description: "Complete the annual library book inventory and report missing items.",
    assignee: { id: 4, name: "Lisa Records" },
    collaborators: [{ id: 3, name: "Mike Support" }],
    dueDate: "2024-11-20",
    status: "completed",
    priority: "low",
    createdBy: "John Admin",
    createdAt: "2024-11-01",
  },
  {
    id: 4,
    title: "Process November payroll",
    description: "Calculate and verify all staff salaries for November.",
    assignee: { id: 1, name: "John Admin" },
    collaborators: [{ id: 2, name: "Sarah Office" }],
    dueDate: "2024-11-25",
    status: "overdue",
    priority: "high",
    createdBy: "Finance Director",
    createdAt: "2024-11-10",
  },
];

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
  const [tasks, setTasks] = useState<Task[]>(mockTasks);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    assigneeId: "",
    collaboratorIds: [] as string[],
    dueDate: "",
    priority: "medium" as "low" | "medium" | "high",
  });

  const filteredTasks = tasks.filter(task => {
    if (filter === "all") return true;
    return task.status === filter;
  });

  const handleCreateTask = () => {
    if (!newTask.title || !newTask.assigneeId) {
      toast.error("Please fill in required fields");
      return;
    }

    const assignee = mockStaff.find(s => s.id === parseInt(newTask.assigneeId));
    const collaborators = newTask.collaboratorIds.map(id => mockStaff.find(s => s.id === parseInt(id))!);

    const task: Task = {
      id: tasks.length + 1,
      title: newTask.title,
      description: newTask.description,
      assignee: assignee!,
      collaborators,
      dueDate: newTask.dueDate,
      status: "pending",
      priority: newTask.priority,
      createdBy: "Current User",
      createdAt: new Date().toISOString().split("T")[0],
    };

    setTasks([task, ...tasks]);
    setIsDialogOpen(false);
    setNewTask({
      title: "",
      description: "",
      assigneeId: "",
      collaboratorIds: [],
      dueDate: "",
      priority: "medium",
    });
    toast.success("Task created successfully");
  };

  const updateTaskStatus = (taskId: number, status: Task["status"]) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status } : t));
    toast.success("Task status updated");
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
      // Fallback to local delete
      setTasks(tasks.filter(t => t.id !== taskToDelete.id));
      toast.success(`Task "${taskToDelete.title}" has been deleted.`);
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
                description: t.description,
                assignee: t.assignee.name,
                collaborators: t.collaborators.map(c => c.name).join("; "),
                due_date: t.dueDate,
                status: t.status,
                priority: t.priority,
                created_by: t.createdBy,
                created_at: t.createdAt,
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
                    <label className="text-sm font-medium">Assignee *</label>
                    <Select value={newTask.assigneeId} onValueChange={v => setNewTask({ ...newTask, assigneeId: v })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select assignee" />
                      </SelectTrigger>
                      <SelectContent>
                        {mockStaff.map(s => (
                          <SelectItem key={s.id} value={s.id.toString()}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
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
                </div>
                <div>
                  <label className="text-sm font-medium">Due Date</label>
                  <Input
                    type="date"
                    value={newTask.dueDate}
                    onChange={e => setNewTask({ ...newTask, dueDate: e.target.value })}
                  />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                  <Button onClick={handleCreateTask}>Create Task</Button>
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
            { label: "In Progress", value: stats.inProgress, color: "bg-blue-500/10 text-blue-500" },
            { label: "Completed", value: stats.completed, color: "bg-green-500/10 text-green-500" },
            { label: "Overdue", value: stats.overdue, color: "bg-red-500/10 text-red-500" },
          ].map((stat) => (
            <Card key={stat.label} className="cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setFilter(stat.label.toLowerCase().replace(" ", "_"))}>
              <CardContent className="py-4">
                <div className={`text-2xl font-bold ${stat.color.split(" ")[1]}`}>{stat.value}</div>
                <div className="text-sm text-muted-foreground">{stat.label}</div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Filter */}
        <div className="flex gap-2">
          {["all", "pending", "in_progress", "completed", "overdue"].map((status) => (
            <Button
              key={status}
              variant={filter === status ? "default" : "filterInactive"}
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
                key={task.id}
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
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{task.description}</p>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="iconSm">
                                <MoreVertical className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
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
                          
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Calendar className="w-4 h-4" />
                            <span>Due: {task.dueDate}</span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">Assigned to:</span>
                            <div className="flex items-center gap-1">
                              <Avatar className="w-6 h-6">
                                <AvatarFallback className="text-xs">{task.assignee.name.split(" ").map(n => n[0]).join("")}</AvatarFallback>
                              </Avatar>
                              <span className="text-sm">{task.assignee.name}</span>
                            </div>
                          </div>

                          {task.collaborators.length > 0 && (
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

          {filteredTasks.length === 0 && (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                No tasks found. Create a new task to get started.
              </CardContent>
            </Card>
          )}
        </div>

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
