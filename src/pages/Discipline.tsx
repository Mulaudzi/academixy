import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config={
  "title": "Discipline Records",
  "endpoint": "/discipline",
  "createRoles": [
    "admin",
    "master",
    "developer",
    "owner",
    "teacher"
  ],
  "fields": [
    {
      "key": "student_id",
      "label": "Student",
      "reference": "/students",
      "required": true
    },
    {
      "key": "incident_date",
      "label": "Date",
      "type": "date"
    },
    {
      "key": "incident_type",
      "label": "Severity",
      "options": [
        "minor",
        "moderate",
        "major",
        "severe"
      ],
      "required": true
    },
    {
      "key": "category",
      "label": "Category"
    },
    {
      "key": "description",
      "label": "Description",
      "type": "textarea",
      "required": true
    },
    {
      "key": "action_taken",
      "label": "Action taken",
      "type": "textarea"
    },
    {
      "key": "status",
      "label": "Status",
      "options": [
        "open",
        "resolved",
        "escalated"
      ],
      "default": "open"
    }
  ],
  "columns": [
    {
      "key": "student_name",
      "label": "Student"
    },
    {
      "key": "incident_date",
      "label": "Date"
    },
    {
      "key": "incident_type",
      "label": "Severity"
    },
    {
      "key": "description",
      "label": "Description"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Discipline(){return <ResourcePage {...config} fields={config.fields as Field[]}/>;}
