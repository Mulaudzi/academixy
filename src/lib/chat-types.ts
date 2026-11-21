export interface ChatThread {
  id: number;
  name: string;
  type: "class" | "staff" | "parent-teacher" | "announcement" | "direct";
  unread_count: number;
  last_message?: string;
  participants_count?: number;
}

export interface ChatMessage {
  id: number;
  sender_id: number;
  sender_name: string;
  sender_role: string;
  content: string;
  created_at: string;
  read: boolean;
  thread_id: number;
}
