import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { schoolTypes } from '@/lib/schoolProfile';
const config = {
  "title": "Schools",
  "endpoint": "/schools",



  "fields": [
    {
      "key": "name",
      "label": "Name",
      "required": true
    },
    {
      "key": "school_type",
      "label": "School type",
      "options": [...schoolTypes],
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
