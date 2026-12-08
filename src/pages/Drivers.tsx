import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { WorkspaceLink } from '@/components/auth/WorkspaceLink';
const config = {
  "title": "Drivers",
  "endpoint": "/drivers",
  "fields": [
    {
      "key": "user_id",
      "label": "User account",
      "reference": "/users",
      "required": true,
      "createOnly": true,
      "importable": false
    },
    {
      "key": "first_name",
      "label": "First name",
      "required": true,
      "importOnly": true
    },
    {
      "key": "last_name",
      "label": "Last name",
      "required": true,
      "importOnly": true
    },
    {
      "key": "email",
      "label": "Email",
      "type": "email",
      "required": true,
      "importOnly": true
    },
    {
      "key": "phone",
      "label": "Phone",
      "importOnly": true
    },
    {
      "key": "license_number",
      "label": "Licence number",
      "required": true
    },
    {
      "key": "license_expiry_date",
      "label": "Licence expiry",
      "type": "date",
      "required": true
    },
    {
      "key": "license_class",
      "label": "Licence class",
      "default": "C"
    },
    {
      "key": "emergency_contact_name",
      "label": "Emergency contact",
      "required": true
    },
    {
      "key": "emergency_contact_phone",
      "label": "Emergency phone",
      "required": true
    },
    {
      "key": "employment_date",
      "label": "Employment date",
      "type": "date"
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
      "key": "license_number",
      "label": "Licence"
    },
    {
      "key": "license_expiry_date",
      "label": "Expiry"
    },
    {
      "key": "employment_status",
      "label": "Status"
    }
  ]
};
export default function Drivers(){return <ResourcePage {...config} importable fields={config.fields as Field[]} actions={row=><WorkspaceLink className="underline" to={"/dashboard/drivers/"+row.id}>Profile</WorkspaceLink>}/>;}
