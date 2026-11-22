import {createContext,useContext} from 'react';
import type {Tutorial} from '@/lib/tutorials';
import type {UserRole} from '@/contexts/AuthContext';

export type TutorialState={tutorialId:number;step:number;userId:number;schoolId:number;role:UserRole}|null;
export type TutorialContextValue={active:TutorialState;start:(tutorial:Tutorial)=>void;close:()=>void};
export const TutorialContext=createContext<TutorialContextValue|undefined>(undefined);

export function useTutorial(){const value=useContext(TutorialContext);if(!value)throw new Error('useTutorial must be used within TutorialProvider');return value;}
