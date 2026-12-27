const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('desktop',{
  send:(action,value)=>ipcRenderer.invoke('settings',action,value),
  preview:id=>ipcRenderer.invoke('preview','show',id),
  copy:ticket=>ipcRenderer.invoke('preview','confirm',ticket),
  cancelPreview:()=>ipcRenderer.invoke('preview','cancel'),
  previewRequest:callback=>ipcRenderer.on('preview-request',(_e,id)=>callback(id)),
  listen:callback=>ipcRenderer.on('state',(_e,value)=>callback(value))
});
