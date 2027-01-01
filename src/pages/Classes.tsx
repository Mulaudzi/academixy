import { useSearchParams } from 'react-router-dom';
import { DashboardLayout } from '@/components/dashboard/DashboardLayout';
import { AcademicCourses } from '@/components/academics/AcademicCourses';
import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology,usesCourseWorkspace} from '@/lib/schoolProfile';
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
export default function Classes() {
  const {user}=useAuth();
  const [params]=useSearchParams();
  return !usesCourseWorkspace(user) || params.get('directory')==='1'
    ? <ClassDirectory/>
    : <DashboardLayout><AcademicCourses/></DashboardLayout>;
}

function ClassDirectory(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type);const fields=config.fields.map(field=>({...field,label:field.key==='grade'?'Grade':field.key==='class_teacher_id'?'Class teacher':field.label}));const columns=config.columns.map(column=>({...column,label:column.key==='grade'?'Grade':column.key==='teacher_name'?'Class teacher':column.label}));return <ResourcePage {...config} title={terms.classPlural} importable fields={fields as Field[]} columns={columns}/>;}
