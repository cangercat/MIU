const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('readInput',{
  info:()=>ipcRenderer.invoke('input-info'),
  chunk:offset=>ipcRenderer.invoke('input-chunk',offset),
  progress:n=>ipcRenderer.send('input-progress',n)
});
