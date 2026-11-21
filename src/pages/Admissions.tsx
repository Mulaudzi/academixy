import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { AdmissionActions } from '@/components/core/AdmissionActions';
import { useAuth } from '@/contexts/AuthContext';
import { schoolTerminology } from '@/lib/schoolProfile';
const config={
  "title": "Admissions",
  "endpoint": "/admissions",
  "editRoles": [] as string[],
  "createRoles": ["admin", "master", "developer", "owner"],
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
      "key": "date_of_birth",
      "label": "Date of birth",
      "type": "date",
      "required": true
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
      "key": "grade_applying",
      "label": "Grade applying",
      "required": true
    },
    {
      "key": "parent_name",
      "label": "Parent name",
      "required": true
    },
    {
      "key": "parent_email",
      "label": "Parent email",
      "type": "email"
    },
    {
      "key": "parent_phone",
      "label": "Parent phone",
      "required": true
    },
    {
      "key": "previous_school",
      "label": "Previous school"
    },
    {
      "key": "address",
      "label": "Address"
    }
  ],
  "columns": [
    {
      "key": "application_number",
      "label": "Application"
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
      "key": "grade_applying",
      "label": "Grade"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Admissions(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type),tertiary=user?.school_type==='college'||user?.school_type==='university';const fields=config.fields.map(field=>({...field,label:field.key==='grade_applying'?`${terms.levelLabel} applying`:field.key==='parent_name'?`${terms.guardianSingular} name`:field.key==='parent_email'?`${terms.guardianSingular} email`:field.key==='parent_phone'?`${terms.guardianSingular} phone`:field.key==='previous_school'&&tertiary?'Previous institution':field.label}));const columns=config.columns.map(column=>({...column,label:column.key==='grade_applying'?terms.levelLabel:column.label}));return <ResourcePage {...config} importable fields={fields as Field[]} columns={columns} actions={(row,reload)=><AdmissionActions record={row} reload={reload}/>}/>;}
