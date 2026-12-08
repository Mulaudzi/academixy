import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { WorkspaceLink } from '@/components/auth/WorkspaceLink';
const config = {
  "title": "Staff",
  "endpoint": "/staff",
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
      "key": "department",
      "label": "Department"
    },
    {
      "key": "position",
      "label": "Position"
    },
    {
      "key": "hire_date",
      "label": "Hire date",
      "type": "date"
    },
    {
      "key": "address",
      "label": "Address"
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
      "key": "department",
      "label": "Department"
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
export default function Staff(){return <ResourcePage {...config} importable fields={config.fields as Field[]} actions={row=><WorkspaceLink className="underline" to={"/dashboard/staff/"+row.id}>Profile</WorkspaceLink>}/>;}
