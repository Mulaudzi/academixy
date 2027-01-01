import {useSearchParams} from 'react-router-dom';
import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const config = {
  "title": "Timetable",
  "endpoint": "/timetable",
  "fields": [
    {
      "key": "class_id",
      "label": "Class",
      "required": true,
      "reference": "/classes"
    },
    {
      "key": "subject_id",
      "label": "Subject",
      "required": true,
      "reference": "/subjects"
    },
    {
      "key": "teacher_id",
      "label": "Teacher",
      "required": true,
      "reference": "/teachers"
    },
    {
      "key": "day_of_week",
      "label": "Day",
      "required": true,
      "options": [
        "monday",
        "tuesday",
        "wednesday",
        "thursday",
        "friday",
        "saturday",
        "sunday"
      ]
    },
    {
      "key": "start_time",
      "label": "Start time",
      "required": true,
      "type": "time"
    },
    {
      "key": "end_time",
      "label": "End time",
      "required": true,
      "type": "time"
    },
    {
      "key": "room",
      "label": "Room or Online"
    },
    {key:"academic_year",label:"Academic year",type:"number",default:String(new Date().getFullYear()),required:true},
    {key:"term",label:"Period number",type:"number",default:"1",required:true},
    {key:"override_reason",label:"Administrator clash override reason",help:"Leave blank to block clashes. Overrides are logged.",importable:false}
  ],
  "columns": [
    {
      "key": "class_name",
      "label": "Class"
    },
    {
      "key": "subject_name",
      "label": "Subject"
    },
    {
      "key": "teacher_name",
      "label": "Teacher"
    },
    {
      "key": "day_of_week",
      "label": "Day"
    },
    {
      "key": "start_time",
      "label": "Start"
    },
    {
      "key": "end_time",
      "label": "End"
    }
  ]
};
export default function Timetable() {const [params]=useSearchParams();
  const query=new URLSearchParams();
  for(const key of ['class_code','subject_code']){
    const value=params.get(key);
    if(value&&/^[a-z0-9]{13}$/i.test(value))query.set(key,value);
  }
   return <ResourcePage {...config} query={query.toString()} fields={config.fields as Field[]} />; }
