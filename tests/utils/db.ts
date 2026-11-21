import { spawnSync } from 'node:child_process';
export interface QueryResult { success: true; data: Record<string, unknown>[]; timestamp: Date; }
export async function executeDbQuery(query: string, params: unknown[] = []): Promise<QueryResult> {
  if(process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw new Error('Isolated database verification required');
  const result=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});
  if(result.status!==0) throw new Error('Actual MariaDB readback failed; no simulated result is available');
  const data=JSON.parse(result.stdout);if(!data.success||!Array.isArray(data.data))throw new Error('Invalid database readback');
  return {...data,timestamp:new Date()};
}
function identifier(value:string){if(!/^[a-z_][a-z0-9_]*$/.test(value))throw new Error('Invalid SQL identifier');return '`'+value+'`';}
function where(criteria:Record<string,unknown>){const keys=Object.keys(criteria);return {clause:keys.length?' WHERE '+keys.map(k=>identifier(k)+(criteria[k]===null?' IS NULL':'=?')).join(' AND '):'',params:keys.filter(k=>criteria[k]!==null).map(k=>criteria[k])};}
export async function getRecord(table:string,criteria:Record<string,unknown>){const w=where(criteria);const result=await executeDbQuery('SELECT * FROM '+identifier(table)+w.clause+' LIMIT 1',w.params);return result.data[0]??null;}
export async function recordExists(table:string,criteria:Record<string,unknown>){return (await getRecord(table,criteria))!==null;}
export async function countRecords(table:string,criteria:Record<string,unknown>={}){const w=where(criteria);return Number((await executeDbQuery('SELECT COUNT(*) AS count FROM '+identifier(table)+w.clause,w.params)).data[0].count);}
export async function checkForOrphanedRecords(table:string,key:string,referenced:string){return (await executeDbQuery('SELECT * FROM '+identifier(table)+' WHERE '+identifier(key)+' IS NOT NULL AND '+identifier(key)+' NOT IN (SELECT id FROM '+identifier(referenced)+')')).data;}
export async function verifyForeignKeyIntegrity(table:string,key:string,referenced:string,id:unknown){return await recordExists(table,{[key]:id})&&await recordExists(referenced,{id});}
export async function verifyTenantIsolation(table:string,schoolId:number,other?:number){const own=await recordExists(table,{school_id:schoolId});return other===undefined?own:own&&!(await recordExists(table,{school_id:other}));}
export async function deleteTestRecords():Promise<never>{throw new Error('Cleanup requires an authorized HTTP action; this database bridge is read-only');}
