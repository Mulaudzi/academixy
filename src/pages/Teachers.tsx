import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { WorkspaceLink } from '@/components/auth/WorkspaceLink';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology} from '@/lib/schoolProfile';
const config = {
  "title": "Teachers",
  "endpoint": "/teachers",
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
      "key": "qualification",
      "label": "Qualification"
    },
    {
      "key": "specialization",
      "label": "Specialization"
    },
    {
      "key": "experience_years",
      "label": "Experience (years)",
      "type": "number"
    },
    {
      "key": "hire_date",
      "label": "Hire date",
      "type": "date"
    }
  ],
  "columns": [
    {
      "key": "employee_id",
      "label": "Employee number"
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
      "key": "email",
      "label": "Email"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Teachers(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type);return <ResourcePage {...config} title={terms.educatorPlural} importable fields={config.fields as Field[]} actions={row=><WorkspaceLink className="underline" to={"/dashboard/teachers/"+row.id}>Profile</WorkspaceLink>}/>;}
