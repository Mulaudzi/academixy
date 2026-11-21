import assert from 'node:assert/strict';
import {joinPdfTextItems} from '../../src/lib/pdfText.ts';
import {schoolDocumentProposals} from '../../src/lib/schoolDocumentProposals.ts';

const text=joinPdfTextItems([
  {str:'School name: Cedar Combined School',hasEOL:true},
  {str:'Registration number: EMIS-12345',hasEOL:true},
  {str:'Principal: Dr N. Dlamini',hasEOL:true},
  {str:'Email: office@cedar.example',hasEOL:true},
  {str:'Phone: +27 11 555 0123',hasEOL:true},
  {str:'Website: https://cedar.example',hasEOL:true},
  {str:'Physical address: 10 Learning Road',hasEOL:true},
  {str:'City: Johannesburg',hasEOL:true},
  {str:'Province: Gauteng',hasEOL:true},
  {str:'Postal code: 2001',hasEOL:true},
  {str:'Established: 1998',hasEOL:true},
  {str:'Learner count: 640',hasEOL:true},
  {str:'Primary and secondary education',hasEOL:true},
]);
assert.match(text,/School name.*\nRegistration number/);
const proposals=Object.fromEntries(schoolDocumentProposals(text).map(item=>[item.field,item.value]));
assert.deepEqual(proposals,{
  name:'Cedar Combined School',registration_number:'EMIS-12345',principal_name:'Dr N. Dlamini',
  email:'office@cedar.example',phone:'+27 11 555 0123',website:'https://cedar.example',
  address:'10 Learning Road',city:'Johannesburg',province:'Gauteng',postal_code:'2001',
  year_founded:'1998',student_count:'501-1000',school_type:'combined',
});
assert.equal(joinPdfTextItems([{str:'One'},{str:'Two',hasEOL:true},{str:'Three'}]),'One Two\nThree');
console.log('school PDF text and proposal extraction: PASS');
