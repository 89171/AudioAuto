import { contextBridge, ipcRenderer } from 'electron'
import type { API } from './shared/api'

const subscribe = <T>(channel: string, fn: (value: T) => void) => {
  const callback = (_event: Electron.IpcRendererEvent, value: T) => fn(value)
  ipcRenderer.on(channel, callback)
  return () => ipcRenderer.removeListener(channel, callback)
}
const api: API = {
  info: () => ipcRenderer.invoke('app:info'),
  state: () => ipcRenderer.invoke('state:get'),
  observe: (fn) => subscribe('state:changed', fn),
  stopRequested: (fn) => subscribe('capture:stop-renderer', fn),
  navigateRequested: (fn) => subscribe('app:navigate', fn),
  save: (settings, keys) => ipcRenderer.invoke('settings:save', settings, keys),
  selectRecognitionLanguage: (language) => ipcRenderer.invoke('model:language', language),
  prepareModel: (id) => ipcRenderer.invoke('model:prepare', id),
  testTranslation: (settings, provider, keys, appleSource) => ipcRenderer.invoke('translation:test', settings, provider, keys, appleSource),
  openAppleTranslationSettings: () => ipcRenderer.invoke('translation:open-apple-settings'),
  preparing: (recordMeeting) => ipcRenderer.invoke('capture:preparing', recordMeeting),
  captureReady: () => ipcRenderer.invoke('capture:ready'),
  captureFailed: (message, issue) => ipcRenderer.invoke('capture:failed', message, issue),
  audio: (pcm, level) => ipcRenderer.send('capture:audio', pcm, level),
  stop: () => ipcRenderer.invoke('capture:stop'),
  overlay: (open) => ipcRenderer.invoke('overlay:set', open),
  demo: (enabled) => ipcRenderer.invoke('session:demo', enabled),
  clear: () => ipcRenderer.invoke('session:clear'),
  export: (format) => ipcRenderer.invoke('session:export', format),
  historyList: (query) => ipcRenderer.invoke('history:list', query),
  historyRead: (id) => ipcRenderer.invoke('history:read', id),
  historySaveLive: () => ipcRenderer.invoke('history:save-live'),
  historySaveFile: (title, lines) => ipcRenderer.invoke('history:save-file', title, lines),
  historyRename: (id, title) => ipcRenderer.invoke('history:rename', id, title),
  historyEdit: (id, lineId, edit) => ipcRenderer.invoke('history:edit', id, lineId, edit),
  historyTrash: (id) => ipcRenderer.invoke('history:trash', id),
  historyOpenAudio: (id) => ipcRenderer.invoke('history:open-audio', id),
  historyExport: (id, format) => ipcRenderer.invoke('history:export', id, format),
  update: (action) => ipcRenderer.invoke('update:action', action),
  audioSettings: (source) => ipcRenderer.invoke('audio:settings', source),
  fileBegin: (id) => ipcRenderer.invoke('file:begin', id),
  fileChunk: (id, pcm) => ipcRenderer.invoke('file:chunk', id, pcm),
  fileEnd: (id) => ipcRenderer.invoke('file:end', id),
  fileCopy: (text) => ipcRenderer.invoke('file:copy', text),
  fileExport: (name, text) => ipcRenderer.invoke('file:export', name, text)
}
contextBridge.exposeInMainWorld('autotext', api)
