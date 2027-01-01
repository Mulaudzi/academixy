import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { WorkspaceLink } from '@/components/auth/WorkspaceLink';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology} from '@/lib/schoolProfile';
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
      "label": "Grade",
      "default": "Grade 1",
      "help": "New records use Grade 1 unless you enter another grade."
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
export default function Students(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type);const fields=config.fields.map(field=>({...field,label:field.key==='class_id'?terms.classSingular:field.key==='parent_id'?terms.guardianPlural:field.label}));const columns=config.columns.map(column=>({...column,label:column.key==='class_name'?terms.classSingular:column.label}));return <ResourcePage {...config} title={terms.learnerPlural} deactivateLabel={terms.learnerSingular} importable fields={fields as Field[]} columns={columns} actions={row=><WorkspaceLink className="underline" to={"/dashboard/students/"+row.id}>Profile</WorkspaceLink>}/>;}
