import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Classes",
  "endpoint": "/classes",
  "fields": [
    {
      "key": "name",
      "label": "Name",
      "required": true
    },
    {
      "key": "grade",
      "label": "Grade",
      "required": true
    },
    {
      "key": "section",
      "label": "Section"
    },
    {
      "key": "class_teacher_id",
      "label": "Class teacher",
      "importKey": "teacher_code",
      "reference": "/teachers"
    },
    {
      "key": "capacity",
      "label": "Capacity",
      "type": "number",
      "default": "40"
    },
    {
      "key": "academic_year",
      "label": "Academic year",
      "type": "number",
      "default": "2026"
    }
  ],
  "columns": [
    {
      "key": "name",
      "label": "Name"
    },
    {
      "key": "grade",
      "label": "Grade"
    },
    {
      "key": "teacher_name",
      "label": "Class teacher"
    },
    {
      "key": "capacity",
      "label": "Capacity"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Classes(){return <ResourcePage {...config} importable fields={config.fields as Field[]}/>;}
