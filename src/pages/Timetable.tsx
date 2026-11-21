import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Timetable",
  "endpoint": "/timetable",
  "fields": [
    {
      "key": "class_id",
      "label": "Class",
      "required": true,
      "reference": "/classes"
    },
    {
      "key": "subject_id",
      "label": "Subject",
      "required": true,
      "reference": "/subjects"
    },
    {
      "key": "teacher_id",
      "label": "Teacher",
      "required": true,
      "reference": "/teachers"
    },
    {
      "key": "day_of_week",
      "label": "Day",
      "required": true,
      "options": [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday"
      ]
    },
    {
      "key": "start_time",
      "label": "Start time",
      "required": true,
      "type": "time"
    },
    {
      "key": "end_time",
      "label": "End time",
      "required": true,
      "type": "time"
    },
    {
      "key": "room",
      "label": "Room"
    }
  ],
  "columns": [
    {
      "key": "class_name",
      "label": "Class"
    },
    {
      "key": "subject_name",
      "label": "Subject"
    },
    {
      "key": "teacher_name",
      "label": "Teacher"
    },
    {
      "key": "day_of_week",
      "label": "Day"
    },
    {
      "key": "start_time",
      "label": "Start"
    },
    {
      "key": "end_time",
      "label": "End"
    }
  ]
};
export default function Timetable() { return <ResourcePage {...config} fields={config.fields as Field[]} />; }
