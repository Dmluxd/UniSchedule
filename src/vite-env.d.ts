/// <reference types="vite/client" />

declare module '*.png' {
  const src: string;
  export default src;
}

declare module '*.jpg' {
  const src: string;
  export default src;
}

declare module '*.jpeg' {
  const src: string;
  export default src;
}

declare module '*.svg' {
  const src: string;
  export default src;
}

declare module '*.ico' {
  const src: string;
  export default src;
}

interface DownloadProgress {
  percent: number;
  bytesPerSecond: number;
  transferred: number;
  total: number;
}

interface Window {
  electronAPI?: {
    isElectron: boolean;
    getVersion: () => Promise<string>;
    openExternal: (url: string) => Promise<void>;
    checkForUpdates: () => Promise<{ success: boolean; updateInfo?: any; isDev?: boolean; error?: string; currentVersion?: string }>;
    startDownloadUpdate: () => Promise<{ success: boolean; error?: string; cancelled?: boolean }>;
    pauseDownload?: () => Promise<{ success: boolean }>;
    cancelDownload?: () => Promise<{ success: boolean }>;
    quitAndInstall: () => Promise<void>;
    getAiKeyStatus: () => Promise<{ configured: boolean; secureStorageAvailable: boolean; provider: string; baseUrl: string; model: string }>;
    saveAiSettings: (settings: { provider: string; baseUrl: string; model: string; apiKey: string }) => Promise<{ success: boolean; error?: string }>;
    removeAiKey: () => Promise<{ success: boolean; error?: string }>;
    testAiConnection: () => Promise<{ success: boolean; error?: string; model?: string }>;
    rankAiScenarios: (payload: { scenarios: Array<{ id: string; credits: number; courses: Array<{ code: string; name: string; credits: number; preferred: boolean }> }> }) => Promise<{ success: boolean; rankedScenarioIds?: string[]; model?: string; error?: string }>;
    onDownloadProgress: (callback: (progress: DownloadProgress) => void) => () => void;
    onUpdateDownloaded: (callback: (info: { version?: string; releaseNotes?: string }) => void) => () => void;
    onUpdateCancelled?: (callback: () => void) => () => void;
    onUpdateError: (callback: (error: string) => void) => () => void;
  };
}

