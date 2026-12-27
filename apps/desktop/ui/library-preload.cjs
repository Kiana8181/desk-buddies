// What the library's page may do. main.js checks every request again.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('library', {
  state: () => ipcRenderer.invoke('library:state'),
  onState: (callback) => ipcRenderer.on('library:state', (_e, state) => callback(state)),
  do: (action, id) => ipcRenderer.invoke('library:do', action, id),
  window: (action) => ipcRenderer.invoke('library:window', action),
});
