'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deepDebtDisplay', {
  setWindowMode(mode) {
    if (['windowed', 'borderless', 'fullscreen'].includes(mode)) {
      ipcRenderer.send('deep-debt:set-window-mode', mode);
    }
  },
  setResolution(width, height) {
    if (Number.isInteger(width) && Number.isInteger(height)) {
      ipcRenderer.send('deep-debt:set-resolution', { width, height });
    }
  }
});
