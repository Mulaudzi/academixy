import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { Link } from 'react-router-dom';
const config = {
  "title": "Students",
  "endpoint": "/students",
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
      "key": "email",
      "label": "Email",
      "type": "email"
    },
    {
      "key": "phone",
      "label": "Phone"
    },
    {
      "key": "password",
      "label": "Initial account password",
      "type": "password",
      "createOnly": true
    },
    {
      "key": "date_of_birth",
      "label": "Date of birth",
      "type": "date"
    },
    {
      "key": "gender",
      "label": "Gender",
      "options": [
        "male",
        "female",
        "other"
      ]
    },
    {
      "key": "grade",
      "label": "Grade"
    },
    {
      "key": "class_id",
      "label": "Class",
      "reference": "/classes"
    },
    {
      "key": "parent_id",
      "label": "Parent",
      "reference": "/parents",
      "createOnly": true
    },
    {
      "key": "relationship",
      "label": "Parent relationship",
      "options": ["father", "mother", "guardian", "grandparent", "sibling", "other"],
      "importOnly": true
    },
    {
      "key": "address",
      "label": "Address"
    },
    {
      "key": "medical_info",
      "label": "Medical notes",
      "type": "textarea"
    },
    {
      "key": "emergency_contact",
      "label": "Emergency contact"
    }
  ],
  "columns": [
    {
      "key": "student_id",
      "label": "Student number"
    },
    {
      "key": "first_name",
      "label": "First name"
    },
    {
      "key": "last_name",
      "label": "Last name"
    },
    {
      "key": "class_name",
      "label": "Class"
    },
    {
      "key": "email",
      "label": "Email"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Students(){return <ResourcePage {...config} importable fields={config.fields as Field[]} actions={row=><Link className="underline" to={"/dashboard/students/"+row.id}>Profile</Link>}/>;}
