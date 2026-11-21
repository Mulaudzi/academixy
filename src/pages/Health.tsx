import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Health Records",
  "endpoint": "/health-records",
  "fields": [
    {
      "key": "student_id",
      "createOnly": true,
      "label": "Student",
      "required": true,
      "reference": "/students"
    },
    {
      "key": "record_type",
      "label": "Record type",
      "required": true,
      "options": [
        "checkup",
        "vaccination",
        "illness",
        "injury",
        "allergy",
        "medication",
        "other"
      ]
    },
    {
      "key": "record_date",
      "label": "Date",
      "type": "date",
      "required": true
    },
    {
      "key": "description",
      "label": "Description",
      "type": "textarea"
    },
    {
      "key": "diagnosis",
      "label": "Diagnosis"
    },
    {
      "key": "treatment",
      "label": "Treatment"
    },
    {
      "key": "medication",
      "label": "Medication"
    },
    {
      "key": "notes",
      "label": "Notes",
      "type": "textarea"
    }
  ],
  "columns": [
    {
      "key": "student_name",
      "label": "Student"
    },
    {
      "key": "record_date",
      "label": "Date"
    },
    {
      "key": "record_type",
      "label": "Type"
    },
    {
      "key": "description",
      "label": "Description"
    },
    {
      "key": "notes",
      "label": "Notes"
    }
  ]
};
export default function Health() { return <ResourcePage {...config} fields={config.fields as Field[]} />; }
