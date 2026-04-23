export {};

interface ElectronAPI {
  isElectron: true;
  notifyIncomingCall(caller: { number: string; name?: string }): void;
  notifyCallAnswered(): void;
  notifyCallEnded(): void;
  showCallOverlay(caller: { number: string; name?: string }): void;
  hideCallOverlay(): void;
  onAnswerCall(callback: () => void): void;
  onDeclineCall(callback: () => void): void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
