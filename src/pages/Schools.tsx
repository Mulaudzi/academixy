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
import {useSearchParams} from 'react-router-dom'
export default function Schools() {
  const [params]=useSearchParams()
  const id=params.get('group')
  const fields:Field[]=config.fields as Field[]
  if(!id || !/^[1-9][0-9]*$/.test(id)) return <ResourcePage {...config} fields={fields}/>
  return <ResourcePage key={id} {...config} title="Schools" fields={[{key:'school_group_id',label:'School group',reference:'/school-groups',createOnly:true,required:true,default:id,importable:false},...fields]}/>
}
