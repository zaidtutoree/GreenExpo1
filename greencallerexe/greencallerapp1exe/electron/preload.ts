import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  isElectron: true,

  notifyIncomingCall(caller: { number: string; name?: string }) {
    ipcRenderer.send("incoming-call", caller);
  },

  notifyCallAnswered() {
    ipcRenderer.send("call-answered");
  },

  notifyCallEnded() {
    ipcRenderer.send("call-ended");
  },

  showCallOverlay(caller: { number: string; name?: string }) {
    ipcRenderer.send("show-call-overlay", caller);
  },

  hideCallOverlay() {
    ipcRenderer.send("hide-call-overlay");
  },

  onAnswerCall(callback: () => void) {
    ipcRenderer.on("answer-call", () => callback());
  },

  onDeclineCall(callback: () => void) {
    ipcRenderer.on("decline-call", () => callback());
  },
});
