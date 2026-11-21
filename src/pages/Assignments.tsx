import { AssignmentActions } from '@/components/core/AssignmentActions';
import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Assignments",
  "endpoint": "/assignments",
  "editRoles": [
    "developer",
    "owner",
    "master",
    "admin",
    "teacher"
  ],
  "createRoles": [
    "developer",
    "owner",
    "master",
    "admin",
    "teacher"
  ],
  "fields": [
    {
      "key": "title",
      "label": "Title",
      "required": true
    },
    {
      "key": "subject_id",
      "label": "Subject",
      "required": true,
      "reference": "/subjects"
    },
    {
      "key": "class_id",
      "label": "Class",
      "required": true,
      "reference": "/classes"
    },
    {
      "key": "teacher_id",
      "label": "Teacher",
      "required": true,
      "reference": "/teachers"
    },
    {
      "key": "description",
      "label": "Instructions",
      "type": "textarea"
    },
    {
      "key": "due_date",
      "label": "Due date",
      "required": true,
      "type": "date"
    },
    {
      "key": "total_marks",
      "label": "Total marks",
      "type": "number",
      "step": "0.01",
      "default": "50"
    },
    {
      "key": "status",
      "label": "Status",
      "options": [
        "draft",
        "published",
        "closed"
      ],
      "default": "published"
    }
  ],
  "columns": [
    {
      "key": "title",
      "label": "Title"
    },
    {
      "key": "class_name",
      "label": "Class"
    },
    {
      "key": "subject_name",
      "label": "Subject"
    },
    {
      "key": "due_date",
      "label": "Due date"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Assignments() { return <ResourcePage {...config} fields={config.fields as Field[]} actions={row=><AssignmentActions assignment={row} />} />; }
