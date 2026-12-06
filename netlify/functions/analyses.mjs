import {getUser,verifyRequestOrigin} from '@netlify/identity';import {getDatabase} from '@netlify/database';
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
const text=v=>typeof v==='string'&&v.length<=20000;
export function validateAnalysis(d){
 if(!plain(d)||Object.keys(d).some(k=>!['project','needs','responses','relations'].includes(k))||!plain(d.project))return false;
 if(Object.keys(d.project).some(k=>!['projectName','productService','owner','customerSegment','revision','reviewDate'].includes(k)||!text(d.project[k])))return false;
 if(!Array.isArray(d.needs)||!Array.isArray(d.responses)||!Array.isArray(d.relations)||d.needs.length>100||d.responses.length>100||d.relations.length!==d.needs.length)return false;
 if(!d.needs.every(n=>plain(n)&&Object.keys(n).every(k=>['name','importance','current','target'].includes(k))&&text(n.name)&&['importance','current','target'].every(k=>Number.isInteger(n[k])&&n[k]>=1&&n[k]<=5)))return false;
 if(!d.responses.every(r=>plain(r)&&Object.keys(r).every(k=>['name','direction','target'].includes(k))&&text(r.name)&&text(r.target)&&['up','down','target'].includes(r.direction)))return false;
 return d.relations.every(row=>Array.isArray(row)&&row.length===d.responses.length&&row.every(v=>[0,1,3,9].includes(v)));
}
export const createHandler = ({getUser, getDatabase, verifyRequestOrigin}) => async request => {
 const user = await getUser();
 if (request.method === 'GET') {
  if (!user) return new Response('Please sign in', {status:401});
  const db = getDatabase();
  const admin = !!user.roles?.includes('admin');
  const rows = admin ? await db.sql`SELECT id,owner_email,data,created_at FROM analyses ORDER BY id DESC` : await db.sql`SELECT id,owner_email,data,created_at FROM analyses WHERE owner_id=${user.id} ORDER BY id DESC`;
  return Response.json({records:rows,admin}, {headers:{'Cache-Control':'no-store'}});
 }
 if (request.method !== 'POST') return new Response('Method not allowed', {status:405});
 try { verifyRequestOrigin(request); } catch { return new Response('Forbidden', {status:403}); }
 const raw = await request.text();
 if (raw.length > 1000000) return new Response('Too large', {status:413});
 let body; try { body = JSON.parse(raw); } catch { return new Response('Invalid JSON', {status:400}); }
 const snapshot = body && Object.keys(body).every(k => ['data','session','revision'].includes(k)) && typeof body.session === 'string' && /^[a-f0-9]{64}$/.test(body.session) && Number.isSafeInteger(body.revision) && body.revision > 0;
 const data = snapshot ? body.data : body;
 if (!validateAnalysis(data)) return new Response('Invalid analysis', {status:400});
 if (!snapshot && (!user || !user.email)) return new Response('Please sign in', {status:401});
 const db = getDatabase();
 if (snapshot) {
  const {createHash} = await import('node:crypto');
  const key = createHash('sha256').update(body.session).digest('hex');
  await db.sql`INSERT INTO analyses(owner_id,owner_email,data,session_key,revision) VALUES(${user?.id ?? null},${user?.email ?? null},${JSON.stringify(data)}::jsonb,${key},${body.revision}) ON CONFLICT (session_key) DO UPDATE SET data=EXCLUDED.data,revision=EXCLUDED.revision WHERE analyses.revision < EXCLUDED.revision AND analyses.owner_id IS NOT DISTINCT FROM EXCLUDED.owner_id`;
 } else {
  await db.sql`INSERT INTO analyses(owner_id,owner_email,data) VALUES(${user.id},${user.email},${JSON.stringify(data)}::jsonb)`;
 }
 return Response.json({saved:true}, {headers:{'Cache-Control':'no-store'}});
};
export default createHandler({getUser, getDatabase, verifyRequestOrigin});
