const $=s=>document.querySelector(s),rows=$('#rows'),status=$('#status');let items=[];
const defaults=()=>Array.from({length:10},(_,id)=>({id,name:`가리개 ${id+1}`,src:'',kind:'file',locked:false,open:false,minimized:false,bounds:null}));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const save=async msg=>{await window.gifFloat.save(items);if(msg)status.textContent='설정을 저장했습니다.';};
let editingId=null;
const sourceDialog=$('#sourceDialog'),urlPanel=$('#urlPanel'),sourceUrl=$('#sourceUrl');
function openSourceDialog(id){
 editingId=id;urlPanel.hidden=true;$('#sourceChoices').hidden=false;
 const current=items[id];
 sourceUrl.value=current&&current.kind==='url'?current.src:'https://reactive.fugi.tech/';
 sourceDialog.hidden=false;
}
function closeSourceDialog(){sourceDialog.hidden=true;editingId=null;}
async function chooseImage(){
 const id=editingId;if(id===null)return;
 try{
  const filePath=await window.gifFloat.choose();
  if(filePath){
   const item=items[id];window.gifFloat.close(id);
   item.src=filePath;item.kind='file';item.open=false;item.minimized=false;
   render();await save(false);status.textContent='이미지 파일을 설정했습니다.';
  }
 }catch(error){status.textContent='파일 선택창을 열지 못했습니다: '+error.message;}
 closeSourceDialog();
}
function applySourceUrl(){
 const id=editingId;if(id===null)return;
 try{
  const parsed=new URL(sourceUrl.value.trim());
  if(!['http:','https:'].includes(parsed.protocol))throw new Error('protocol');
  const item=items[id];window.gifFloat.close(id);
  item.src=parsed.href;item.kind='url';item.open=false;item.minimized=false;
  render();save(false);
  status.textContent='URL을 설정했습니다. 사이트의 iframe 정책에 따라 표시가 제한될 수 있습니다.';
  closeSourceDialog();
 }catch{status.textContent='올바른 HTTP 또는 HTTPS 주소를 입력해 주세요.';sourceUrl.focus();}
}
$('#pickImage').onclick=chooseImage;
$('#enterUrl').onclick=()=>{urlPanel.hidden=false;$('#sourceChoices').hidden=true;sourceUrl.focus();sourceUrl.select();};
$('#applyUrl').onclick=applySourceUrl;
$('#backSource').onclick=()=>{urlPanel.hidden=true;$('#sourceChoices').hidden=false;};
$('#cancelSource').onclick=closeSourceDialog;
sourceDialog.addEventListener('click',event=>{if(event.target===sourceDialog)closeSourceDialog();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!sourceDialog.hidden)closeSourceDialog();});

function render(){rows.innerHTML=items.map(x=>`<tr data-id="${x.id}"><td>${x.id+1}</td><td class="name"><input class="nameInput" value="${esc(x.name)}"></td><td><div class="src" title="${esc(x.src)}">${esc(x.src?x.src.split(/[\\/]/).pop():'이미지 미설정')}</div></td><td><button class="open ${x.open?'active':''}">O</button></td><td><button class="lock ${x.locked?'active':''}">T</button></td><td><button class="min ${x.minimized?'minactive':''}">B</button></td><td><button class="image">I</button></td></tr>`).join('');
 rows.querySelectorAll('tr').forEach(tr=>{const id=+tr.dataset.id,x=items[id];
 tr.querySelector('.nameInput').onchange=e=>{x.name=e.target.value.trim()||`가리개 ${id+1}`;save(false);};
 tr.querySelector('.open').onclick=()=>{if(!x.src){status.textContent='먼저 I 버튼으로 이미지를 설정하세요.';return;}x.open=!x.open;if(x.open){x.minimized=false;window.gifFloat.open(x);}else window.gifFloat.close(id);render();save(false);};
 tr.querySelector('.lock').onclick=()=>{x.locked=!x.locked;window.gifFloat.lock(id,x.locked);render();save(false);status.textContent=x.locked?'위치를 고정했습니다.':'위치 고정을 해제했습니다.';};
 tr.querySelector('.min').onclick=()=>{x.minimized=!x.minimized;if(x.minimized)window.gifFloat.minimize(id);else window.gifFloat.restore(id);render();save(false);};
 tr.querySelector('.image').onclick=()=>openSourceDialog(id);
 });}
window.gifFloat.onMouseIgnoreState(v=>{status.textContent=v?'마우스 무시: 켜짐 (Ctrl + Shift + F8로 해제)':'마우스 무시: 꺼짐';});
(async()=>{const s=await window.gifFloat.get();items=defaults();const clickThrough=await window.gifFloat.mouseIgnoreState();if(clickThrough)status.textContent='마우스 무시: 켜짐 (Ctrl + Shift + F8로 해제)';if(Array.isArray(s))s.forEach(v=>{if(Number.isInteger(v.id)&&items[v.id])items[v.id]={...items[v.id],...v,open:false,minimized:false};});render();})();
$('#save').onclick=()=>save(true);
$('#allOpen').onclick=()=>{let n=0;items.forEach(x=>{if(x.src){x.open=true;x.minimized=false;window.gifFloat.open(x);n++;}});render();save(false);status.textContent=n?`${n}개 가리개를 열었습니다.`:'설정된 이미지가 없습니다.';};
$('#allClose').onclick=()=>{window.gifFloat.closeAll();items.forEach(x=>{x.open=false;x.minimized=false;});render();save(false);status.textContent='모든 가리개를 닫았습니다.';};