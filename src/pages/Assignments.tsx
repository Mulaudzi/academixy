import { Link, useSearchParams } from 'react-router-dom';
import { AssignmentActions } from '@/components/core/AssignmentActions';
import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import { useAuth } from '@/contexts/AuthContext';
import { schoolTerminology } from '@/lib/schoolProfile';
const config = {
  "title": "Assignments",
  "endpoint": "/assignments",


  "fields": [
    {
      "key": "title",
      "label": "Title",
      "required": true
    },
    {
      "key": "subject_id",
      "label": "Subject",
      "required": true,
      "reference": "/subjects"
    },
    {
      "key": "class_id",
      "label": "Class",
      "required": true,
      "reference": "/classes"
    },
    {
      "key": "teacher_id",
      "label": "Teacher",
      "required": true,
      "reference": "/teachers"
    },
    {
      "key": "description",
      "label": "Instructions",
      "type": "textarea"
    },
    {
      "key": "rubric",
      "label": "Marking rubric",
      "type": "textarea"
    },
    {
      "key": "due_date",
      "label": "Due date",
      "required": true,
      "type": "date"
    },
    {
      "key": "total_marks",
      "label": "Total marks",
      "type": "number",
      "step": "0.01",
      "default": "50"
    },
    {
      "key": "status",
      "label": "Status",
      "options": [
        "draft",
        "published",
        "closed"
      ],
      "default": "published"
    }
  ],
  "columns": [
    {
      "key": "title",
      "label": "Title"
    },
    {
      "key": "class_name",
      "label": "Class"
    },
    {
      "key": "subject_name",
      "label": "Subject"
    },
    {
      "key": "due_date",
      "label": "Due date"
    },
    {
      "key": "status",
      "label": "Status"
    }
  ]
};
export default function Assignments() {
  const {user}=useAuth();
  const terms=schoolTerminology(user?.school_type);
  const [params]=useSearchParams();
  const classCode=params.get('class_code')??'';
  const subjectCode=params.get('subject_code')??'';
  const subjectFilter=/^[A-Za-z0-9]{13}$/.test(subjectCode)?subjectCode:'';
  const classFilter=/^[a-z0-9-]{1,32}$/i.test(classCode)?classCode:'';
  const fields=config.fields.map(field=>({...field,label:field.key==='subject_id'?terms.subjectSingular:
    field.key==='class_id'?terms.classSingular:field.key==='teacher_id'?terms.educatorSingular:field.label}));
  const columns=config.columns.map(column=>({...column,label:column.key==='subject_name'?
    terms.subjectSingular:column.key==='class_name'?terms.classSingular:column.label}));
  return <ResourcePage {...config} fields={fields as Field[]} columns={columns}
    query={new URLSearchParams({...(classFilter?{class_code:classFilter}:{}),...(subjectFilter?{subject_code:subjectFilter}:{})}).toString()}
    headerExtra={classFilter&&<Link to="/dashboard/assignments" className="text-sm underline">Show all assignments</Link>}
    actions={row=><AssignmentActions assignment={row} />} />;
}
