import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology} from '@/lib/schoolProfile';
const config = {
  "title": "Classes",
  "endpoint": "/classes",
  "fields": [
    {
      "key": "name",
      "label": "Name",
      "required": true
    },
    {
      "key": "grade",
      "label": "Grade",
      "required": true
    },
    {
      "key": "section",
      "label": "Section"
    },
    {
      "key": "class_teacher_id",
      "label": "Class teacher",
      "importKey": "teacher_code",
      "reference": "/teachers"
    },
    {
      "key": "capacity",
      "label": "Capacity",
      "type": "number",
      "default": "40"
    },
    {
      "key": "academic_year",
      "label": "Academic year",
      "type": "number",
      "default": "2026"
    }
  ],
  "columns": [
    {
      "key": "name",
      "label": "Name"
    },
    {
      "key": "grade",
      "label": "Grade"
    },
    {
      "key": "teacher_name",
      "label": "Class teacher"
    },
    {
      "key": "capacity",
      "label": "Capacity"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Classes(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type),tertiary=user?.school_type==='college'||user?.school_type==='university';const fields=config.fields.map(field=>({...field,label:field.key==='grade'?(tertiary?'Level':'Grade'):field.key==='class_teacher_id'?(tertiary?'Course coordinator':'Class teacher'):field.label}));const columns=config.columns.map(column=>({...column,label:column.key==='grade'?(tertiary?'Level':'Grade'):column.key==='teacher_name'?(tertiary?'Course coordinator':'Class teacher'):column.label}));return <ResourcePage {...config} title={terms.classPlural} importable fields={fields as Field[]} columns={columns}/>;}
