import { ResourcePage, type Field } from '@/components/core/ResourcePage';
const fields: Field[] = [{key:'name',label:'Name',required:true},{key:'code',label:'Code'},{key:'description',label:'Description',type:'textarea'},{key:'credits',label:'Credits',type:'number',default:'1'}];
export default function Subjects(){return <ResourcePage title="Subjects" endpoint="/subjects" importable fields={fields} columns={[{key:'name',label:'Name'},{key:'code',label:'Code'},{key:'description',label:'Description'}]}/>;}
