const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('gifFloat',{
 get:()=>ipcRenderer.invoke('get'),mouseIgnoreState:()=>ipcRenderer.invoke('mouse-ignore-state'),onMouseIgnoreState:cb=>ipcRenderer.on('mouse-ignore-state',(_e,v)=>cb(v)),save:v=>ipcRenderer.invoke('save',v),choose:()=>ipcRenderer.invoke('choose'),
 open:v=>ipcRenderer.send('open',v),close:id=>ipcRenderer.send('close',id),lock:(id,v)=>ipcRenderer.send('lock',id,v),closeAll:()=>ipcRenderer.send('close-all'),
 minimize:id=>ipcRenderer.send('minimize',id),restore:id=>ipcRenderer.send('restore',id)
});