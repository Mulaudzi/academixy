import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { WorkspaceLink } from '@/components/auth/WorkspaceLink';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology} from '@/lib/schoolProfile';
const config = {
  "title": "Parents",
  "endpoint": "/parents",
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
      "key": "alternate_phone",
      "label": "Alternate phone"
    },
    {
      "key": "occupation",
      "label": "Occupation"
    },
    {
      "key": "address",
      "label": "Address"
    },
    {
      "key": "city",
      "label": "City"
    },
    {
      "key": "postal_code",
      "label": "Postal code"
    },
    {
      "key": "student_id",
      "label": "Student",
      "reference": "/students",
      "importOnly": true
    },
    {
      "key": "relationship",
      "label": "Student relationship",
      "options": ["father", "mother", "guardian", "grandparent", "sibling", "other"],
      "importOnly": true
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
      "key": "email",
      "label": "Email"
    },
    {
      "key": "phone",
      "label": "Phone"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Parents(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type);return <ResourcePage {...config} title={terms.guardianPlural} importable fields={config.fields as Field[]} actions={row=><WorkspaceLink className="underline" to={"/dashboard/parents/"+row.id}>Profile</WorkspaceLink>}/>;}
