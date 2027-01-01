import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Attendance",
  "endpoint": "/attendance",
  "query": "date=",


  "fields": [
    {
      "key": "student_id",
      "createOnly": true,
      "label": "Student",
      "required": true,
      "reference": "/students"
    },
    {
      "key": "date",
      "createOnly": true,
      "label": "Date",
      "required": true,
      "type": "date"
    },
    {
      "key": "status",
      "label": "Status",
      "help": "Present means the learner attended on time. Late means they arrived after the start. Absent means they did not attend. Excused means the school approved the absence. Half day means they attended for half the day.",
      "required": true,
      "options": [
        "present",
        "absent",
        "late",
        "excused",
        "half_day"
      ]
    },
    {
      "key": "period",
      "createOnly": true,
      "label": "Period",
      "default": "full_day"
    },
    {
      "key": "remarks",
      "label": "Remarks",
      "type": "textarea"
    }
  ],
  "columns": [
    {
      "key": "first_name",
      "label": "First name"
    },
    {
      "key": "last_name",
      "label": "Last name"
    },
    {
      "key": "date",
      "createOnly": true,
      "label": "Date"
    },
    {
      "key": "status",
      "label": "Status"
    },
    {
      "key": "remarks",
      "label": "Remarks"
    }
  ]
};
export default function Attendance() { return <ResourcePage {...config} fields={config.fields as Field[]} />; }
