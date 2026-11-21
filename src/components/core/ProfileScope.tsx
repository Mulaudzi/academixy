import type {ReactNode} from 'react';
import {useParams} from 'react-router-dom';
import {useAuth} from '@/contexts/AuthContext';
import api from '@/lib/api';

export type ProfileSession={id:string;key:string;token:string;role:string};
/** Remount private state synchronously whenever authority or route identity changes. */
export function ProfileScope({children}:{children:(session:ProfileSession)=>ReactNode}){
  const {id}=useParams();const {user,currentSchoolId,currentViewRole,isLoading}=useAuth();const token=api.getToken();
  if(isLoading||!user||!token||!id)return null;
  const key=JSON.stringify([id,user.id,user.role,currentViewRole,currentSchoolId??user.school_id,token]);
  return <>{children({id,key,token,role:user.role})}</>;
}
