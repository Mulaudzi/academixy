import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Events",
  "endpoint": "/events",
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
      "key": "description",
      "label": "Description",
      "type": "textarea"
    },
    {
      "key": "event_type",
      "label": "Type",
      "options": [
        "academic",
        "sports",
        "cultural",
        "meeting",
        "holiday",
        "exam",
        "other"
      ],
      "default": "academic"
    },
    {
      "key": "start_date",
      "label": "Start date",
      "type": "date",
      "required": true
    },
    {
      "key": "end_date",
      "label": "End date",
      "type": "date"
    },
    {
      "key": "start_time",
      "label": "Start time",
      "type": "time"
    },
    {
      "key": "end_time",
      "label": "End time",
      "type": "time"
    },
    {
      "key": "location",
      "label": "Location"
    },
    {
      "key": "status",
      "label": "Status",
      "options": [
        "scheduled",
        "ongoing",
        "completed",
        "cancelled"
      ],
      "default": "scheduled"
    }
  ],
  "columns": [
    {
      "key": "title",
      "label": "Title"
    },
    {
      "key": "start_date",
      "label": "Start date"
    },
    {
      "key": "location",
      "label": "Location"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Events() { return <ResourcePage {...config} fields={config.fields as Field[]} />; }
