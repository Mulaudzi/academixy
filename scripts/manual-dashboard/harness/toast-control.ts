import {useToast as useOriginalToast,toast as originalToast} from '/workspace/src/hooks/use-toast';
import {state} from './runner-control';
const recordingToast:typeof originalToast=(props)=>{state.toasts.push({title:props.title,description:props.description});return originalToast(props);};
export function useToast(){return{...useOriginalToast(),toast:recordingToast};}
