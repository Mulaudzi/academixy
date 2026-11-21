import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config={
  "title": "Tasks",
  "endpoint": "/tasks",
  "createRoles": [
    "admin",
    "master",
    "developer",
    "owner",
    "teacher",
    "staff"
  ],
  "editRoles": [
    "admin",
    "master",
    "developer",
    "owner",
    "teacher",
    "staff"
  ],
  "fields": [
    {
      "key": "title",
      "label": "Title",
      "required": true
    },
    {
      "key": "description",
      "label": "Description",
      "type": "textarea"
    },
    {
      "key": "status",
      "label": "Status",
      "options": [
        "pending",
        "in_progress",
        "completed",
        "overdue"
      ],
      "default": "pending"
    },
    {
      "key": "priority",
      "label": "Priority",
      "options": [
        "low",
        "medium",
        "high"
      ],
      "default": "medium"
    },
    {
      "key": "due_date",
      "label": "Due date",
      "type": "date"
    },
    {
      "key": "assignee_id",
      "label": "Assignee",
      "reference": "/tasks/assignees"
    }
  ],
  "columns": [
    {
      "key": "title",
      "label": "Title"
    },
    {
      "key": "assignee_name",
      "label": "Assignee"
    },
    {
      "key": "due_date",
      "label": "Due date"
    },
    {
      "key": "priority",
      "label": "Priority"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Tasks(){return <ResourcePage {...config} fields={config.fields as Field[]}/>;}
