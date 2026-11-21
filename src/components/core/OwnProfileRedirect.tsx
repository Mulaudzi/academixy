import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api from '@/lib/api';
export function OwnProfileRedirect({type}:{type:string}){
 const[path,setPath]=useState('');const[error,setError]=useState('');
 useEffect(()=>{api.get<{path:string}>('/auth/profile-entity?type='+type).then(r=>setPath(r.data.path)).catch(e=>setError(e.message));},[type]);
 if(path)return <Navigate to={path} replace/>;
 return <div className="p-8" role={error?'alert':'status'}>{error||'Loading your profile…'}</div>;
}
