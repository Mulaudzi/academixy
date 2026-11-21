import {useState} from 'react';
import {PdfOnboardingReview} from '../../src/components/settings/PdfOnboardingReview';

export function PdfProfileHarness(){
  const[applied,setApplied]=useState<Record<string,string>>({});
  return <main><PdfOnboardingReview onApply={setApplied}/><pre data-testid="applied">{JSON.stringify(applied)}</pre></main>;
}
