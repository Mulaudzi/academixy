import assert from 'node:assert/strict';
import {parseStructuredSchoolDocument} from '../../src/lib/structuredSchoolDocument.ts';

const sections=parseStructuredSchoolDocument(`
BEGIN ACADEMIXY STUDENTS CSV
first_name,last_name,date_of_birth
Ada,Lovelace,2010-12-10
END ACADEMIXY STUDENTS CSV
BEGIN ACADEMIXY CLASSES CSV
name,grade
Alpha,1
END ACADEMIXY CLASSES CSV
`);
assert.equal(sections.size,2);
assert.match(sections.get('students'),/Ada,Lovelace/);
assert.match(sections.get('classes'),/Alpha,1/);
assert.throws(()=>parseStructuredSchoolDocument(`
BEGIN ACADEMIXY STUDENTS CSV
first_name,last_name
One,Student
END ACADEMIXY STUDENTS CSV
BEGIN ACADEMIXY STUDENTS CSV
first_name,last_name
Two,Students
END ACADEMIXY STUDENTS CSV
`),/more than one students section/);
assert.throws(()=>parseStructuredSchoolDocument('unstructured school document'),/No supported Academixy CSV sections/);
console.log('structured school document parser: PASS');
