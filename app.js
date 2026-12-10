const $=id=>document.getElementById(id);
const STORAGE_KEY="mrGeeMathNotesV1";
let notes=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");
let deferredInstall=null;
const dialog=$("noteDialog");
function save(){localStorage.setItem(STORAGE_KEY,JSON.stringify(notes));render()}
function escapeHtml(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function render(){
 const grade=$("gradeFilter").value,path=$("pathFilter").value,q=$("searchInput").value.toLowerCase();
 const filtered=notes.filter(n=>(grade==="all"||n.grade===grade)&&(path==="all"||n.pathway===path)&&[n.title,n.summary,n.grade,n.pathway].join(" ").toLowerCase().includes(q));
 $("notesGrid").innerHTML=filtered.length?filtered.map(n=>`<article class="note-card">
 <div class="meta">${escapeHtml(n.grade)} · ${escapeHtml(n.pathway)}</div><h3>${escapeHtml(n.title)}</h3><p>${escapeHtml(n.summary||"No summary added yet.")}</p>
 <div class="card-actions"><button class="outline" data-edit="${n.id}">Edit</button><button class="outline" data-print="${n.id}">Print / PDF</button><button class="outline" data-delete="${n.id}">Delete</button></div></article>`).join(""):`<div class="empty"><strong>No notes found yet.</strong><br>Create your first mathematics summary note.</div>`;
}
function resetForm(){ $("noteForm").reset();$("noteId").value="";$("dialogTitle").textContent="Create summary note"}
function openEditor(note){
 resetForm();
 if(note){$("dialogTitle").textContent="Edit summary note";$("noteId").value=note.id;["grade","pathway","title","summary","formulas","example","practice"].forEach(k=>$(k).value=note[k]||"")}
 dialog.showModal();
}
$("newNoteBtn").addEventListener("click",()=>openEditor());
$("closeDialog").addEventListener("click",()=>dialog.close());
$("cancelBtn").addEventListener("click",()=>dialog.close());
$("noteForm").addEventListener("submit",e=>{
 e.preventDefault();
 const id=$("noteId").value||String(Date.now());
 const n={id,...Object.fromEntries(["grade","pathway","title","summary","formulas","example","practice"].map(k=>[k,$(k).value.trim()]))};
 const i=notes.findIndex(x=>x.id===id);if(i>=0)notes[i]=n;else notes.unshift(n);
 save();dialog.close();
});
["gradeFilter","pathFilter","searchInput"].forEach(id=>$(id).addEventListener("input",render));
$("notesGrid").addEventListener("click",e=>{
 const edit=e.target.dataset.edit,del=e.target.dataset.delete,print=e.target.dataset.print;
 if(edit){openEditor(notes.find(n=>n.id===edit))}
 if(del&&confirm("Delete this note from this device?")){notes=notes.filter(n=>n.id!==del);save()}
 if(print){const n=notes.find(x=>x.id===print);const w=window.open("","_blank");if(!w){alert("Please allow pop-ups to print this note.");return}
 w.document.write(`<html><head><title>${escapeHtml(n.title)}</title><style>body{font:16px Arial;max-width:800px;margin:40px auto;line-height:1.5}h1{color:#102c50}h2{font-size:18px;margin-top:24px}pre{white-space:pre-wrap;font:inherit}</style></head><body><h1>${escapeHtml(n.title)}</h1><p>${escapeHtml(n.grade)} · ${escapeHtml(n.pathway)}</p><h2>Summary</h2><pre>${escapeHtml(n.summary)}</pre><h2>Important formulas</h2><pre>${escapeHtml(n.formulas)}</pre><h2>Worked example and solution</h2><pre>${escapeHtml(n.example)}</pre><h2>Practice questions</h2><pre>${escapeHtml(n.practice)}</pre><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close()}
});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;$("installBtn").classList.remove("hidden")});
$("installBtn").addEventListener("click",async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;$("installBtn").classList.add("hidden")});
render();