import { ResourcePage, type Field } from '@/components/core/ResourcePage';
import {useAuth} from '@/contexts/AuthContext';
import {schoolTerminology} from '@/lib/schoolProfile';
const fields: Field[] = [{key:'name',label:'Name',required:true},{key:'code',label:'Code'},{key:'description',label:'Description',type:'textarea'},{key:'credits',label:'Credits',type:'number',default:'1'}];
export default function Subjects(){const{user}=useAuth(),terms=schoolTerminology(user?.school_type);return <ResourcePage title={terms.subjectPlural} endpoint="/subjects" importable fields={fields} columns={[{key:'name',label:'Name'},{key:'code',label:'Code'},{key:'description',label:'Description'}]}/>;}
