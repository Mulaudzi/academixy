import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Schools",
  "endpoint": "/schools",
  "createRoles": [
    "master",
    "developer"
  ],
  "editRoles": [
    "master",
    "developer"
  ],
  "deleteRoles": [
    "developer"
  ],
  "fields": [
    {
      "key": "name",
      "label": "Name",
      "required": true
    },
    {
      "key": "email",
      "label": "Email",
      "type": "email",
      "required": true
    },
    {
      "key": "phone",
      "label": "Phone",
      "required": true
    },
    {
      "key": "address",
      "label": "Address",
      "required": true
    },
    {
      "key": "city",
      "label": "City",
      "required": true
    },
    {
      "key": "state",
      "label": "Province",
      "required": true
    },
    {
      "key": "country",
      "label": "Country",
      "required": true,
      "default": "South Africa"
    },
    {
      "key": "postal_code",
      "label": "Postal code",
      "required": true
    }
  ],
  "columns": [
    {
      "key": "name",
      "label": "Name"
    },
    {
      "key": "city",
      "label": "City"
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
export default function Schools() { return <ResourcePage {...config} fields={config.fields as Field[]} />; }
