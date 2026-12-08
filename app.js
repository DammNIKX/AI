/* DammNIKX Coder: local Ollama coding agent. */
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const conversation = $('#conversation');
const input = $('#promptInput');
const welcome = $('#welcome');
const starterGrid = $('#starterGrid');
const views = {chat:$('#chatView'),projects:$('#projectsView'),review:$('#reviewView')};
const pageNames = {chat:'Coding desk',projects:'Project builder',review:'Code review'};

function escapeHtml(value=''){return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function setView(name){Object.entries(views).forEach(([key,el])=>el.classList.toggle('active',key===name));$$('.nav-item').forEach(el=>el.classList.toggle('active',el.dataset.view===name));$('#pageTitle').textContent=pageNames[name];}
$$('.nav-item').forEach(el=>el.addEventListener('click',()=>setView(el.dataset.view)));
$('#newChat').addEventListener('click',()=>{conversation.replaceChildren();welcome.classList.remove('hidden');starterGrid.classList.remove('hidden');input.value='';setView('chat');input.focus();});
$$('[data-prompt]').forEach(el=>el.addEventListener('click',()=>{setView('chat');input.value=el.dataset.prompt;input.focus();input.setSelectionRange(input.value.length,input.value.length);}));
$('#themeToggle').addEventListener('click',()=>{document.body.classList.toggle('light-theme');localStorage.setItem('dammnix-theme',document.body.classList.contains('light-theme')?'light':'dark');});
if(localStorage.getItem('dammnix-theme')==='light')document.body.classList.add('light-theme');
input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#chatForm').requestSubmit();}});
$('#chatForm').addEventListener('submit',async e=>{e.preventDefault();const text=input.value.trim();if(!text)return;welcome.classList.add('hidden');starterGrid.classList.add('hidden');addUser(text);input.value='';await runAgent(text);});
function addUser(text){const node=document.createElement('div');node.className='message user-message';node.innerHTML=`<p>${escapeHtml(text)}</p>`;conversation.append(node);}
$('#runReview').addEventListener('click',()=>{const code=$('#reviewCode').value.trim();if(!code){$('#reviewResults').hidden=false;$('#reviewResults').innerHTML='<p class="result-item">Paste code above, then run the local coding agent review.</p>';return;}setView('chat');input.value=`Review and improve this code. Find correctness, security, and maintainability problems, explain each concrete finding, and provide fixed files when possible:\n\n\`\`\`\n${code.slice(0,50000)}\n\`\`\``;$('#chatForm').requestSubmit();});

function zipStore(files){const encoder=new TextEncoder();const crcTable=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();const crc32=data=>{let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return(c^0xffffffff)>>>0;};const parts=[];let offset=0;const put16=n=>Uint8Array.of(n&255,n>>>8&255),put32=n=>Uint8Array.of(n&255,n>>>8&255,n>>>16&255,n>>>24&255),join=(...a)=>{const out=new Uint8Array(a.reduce((s,x)=>s+x.length,0));let p=0;for(const x of a){out.set(x,p);p+=x.length;}return out;};const central=[];for(const[path,content]of Object.entries(files)){const name=encoder.encode(path),data=encoder.encode(content),crc=crc32(data);const local=join(put32(0x04034b50),put16(20),put16(0),put16(0),put16(0),put16(0),put32(crc),put32(data.length),put32(data.length),put16(name.length),put16(0),name,data);parts.push(local);central.push(join(put32(0x02014b50),put16(20),put16(20),put16(0),put16(0),put16(0),put16(0),put32(crc),put32(data.length),put32(data.length),put16(name.length),put16(0),put16(0),put16(0),put16(0),put32(0),put32(offset),name));offset+=local.length;}const centralData=join(...central),end=join(put32(0x06054b50),put16(0),put16(0),put16(central.length),put16(central.length),put32(centralData.length),put32(offset),put16(0));return new Blob([...parts,centralData,end],{type:'application/zip'});}
$('#generateProject').addEventListener('click',buildProject);

// Agent layer: requirement extraction, structured code output, independent review and repair.
const DEFAULT_OLLAMA_URL='http://127.0.0.1:11434';
const CODER_SYSTEM=`You are DammNIKX Coder, a senior software engineering agent. You are restricted to coding, debugging, code review, and software project delivery. Work from the user's request and supplied files; do not invent unseen repository details or claim you ran code.

For every task, internally determine the desired outcome, language/runtime, constraints, relevant files, and acceptance checks. Make a concise implementation plan. For debugging, correlate the exact symptom and stack trace with the supplied source, distinguish evidence from hypotheses, identify the most likely root cause, make the smallest sound fix, and add a regression test where practical. For new projects, choose a coherent folder layout, include all necessary source/config/test/docs files, and make the setup and run instructions complete. For edits, preserve unrelated behavior and return complete contents for every changed file.

Return exactly one valid JSON object with keys: summary (string), understanding (string), questions (array of strings), plan (array of strings), files (array of objects {path, content}), tests (array of strings), verification (array of strings), notes (array of strings). Put complete file contents in files; use relative paths only. Do not wrap JSON in Markdown. If information is missing but a sensible safe default exists, state it and proceed. Ask questions only when the missing information blocks a correct implementation. If the user provides no source file, provide focused code in the answer/notes and clearly name the assumed filename. Never claim tests passed unless the user or available execution actually ran them.`;
const REVIEW_SYSTEM=`You are the independent code reviewer and repair engineer for DammNIKX Coder. Review the original requirements and proposed project as a skeptical senior engineer. Check requirement coverage, real correctness, path and import consistency, syntax risks, edge cases, security, tests, and whether claims are supported. Ignore style-only preferences unless they obstruct use. Return exactly one valid JSON object with keys: verdict ("approve" or "repair"), findings (array of concise concrete defects), revised_files (array of {path, content}), revised_summary (string), questions (array of strings). When verdict is repair, return the complete corrected contents of each changed file in revised_files and keep all other work intact. Do not claim code was executed. Do not rewrite sound files.`;
let ollamaBase=localStorage.getItem('dammnikx-ollama-url')||DEFAULT_OLLAMA_URL;
let activeModel=localStorage.getItem('dammnikx-ollama-model')||'qwen2.5-coder:7b';
let availableModels=[];
let attachedFiles=[];
const agentHistory=[];
const modelStatus=$('#modelStatus');
const connectionDot=$('#connectionDot');
const connectionLabel=$('#connectionLabel');
const connectionDetail=$('#connectionDetail');
const settingsDialog=$('#settingsDialog');

function setModelStatus(state,label,detail){modelStatus.dataset.state=state;connectionLabel.textContent=label;connectionDetail.textContent=detail;connectionDot.classList.toggle('disconnected',state!=='connected');$('#activeModelName').textContent=activeModel;}
function openModelSettings(){ $('#ollamaUrl').value=ollamaBase; settingsDialog.showModal(); }
function requireLocalOllama(){const parsed=new URL(ollamaBase);if(!['127.0.0.1','localhost','[::1]'].includes(parsed.hostname))throw new Error('For privacy, DammNIKX Coder connects only to Ollama running on this device (localhost).');return parsed.origin;}
modelStatus.addEventListener('click',openModelSettings);
$('#modelPicker').addEventListener('click',openModelSettings);
$('#connectModel').addEventListener('click',()=>refreshModels(true));
$('#projectFiles').addEventListener('change',async e=>{attachedFiles=[];const chosen=[...e.target.files].slice(0,30);let total=0;for(const file of chosen){if(file.size>200000)continue;try{let content=await file.text();if(total+content.length>100000)content=content.slice(0,Math.max(0,100000-total));if(!content)continue;attachedFiles.push({name:file.webkitRelativePath||file.name,content});total+=content.length;}catch{}}$('#attachmentCount').textContent=attachedFiles.length?`${attachedFiles.length} file${attachedFiles.length===1?'':'s'} attached`:'';});
$('#ollamaModel').addEventListener('change',()=>{activeModel=$('#ollamaModel').value;localStorage.setItem('dammnikx-ollama-model',activeModel);$('#activeModelName').textContent=activeModel;});
async function refreshModels(showMessage=false){
  ollamaBase=$('#ollamaUrl').value.trim().replace(/\/+$/,'')||DEFAULT_OLLAMA_URL;
  localStorage.setItem('dammnikx-ollama-url',ollamaBase);
  const status=$('#settingsStatus');status.textContent='Connecting to local Ollama…';
  try{requireLocalOllama();const response=await fetch(`${ollamaBase}/api/tags`,{headers:{Accept:'application/json'}});if(!response.ok)throw new Error(response.status===403?'Ollama blocked this website origin. Follow the one-time setup in README.md.':`Ollama returned HTTP ${response.status}.`);const data=await response.json();availableModels=(data.models||[]).map(m=>m.name);if(!availableModels.length)throw new Error('Ollama is running, but no models are installed.');const select=$('#ollamaModel');const preferred=availableModels.includes(activeModel)?activeModel:availableModels.find(n=>n.toLowerCase().includes('coder'))||availableModels.find(n=>n.toLowerCase().includes('qwen'))||availableModels[0];activeModel=preferred;select.replaceChildren(...availableModels.map(name=>{const option=document.createElement('option');option.value=name;option.textContent=name;return option;}));select.value=activeModel;localStorage.setItem('dammnikx-ollama-model',activeModel);$('#activeModelName').textContent=activeModel;setModelStatus('connected','Local model ready',`${activeModel} · private on this device`);status.textContent=`Connected · ${availableModels.length} local model${availableModels.length===1?'':'s'} detected.`;return true;}catch(error){const message=error.name==='TypeError'?'Cannot reach Ollama. Start Ollama, then check the address and allowed site origin.':error.message;setModelStatus('disconnected','Model not connected','Open setup to connect Ollama');status.textContent=message+(message.includes('origin')?'':` Setup: allow origin https://dammnikx.github.io in OLLAMA_ORIGINS and restart Ollama.`);if(showMessage)status.scrollIntoView({block:'nearest'});return false;}
}

async function callLocalModel(messages,{onChunk=()=>{},format='json'}={}){
  requireLocalOllama();
  const response=await fetch(`${ollamaBase}/api/chat`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:activeModel,messages,stream:true,format,keep_alive:'10m',options:{temperature:0.15,top_p:0.9,num_ctx:8192,num_predict:8192}})});
  if(!response.ok){let detail='';try{detail=(await response.text()).slice(0,700);}catch{}if(response.status===403)throw new Error('Ollama rejected the website origin. Run the one-time OLLAMA_ORIGINS setup in README.md, then restart Ollama.');throw new Error(`Ollama request failed (HTTP ${response.status}). ${detail}`);}
  if(!response.body)throw new Error('Ollama returned no response stream.');
  const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='',output='';
  const acceptLine=line=>{if(!line.trim())return;const part=JSON.parse(line);if(part.error)throw new Error(part.error);const token=part.message?.content||'';if(token){output+=token;onChunk(token);} };
  while(true){const {value,done}=await reader.read();buffer+=decoder.decode(value||new Uint8Array(),{stream:!done});let newline;while((newline=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);acceptLine(line);}if(done)break;}
  if(buffer.trim())acceptLine(buffer);return output;
}

function parseAgentJson(raw){const text=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');try{return JSON.parse(text);}catch{const start=text.indexOf('{'),end=text.lastIndexOf('}');if(start>=0&&end>start)try{return JSON.parse(text.slice(start,end+1));}catch{}return null;}}
function safeAgentFiles(files){if(!Array.isArray(files))return[];return files.slice(0,80).filter(f=>f&&typeof f.path==='string'&&typeof f.content==='string').map(f=>({path:f.path.replace(/\\/g,'/').replace(/^\.\//,''),content:f.content})).filter(f=>f.path&&!f.path.startsWith('/')&&!/^[a-z]:/i.test(f.path)&&!f.path.split('/').includes('..')&&f.content.length<=500000);}
function asList(value){return Array.isArray(value)?value.map(v=>String(v)):[];}
function prettyAgentResult(data){const sections=[];if(data.understanding)sections.push(`**Understanding**\n${data.understanding}`);if(asList(data.questions).length)sections.push(`**Questions**\n${asList(data.questions).map(x=>`• ${x}`).join('\n')}`);if(asList(data.plan).length)sections.push(`**Plan**\n${asList(data.plan).map((x,i)=>`${i+1}. ${x}`).join('\n')}`);if(data.summary)sections.push(`**Result**\n${data.summary}`);if(asList(data.tests).length)sections.push(`**Tests to run**\n${asList(data.tests).map(x=>`• ${x}`).join('\n')}`);if(asList(data.verification).length)sections.push(`**Verification**\n${asList(data.verification).map(x=>`• ${x}`).join('\n')}`);if(asList(data.notes).length)sections.push(`**Notes**\n${asList(data.notes).map(x=>`• ${x}`).join('\n')}`);return sections.join('\n\n')||'The model returned an empty result.';}
function safeMarkdown(raw){const chunks=String(raw).split(/(```[^\n]*\n[\s\S]*?```)/g);return chunks.map(chunk=>{const fence=chunk.match(/^```([^\n]*)\n([\s\S]*?)```$/);if(fence)return `<pre><code>${escapeHtml(fence[2])}</code></pre>`;return chunk.split('\n').map(line=>{const escaped=escapeHtml(line);if(/^### /.test(line))return `<h3>${escaped.slice(4)}</h3>`;if(/^##? /.test(line))return `<h3>${escaped.replace(/^##? /,'')}</h3>`;if(/^\s*[•-] /.test(line))return `<p class="md-list">• ${escaped.replace(/^\s*[•-] /,'')}</p>`;if(/^\d+\. /.test(line))return `<p class="md-list">${escaped}</p>`;if(/^\*\*.*\*\*$/.test(line))return `<h3>${escaped.slice(2,-2)}</h3>`;if(!line.trim())return '';return `<p>${escaped.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>')}</p>`;}).join('');}).join('');}
function addAgentResponse(text,files=[],reviewInfo=''){
  const node=document.createElement('div');node.className='message assistant-message';
  const body=document.createElement('div');body.className='answer-body';
  const label=document.createElement('div');label.className='answer-label';label.textContent=`${activeModel.toUpperCase()} · LOCAL CODING AGENT${reviewInfo?' · REVIEWED':''}`;body.append(label);
  const content=document.createElement('div');content.className='agent-markdown';content.innerHTML=safeMarkdown(text);body.append(content);
  if(reviewInfo){const review=document.createElement('div');review.className='review-badge';review.textContent=reviewInfo;body.append(review);}
  if(files.length){const download=document.createElement('button');download.className='primary-button download-files';download.type='button';download.textContent=`↓ Download ${files.length} project file${files.length===1?'':'s'} as ZIP`;download.addEventListener('click',()=>downloadAgentFiles(files));body.append(download);const listing=document.createElement('div');listing.className='generated-file-list';listing.textContent=files.map(f=>f.path).join('  ·  ');body.append(listing);}
  node.innerHTML='<div class="assistant-mark">✳</div>';node.append(body);conversation.append(node);node.scrollIntoView({behavior:'smooth',block:'nearest'});return node;
}
function downloadAgentFiles(files){const safe=Object.fromEntries(files.map(f=>[f.path,f.content]));const blob=zipStore(safe);const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='dammnikx-coder-project.zip';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500);}
function isBuildOrDebug(text,project){return project||/\b(build|create|implement|write|generate|fix|debug|repair|refactor|update|add|remove|change|convert|scaffold|make|code|review|audit)\b/i.test(text)||attachedFiles.length>0;}
function taskContext(text,{project=false,name='',type=''}={}){let context=`TASK MODE: ${project?'Build a complete project':'Coding task'}\nUSER REQUEST:\n${text}`;if(project)context+=`\n\nPROJECT NAME: ${name}\nPREFERRED STACK: ${type}\nREQUIRED PROJECT DOCUMENTS: README with setup/run commands; docs/SOP.md with development, tests, release, and rollback steps; appropriate tests; .gitignore; MIT LICENSE unless user specifies another license.`;if(attachedFiles.length){context+='\n\nEXISTING PROJECT FILES (authoritative source; preserve unrelated content):';for(const file of attachedFiles)context+=`\n\n--- ${file.name} ---\n${file.content}`;}return context;}

async function runAgent(text,{project=false,name='',type='',progressTarget=null}={}){
  const statusNode=progressTarget||document.createElement('div');if(!progressTarget){statusNode.className='agent-progress chat-progress';statusNode.setAttribute('role','status');conversation.append(statusNode);}statusNode.hidden=false;
  const setProgress=message=>{statusNode.textContent=message;statusNode.classList.add('working');};
  try{
    if(!availableModels.length&&!await refreshModels())throw new Error('Connect Ollama first. Open the model selector in the top bar and follow the origin setup instructions.');
    const userContent=taskContext(text,{project,name,type});
    const history=agentHistory.slice(-8);
    setProgress('1/2 · Understanding the request and writing code…');
    let draftRaw='';
    try{draftRaw=await callLocalModel([{role:'system',content:CODER_SYSTEM},...history,{role:'user',content:userContent}],{onChunk:()=>{}});}catch(error){if(error.message.includes('format')||error.message.includes('json'))draftRaw=await callLocalModel([{role:'system',content:CODER_SYSTEM},...history,{role:'user',content:userContent}],{format:undefined,onChunk:()=>{}});else throw error;}
    let draft=parseAgentJson(draftRaw);if(!draft)draft={summary:draftRaw,understanding:'',questions:[],plan:[],files:[],tests:[],verification:[],notes:['Model response was not valid structured JSON; showing its raw text.']};
    let files=safeAgentFiles(draft.files),reviewInfo='';let finalData=draft;
    if(isBuildOrDebug(text,project)){
      setProgress('2/2 · Independent code review and automatic repair…');
      const reviewInput=JSON.stringify({requirements:userContent,proposal:{summary:draft.summary,understanding:draft.understanding,plan:draft.plan,files,tests:draft.tests,verification:draft.verification}});
      let reviewedRaw='';try{reviewedRaw=await callLocalModel([{role:'system',content:REVIEW_SYSTEM},{role:'user',content:reviewInput}],{onChunk:()=>{}});}catch(error){if(error.message.includes('format')||error.message.includes('json'))reviewedRaw=await callLocalModel([{role:'system',content:REVIEW_SYSTEM},{role:'user',content:reviewInput}],{format:undefined,onChunk:()=>{}});else throw error;}
      const review=parseAgentJson(reviewedRaw);if(review?.verdict==='repair'){const repaired=safeAgentFiles(review.revised_files);if(repaired.length){const merged=new Map(files.map(f=>[f.path,f]));for(const file of repaired)merged.set(file.path,file);files=[...merged.values()];finalData={...draft,summary:review.revised_summary||draft.summary,files};reviewInfo=`Self-review repaired ${repaired.length} file${repaired.length===1?'':'s'}; inspect findings below.`;finalData.notes=[...asList(draft.notes),...asList(review.findings).map(f=>`Review fix: ${f}`)];}else reviewInfo=`Reviewer flagged issues: ${asList(review.findings).join('; ')||'review the result carefully'}.`;}else reviewInfo='Independent review found no blocking issues.';
    }
    finalData.files=files;const answer=prettyAgentResult(finalData);
    if(!progressTarget){statusNode.remove();addAgentResponse(answer,files,reviewInfo);agentHistory.push({role:'user',content:userContent},{role:'assistant',content:answer});if(agentHistory.length>12)agentHistory.splice(0,agentHistory.length-12);}else{statusNode.classList.remove('working');statusNode.replaceChildren();const done=document.createElement('strong');done.textContent=files.length?`Complete · ${files.length} files generated and reviewed.`:'The model returned no valid file objects.';statusNode.append(done);const summary=document.createElement('div');summary.className='agent-markdown';summary.innerHTML=safeMarkdown(answer);statusNode.append(summary);if(files.length){const download=document.createElement('button');download.type='button';download.className='primary-button download-files';download.textContent=`↓ Download ${files.length} files as ZIP`;download.addEventListener('click',()=>downloadAgentFiles(files));statusNode.append(download);const list=document.createElement('div');list.className='generated-file-list';list.textContent=files.map(f=>f.path).join('  ·  ');statusNode.append(list);}}
  }catch(error){statusNode.classList.remove('working');statusNode.classList.add('agent-error');statusNode.textContent=error.message;}
}

async function buildProject(){const brief=$('#projectBrief').value.trim();if(!brief){$('#projectProgress').hidden=false;$('#projectProgress').textContent='Describe the project requirements first.';return;}const name=$('#projectName').value.trim().replace(/[^a-z0-9._-]+/gi,'-').replace(/^-+|-+$/g,'').slice(0,48)||'coder-project';const type=$('#projectType').value;const target=$('#projectProgress');target.replaceChildren();target.hidden=false;$('#generateProject').disabled=true;try{await runAgent(`Build this project from the requirements below. Create a complete working implementation, not a scaffold. Include all required assets, configuration, tests, README, SOP, and license. Review every generated file for imports, paths, and consistency.\n\n${brief}`,{project:true,name,type,progressTarget:target});}finally{$('#generateProject').disabled=false;}}

$('#ollamaUrl').value=ollamaBase;
setModelStatus('checking','Checking local model…','Ollama · this device');
refreshModels();
