// Generates private seed SQL + invite files. Plaintext tokens stay on the host machine.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import {basename} from 'node:path'
const [source,site,customId]=process.argv.slice(2)
if(!source||!site)throw Error('Usage: node scripts/launch.mjs editions/semis-2026.json https://owner.github.io/ffl-zurich/ [edition-id]')
const root=new URL(site)
if(root.protocol!=='https:' || root.search ||root.hash) throw Error('Use the exact HTTPS Pages base URL, without a query or fragment.')
const id=customId||basename(source,'.json')
if(!/^[a-z0-9-]{3,48}$/.test(id))throw Error('Choose a short lowercase edition name, e.g. final-2026.')
const pack=JSON.parse(readFileSync(source,'utf8'))
if(pack.teams.length!==10||pack.questions.at(-1).kind!=='tie')throw Error('Invalid season pack')
const path='.private/'+id
mkdirSync('.private',{recursive:true,mode:0o700})
if(existsSync(path))throw Error('Invites already generated. Reuse the private files or choose a new edition ID.')
mkdirSync(path,{mode:0o700})
const access={},links=[]
for(const t of pack.teams) {
  const token=randomBytes(24).toString('hex')
  access[createHash('sha256').update(token).digest('hex')]=t.id
  links.push(t.name+'\n'+root.href+'#join='+id+'.'+token)
}
const sql=v=>"'"+JSON.stringify(v).replaceAll("'","''")+"'"
const seed='insert into fflz.editions (id,pack,access_hashes) values ('+[id,pack,access].map((x,i)=>i?sql(x):"'"+id+"'").join(',')+');\n'
writeFileSync(path+'/launch.sql',seed,{mode:0o600})
writeFileSync(path+'/invites.txt',links.join('\n\n')+'\n',{mode:0o600})
console.log('Ready in '+path+'. Store the private invitations securely. The 5-day clock starts when the SQL runs.')
