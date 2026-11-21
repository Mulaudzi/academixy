import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { Link } from 'react-router-dom';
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
export default function Parents(){return <ResourcePage {...config} importable fields={config.fields as Field[]} actions={row=><Link className="underline" to={"/dashboard/parents/"+row.id}>Profile</Link>}/>;}
