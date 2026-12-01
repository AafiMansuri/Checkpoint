import { contextBridge, ipcRenderer } from 'electron'
import type { AppState, CheckpointApi } from '../shared/types'

const call = (ch: string) => (...args: unknown[]) => ipcRenderer.invoke(ch, ...args)

const api: CheckpointApi = {
  getState: call('getState') as CheckpointApi['getState'],
  onState(cb) {
    const fn = (_e: unknown, s: AppState) => cb(s)
    ipcRenderer.on('state', fn)
    return () => ipcRenderer.removeListener('state', fn)
  },
  setApiKey: call('setApiKey') as CheckpointApi['setApiKey'],
  removeApiKey: call('removeApiKey') as CheckpointApi['removeApiKey'],
  setProfile: call('setProfile') as CheckpointApi['setProfile'],
  syncLibrary: call('syncLibrary') as CheckpointApi['syncLibrary'],
  finishOnboarding: call('finishOnboarding') as CheckpointApi['finishOnboarding'],
  updateSettings: call('updateSettings') as CheckpointApi['updateSettings'],
  getLibrary: call('getLibrary') as CheckpointApi['getLibrary'],
  suggest: call('suggest') as CheckpointApi['suggest'],
  setHidden: call('setHidden') as CheckpointApi['setHidden'],
  addPlan: call('addPlan') as CheckpointApi['addPlan'],
  removePlan: call('removePlan') as CheckpointApi['removePlan'],
  installGame: call('installGame') as CheckpointApi['installGame'],
  pickExe: call('pickExe') as CheckpointApi['pickExe'],
  listRunningApps: call('listRunningApps') as CheckpointApi['listRunningApps'],
  scanLaunchers: call('scanLaunchers') as CheckpointApi['scanLaunchers'],
  pickArt: call('pickArt') as CheckpointApi['pickArt'],
  saveCustomGame: call('saveCustomGame') as CheckpointApi['saveCustomGame'],
  importCustomGames: call('importCustomGames') as CheckpointApi['importCustomGames'],
  removeCustomGame: call('removeCustomGame') as CheckpointApi['removeCustomGame'],
  launchGame: call('launchGame') as CheckpointApi['launchGame'],
  requestExtension: call('requestExtension') as CheckpointApi['requestExtension'],
  getHistory: call('getHistory') as CheckpointApi['getHistory'],
  exportEvents: call('exportEvents') as CheckpointApi['exportEvents'],
  clearEvents: call('clearEvents') as CheckpointApi['clearEvents'],
  submitFeedback: call('submitFeedback') as CheckpointApi['submitFeedback'],
  simulateStart: call('simulateStart') as CheckpointApi['simulateStart'],
  simulateStop: call('simulateStop') as CheckpointApi['simulateStop'],
  resetAllData: call('resetAllData') as CheckpointApi['resetAllData'],
  openExternal: call('openExternal') as CheckpointApi['openExternal']
}

contextBridge.exposeInMainWorld('checkpoint', api)
