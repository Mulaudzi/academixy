import { ResourcePage, type Field } from '@/components/core/ResourcePage';

const fields: Field[] = [
  {key:'title',label:'Title',required:true},
  {key:'category',label:'Category',options:['internal','competition','application','job','workshop','scholarship','volunteer','other'],default:'other',required:true},
  {key:'description',label:'Description',type:'textarea',required:true},
  {key:'eligibility',label:'Eligibility',type:'textarea'},
  {key:'audience_roles',label:'Audience roles',options:['student','parent','teacher','staff','driver','admin','master','owner'],multiple:true,required:true,default:'student,parent,teacher,staff'},
  {key:'opens_at',label:'Opens',type:'date'},
  {key:'closes_at',label:'Closes',type:'date'},
  {key:'application_url',label:'Application URL'},
  {key:'status',label:'Status',options:['draft','published','archived'],default:'draft',required:true},
];

export default function Opportunities(){
  return <ResourcePage
    title="Opportunities"
    endpoint="/opportunities"
    fields={fields}
    columns={[
      {key:'title',label:'Opportunity'},
      {key:'category',label:'Category'},
      {key:'audience_roles',label:'Audience'},
      {key:'closes_at',label:'Closes'},
      {key:'status',label:'Status'},
    ]}
    createRoles={['developer','owner','master','admin']}
    editRoles={['developer','owner','master','admin']}
    deleteRoles={['developer','owner','master','admin']}
  />;
}
