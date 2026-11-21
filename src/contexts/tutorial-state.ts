import {createContext,useContext} from 'react';
import type {Tutorial} from '@/lib/tutorials';

export type TutorialState={tutorialId:number;step:number}|null;
export type TutorialContextValue={active:TutorialState;start:(tutorial:Tutorial)=>void;close:()=>void};
export const TutorialContext=createContext<TutorialContextValue|undefined>(undefined);

export function useTutorial(){const value=useContext(TutorialContext);if(!value)throw new Error('useTutorial must be used within TutorialProvider');return value;}
