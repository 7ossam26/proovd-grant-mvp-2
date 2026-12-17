// Run from any directory with Node 20+. This only reads local files.
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, join } from 'node:path'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const read = name => readFileSync(resolve(here, name), 'utf8').replaceAll('\r\n', '\n')
const finish = process.argv.includes('--local-complete')
const n2 = n => String(n).padStart(2,'0')
const registry = {
  'Proovd-Developer-Checklist.md':'94990e3ccd20442cb626593e87de7b81d75546e0d287b267039e0043ee05754f',
  'Proovd-Screen-Changes.md':'2e313aea39b68dfe51466c88b651125c020085513bbc06da240c0ad62f4f26b8',
  'Proovd-Terms-of-Service-v10.md':'a2abf1486e07b1a31193db290dab7b99434ed2871f9670b2bbcf35a35d480ef7'
}
const [tasks, screens, terms] = Object.entries(registry).map(([file, digest]) => {
  const content = read('sources/' + file)
  assert.equal(createHash('sha256').update(content).digest('hex'),digest,'Source changed: '+file)
  return content.split('\n')
})
const find = (lines, re) => {
  const found = new Map()
  lines.forEach((line, i) => {
    const match = line.match(re)
    if (!match) return
    const key = match[1] || match[2]
    assert(!found.has(key), 'Duplicate source ID '+key)
    found.set(key, i+1)
  })
  return found
}
const originals = find(tasks,/^\| \*\*([SP]\d\d)\*\*/)
const guide = find(screens,/^### (\w+) · /)
const clauses = find(terms,/^(?:(A?\d+\.\d+) [A-Z]|### (B[1-4])\. )/)
assert.equal(originals.size,39)
for (const [prefix,total] of [['S',20],['P',19]]) {
  for(let i=1;i<=total;i++) assert(originals.has(prefix+n2(i)))
}
assert.deepEqual(['','A','B'].map(prefix=>[...clauses.keys()].filter(x=>x.replace(/[\d.]+/g,'')===prefix).length),[118,13,4])
function linesFor(id) {
  const first = clauses.get(id)
  assert(first, 'Unknown clause '+id)
  let end = first
  for(let i=first;i<terms.length && !/^(?:---|## |### |A?\d+\.\d+ [A-Z])/.test(terms[i]);i++) {
    if(terms[i].trim()) end=i+1
  }
  return first===end ? String(first) : first+'–'+end
}
const table = (name,pattern) => read(name).split('\n').filter(line=>pattern.test(line))
  .map(line=>line.split('|').slice(1,-1).map(s=>s.trim()))
const progress = table('PROGRESS.md',/^\| V\d\d /)
const checklist = table('DEVELOPER-CHECKLIST.md',/^\| [SP]\d\d /)
const coverage = table('TOS-V10-COVERAGE.md',/^\| (?:A?\d+\.\d+|B\d) /)
const same = (rows,ids,name)=>assert.deepEqual(rows.map(x=>x[0]).sort(),[...ids].sort(),name+' has missing or duplicate rows')
same(progress,Array.from({length:27},(_,i)=>'V'+n2(i)),'Progress')
same(checklist,originals.keys(),'Checklist')
same(coverage,clauses.keys(),'Terms')
for(const [id,range] of coverage) assert.equal(range,linesFor(id),'Wrong paragraph range '+id)
for(const [id,line] of checklist) assert.equal(Number(line),originals.get(id),'Wrong task line '+id)
const prompt = 'Build with the same exact visual identity and feel of the founder invite flow and dashboard this has to share the same vibe 1:1 it should not look different or out of place, keep it similar in terms of how much is said on each page, the layout, the font weights, the visual and interactive design elements'
assert(read('DESIGN-REQUIREMENTS.md').includes(prompt))
const docs = new Set(['START-HERE.md','PROGRESS.md','MASTER-INSTRUCTIONS.md','DESIGN-REQUIREMENTS.md',
  'TOS-V10-COVERAGE.md','DEVELOPER-CHECKLIST.md','FINAL-MANUAL-TEST.md','PRODUCTION-REMAINING.md'])
const groups = readdirSync(here).filter(d=>/^Group-[A-F]-/.test(d)).sort()
assert.equal(groups.length,6)
let count=0, specCount=0, linkCount=0, focusCount=0
const phases=new Set()
for (const [idx,folder] of groups.entries()) {
  const group=String.fromCharCode(65+idx)
  assert(folder.startsWith('Group-'+group+'-'))
  const run=join(folder,'RUN.md')
  assert(read('START-HERE.md').includes(folder+'/RUN.md'),folder+' missing from start index')
  docs.add(run)
  const files=readdirSync(resolve(here,folder)).filter(f=>/^V\d\d-.*\.md$/.test(f)).sort()
  assert.equal(files.length,[9,5,3,3,5,2][idx],folder)
  for(const file of files) {
    const id='V'+n2(count++)
    const path=join(folder,file)
    const src=read(path)
    docs.add(path)
    phases.add(id)
    assert(file.startsWith(id+'-') && src.startsWith('# '+id+' · '),file)
    assert(read(run).includes(']('+file+')'),file+' missing from group')
    const line=progress.find(row=>row[0]===id)
    assert(line[1]===group && line[2].includes(folder+'/'+file),'Wrong progress reference '+id)
    const header=label=>src.split('\n').find(s=>s.startsWith('**'+label+'**')) || ''
    for(const [label,rows,pos,re] of [['Checklist owner',checklist,3,/\b[SP]\d\d\b/g],['Terms owner',coverage,2,/\b(?:A?\d+\.\d+|B[1-4])\b/g]]) {
      const expected=rows.filter(row=>row[pos]===id).map(row=>row[0])
      assert.deepEqual((header(label).match(re)||[]).sort(),expected.sort(),id+' '+label)
    }
    const reads=header('Read in v10')
    for(const [clause,range,owner] of coverage) {
      if(owner===id) assert(reads.includes(clause+' (L'+range+')'),id+' missing '+clause)
    }
    for(const [,clause,range] of reads.matchAll(/(\S+) \(L([0-9–]+)\)/g)) assert.equal(linesFor(clause),range,id+' clause '+clause)
    const refs=[...header('Screen guide').matchAll(/(\w+) \(L(\d+)\)/g)]
    assert(refs.length,id+' missing guide links')
    for (const [,key,num] of refs) assert.equal(guide.get(key),Number(num),id+' guide '+key)
    const specs=src.split(/^### /m).slice(1)
    for (const spec of specs) assert(spec.includes('> '+prompt),id+' design prompt missing')
    specCount+=specs.length
    assert(src.includes('## Implementation') && src.includes('**'+id+'-1**') && src.includes('**'+id+'-2**') && src.includes('## Handoff'),id+' incomplete')
    if(id==='V18') assert(src.includes(terms[571]),'B3 notice')
    if(id==='V22') assert(src.includes(terms[368]),'Withdrawal wording')
    if(id!=='V26') {
      const focus=src.match(/^npx vitest run (\S+)$/m)?.[1]
      assert(focus,id+' lacks test command')
      if(process.argv.includes('--baseline')) assert(existsSync(resolve(here,'../..',focus)),'Missing suite '+focus)
      focusCount++
    }
    if(process.argv.includes('--baseline')) {
      const anchors=src.split('## Where to start')[1].split('## Implementation')[0]
      for(const row of anchors.split('\n').filter(s=>s.startsWith('- '))) {
        const ref=row.slice(3,-1)
        assert(existsSync(resolve(here,'../..',ref)),'Missing code entry '+ref)
      }
    }
  }
}
for(const row of coverage) assert(phases.has(row[2]),'No phase owner for '+row[0])
for(const row of checklist) assert(phases.has(row[3]),'No phase owner for '+row[0])
for(const file of docs) {
  for(const [,target] of read(file).matchAll(/\]\(([^)#\n]+)(?:#[^)]*)?\)/g)) {
    if(/^https?:/.test(target)) continue
    assert(existsSync(resolve(here,dirname(file),target)),file+' links to missing '+target)
    linkCount++
  }
}
const statuses = new Set(['Pending','In progress','Blocked','Verified'])
function verified(rows,cols) {
  let pass=0
  for(const row of rows) {
    assert.equal(row.length,cols,'Column count '+row[0])
    assert(statuses.has(row.at(-2)),'Status '+row[0])
    if(row.at(-2)==='Verified') {
      assert(!/^(?:[-—]?|TBD|pending|none|n\/a)$/i.test(row.at(-1)),'Missing evidence '+row[0])
      pass++
    }
  }
  return pass
}
const totals=[verified(progress,5),verified(checklist,7),verified(coverage,7)]
console.log('Package verified: 3 source hashes, 6 groups, '+count+' checkpoints, '+specCount+' screen briefs, '+focusCount+' focused test commands, '+linkCount+' internal links.')
console.log('Coverage: 39 tasks, 118 main clauses, 13 Schedule A clauses, B1–B4.')
console.log('Locally verified records: '+totals[0]+'/27 checkpoints, '+totals[1]+'/39 tasks, '+totals[2]+'/135 Terms rows.')
if(finish) {
  // Validate the exact text served by the API as well as the ledger ranges.
  // Do not execute application source or expose the body on a failed assertion.
  const snapshot = read('../../backend/src/pilot/revision10.ts')
  const literal = snapshot.match(/export const terms: string\s*=\s*([\s\S]+?);\s*$/)
  assert(literal, 'Missing revision 10 application snapshot')
  const runtime = JSON.parse(literal[1]).replaceAll('\r\n','\n')
  assert(runtime === terms.join('\n'), 'Application Terms differ from supplied v10')
  console.log('The application snapshot matches the full v10 source.')
  assert.deepEqual(totals,[27,39,135],'Local work or evidence is incomplete')
  for (const f of ['FINAL-REPORT.md','OPERATIONS.md']) assert(read(f).trim().length>0,'Missing '+f)
  console.log('Records populated. Review the underlying evidence. External signoffs remain separate.')
}
