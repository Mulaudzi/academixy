import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Alumni",
  "endpoint": "/alumni",
  "fields": [
    {
      "key": "first_name",
      "label": "First name",
      "required": true
    },
    {
      "key": "last_name",
      "label": "Last name",
      "required": true
    },
    {
      "key": "graduation_year",
      "label": "Graduation year",
      "type": "number",
      "required": true
    },
    {
      "key": "email",
      "label": "Email",
      "type": "email"
    },
    {
      "key": "phone",
      "label": "Phone"
    },
    {
      "key": "current_occupation",
      "label": "Occupation"
    },
    {
      "key": "current_employer",
      "label": "Employer"
    },
    {
      "key": "higher_education",
      "label": "Higher education"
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
      "key": "graduation_year",
      "label": "Graduation year"
    },
    {
      "key": "email",
      "label": "Email"
    },
    {
      "key": "current_occupation",
      "label": "Occupation"
    }
  ]
};
export default function Alumni() { return <ResourcePage {...config} fields={config.fields as Field[]} />; }
