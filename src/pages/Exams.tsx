import {useSearchParams} from 'react-router-dom';
import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { ExamMarks } from '@/components/core/ExamMarks';
import { useAuth } from '@/contexts/AuthContext';
import { schoolTerminology } from '@/lib/schoolProfile';
const config={
  "title": "Exams",
  "endpoint": "/exams",


  "fields": [
    {
      "key": "name",
      "label": "Name",
      "required": true
    },
    {
      "key": "exam_type",
      "label": "Type",
      "options": [
        "class_test",
        "mid_term",
        "final",
        "practical",
        "assignment"
      ],
      "required": true
    },
    {
      "key": "subject_id",
      "label": "Subject",
      "reference": "/subjects",
      "required": true
    },
    {
      "key": "class_id",
      "label": "Class",
      "reference": "/classes",
      "required": true
    },
    {
      "key": "date",
      "label": "Date",
      "type": "date",
      "required": true
    },
    {
      "key": "start_time",
      "label": "Start",
      "type": "time"
    },
    {
      "key": "end_time",
      "label": "End",
      "type": "time"
    },
    {
      "key": "total_marks",
      "label": "Total marks",
      "type": "number",
      "required": true,
      "default": "100"
    },
    {
      "key": "passing_marks",
      "label": "Passing marks",
      "type": "number"
    },
    {
      "key": "term",
      "label": "Term",
      "type": "number",
      "default": "1"
    }
  ],
  "columns": [
    {
      "key": "name",
      "label": "Name"
    },
    {
      "key": "subject_name",
      "label": "Subject"
    },
    {
      "key": "class_name",
      "label": "Class"
    },
    {
      "key": "date",
      "label": "Date"
    },
    {
      "key": "total_marks",
      "label": "Marks"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Exams(){const [params]=useSearchParams();
  const query=new URLSearchParams();
  for(const key of ['class_code','subject_code']){
    const value=params.get(key);
    if(value&&/^[a-z0-9]{13}$/i.test(value))query.set(key,value);
  }
  const{user}=useAuth(),terms=schoolTerminology(user?.school_type);const fields=config.fields.map(field=>({...field,label:field.key==='subject_id'?terms.subjectSingular:field.key==='class_id'?terms.classSingular:field.label}));const columns=config.columns.map(column=>({...column,label:column.key==='subject_name'?terms.subjectSingular:column.key==='class_name'?terms.classSingular:column.label}));return <ResourcePage {...config} query={query.toString()} title={terms.assessmentPlural} fields={fields as Field[]} columns={columns} actions={(row,reload)=>["admin","master","developer","owner","teacher"].includes(user?.role??"")?<ExamMarks exam={row} reload={reload}/>:null}/>;}
