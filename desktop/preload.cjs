const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktop',{
  send:(action,value)=>ipcRenderer.invoke('settings',action,value),
  listen:callback=>ipcRenderer.on('state',(_e,value)=>callback(value))
});
