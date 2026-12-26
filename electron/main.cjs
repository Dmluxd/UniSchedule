const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('path');
const { autoUpdater, CancellationToken } = require('electron-updater');

// Configure autoUpdater for differential updates
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;
autoUpdater.allowDowngrade = false;

let cancellationToken = null;

// IPC Handlers
ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.handle('open-external', async (_, url) => {
  if (url && (url.startsWith('https://') || url.startsWith('http://'))) {
    await shell.openExternal(url);
  }
});


const fs = require('fs');
const { safeStorage } = require('electron');

const DEFAULT_AI_PROVIDER = { provider: 'openai-compatible', baseUrl: 'https://router.bynara.id/v1', model: 'glm-5.3-flash-free' };
const aiKeyFile = () => path.join(app.getPath('userData'), 'ai-provider-key.enc');
const aiConfigFile = () => path.join(app.getPath('userData'), 'ai-provider-config.json');
function normalizeAiBaseUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\/+$/, '');
  try { const parsed = new URL(trimmed); if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) return null; return trimmed; } catch { return null; }
}
function readAiConfig() {
  try { const saved = JSON.parse(fs.readFileSync(aiConfigFile(), 'utf8')); return { provider: typeof saved.provider === 'string' ? saved.provider : DEFAULT_AI_PROVIDER.provider, baseUrl: normalizeAiBaseUrl(saved.baseUrl) || DEFAULT_AI_PROVIDER.baseUrl, model: typeof saved.model === 'string' && saved.model.trim() ? saved.model.trim() : DEFAULT_AI_PROVIDER.model }; } catch { return { ...DEFAULT_AI_PROVIDER }; }
}
function readAiKey() { if (!safeStorage.isEncryptionAvailable()) throw new Error('ذخیره‌سازی امن کلید در سیستم‌عامل در دسترس نیست.'); return safeStorage.decryptString(fs.readFileSync(aiKeyFile())); }
function saveAiConfig(config) { fs.mkdirSync(path.dirname(aiConfigFile()), { recursive: true }); fs.writeFileSync(aiConfigFile(), JSON.stringify(config, null, 2), { mode: 0o600 }); }
function getAiEndpoint(config) { return config.baseUrl.replace(/\/+$/, '') + '/chat/completions'; }
ipcMain.handle('ai-key-status', () => { const config = readAiConfig(); return { configured: fs.existsSync(aiKeyFile()), secureStorageAvailable: safeStorage.isEncryptionAvailable(), provider: config.provider, baseUrl: config.baseUrl, model: config.model }; });
ipcMain.handle('save-ai-settings', (_, value) => {
  if (!safeStorage.isEncryptionAvailable()) return { success: false, error: 'ذخیره‌سازی امن سیستم‌عامل در دسترس نیست.' };
  const provider = value && typeof value.provider === 'string' && value.provider.trim() ? value.provider.trim().slice(0, 60) : DEFAULT_AI_PROVIDER.provider;
  const baseUrl = normalizeAiBaseUrl(value && value.baseUrl);
  const model = value && typeof value.model === 'string' ? value.model.trim().slice(0, 120) : '';
  const key = value && typeof value.apiKey === 'string' ? value.apiKey.trim() : '';
  if (!baseUrl) return { success: false, error: 'آدرس Base URL معتبر نیست؛ از آدرس HTTP یا HTTPS استفاده کن.' };
  if (!model) return { success: false, error: 'نام مدل را وارد کن.' };
  if (!key && !fs.existsSync(aiKeyFile())) return { success: false, error: 'کلید API را وارد کن.' };
  if (key && key.length < 8) return { success: false, error: 'کلید API بیش از حد کوتاه است.' };
  try { fs.mkdirSync(path.dirname(aiKeyFile()), { recursive: true }); if (key) fs.writeFileSync(aiKeyFile(), safeStorage.encryptString(key), { mode: 0o600 }); saveAiConfig({ provider, baseUrl, model }); return { success: true }; } catch { return { success: false, error: 'ذخیره تنظیمات اتصال انجام نشد.' }; }
});
ipcMain.handle('remove-ai-key', () => { try { if (fs.existsSync(aiKeyFile())) fs.unlinkSync(aiKeyFile()); return { success: true }; } catch { return { success: false, error: 'حذف کلید ذخیره‌شده انجام نشد.' }; } });
async function requestAiCompletion(messages, maxTokens, temperature) {
  let key; try { key = readAiKey(); } catch (error) { return { success: false, error: error.message }; }
  const config = readAiConfig();
  try { const response = await fetch(getAiEndpoint(config), { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: config.model, messages, max_tokens: maxTokens, temperature }), signal: AbortSignal.timeout(45000) });
    if (!response.ok) return { success: false, error: response.status === 401 || response.status === 403 ? 'کلید یا مجوز دسترسی ارائه‌دهنده رد شد.' : 'ارائه‌دهنده هوش مصنوعی پاسخ موفق نداد (HTTP ' + response.status + ').' };
    const data = await response.json(), content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof content !== 'string' || !content.trim()) return { success: false, error: 'پاسخ مدل قابل خواندن نبود.' }; return { success: true, content, model: config.model };
  } catch { return { success: false, error: 'ارتباط با ارائه‌دهنده برقرار نشد؛ Base URL، اینترنت و وضعیت سرویس را بررسی کن.' }; }
}
ipcMain.handle('test-ai-connection', async () => { const result = await requestAiCompletion([{ role: 'user', content: 'Reply with exactly: OK' }], 16, 0); return { success: result.success, error: result.error, model: result.model }; });
ipcMain.handle('rank-ai-scenarios', async (_, payload) => {
  const scenarios = Array.isArray(payload && payload.scenarios) ? payload.scenarios.slice(0, 20) : [];
  if (!scenarios.length || JSON.stringify(scenarios).length > 24000) return { success: false, error: 'فهرست سناریوها خالی یا بیش از اندازه بزرگ است.' };
  const safeScenarios = scenarios.map(item => ({ id: String(item.id || ''), credits: Number(item.credits) || 0, courses: Array.isArray(item.courses) ? item.courses.slice(0, 30).map(course => ({ code: String(course.code || '').slice(0, 40), name: String(course.name || '').slice(0, 100), credits: Number(course.credits) || 0, preferred: Boolean(course.preferred) })) : [] }));
  const result = await requestAiCompletion([{ role: 'system', content: 'You rank already validated university course schedules. Do not add, remove, or alter courses. Return only JSON: {"rankedScenarioIds":["id1","id2"]}. Prefer balanced credit totals, starred/preferred courses, and sensible course variety. Never invent IDs.' }, { role: 'user', content: JSON.stringify(safeScenarios) }], 1200, 0.1);
  if (!result.success) return result;
  try { const parsed = JSON.parse(result.content.replace(new RegExp('^[' + String.fromCharCode(96) + ']{3}(?:json)?\\s*', 'i'), '').replace(new RegExp('\\s*[' + String.fromCharCode(96) + ']{3}$'), '').trim()); const allowed = new Set(safeScenarios.map(item => item.id)); const rankedScenarioIds = Array.isArray(parsed.rankedScenarioIds) ? parsed.rankedScenarioIds.filter(id => allowed.has(String(id))).map(String) : []; return { success: true, rankedScenarioIds, model: result.model }; } catch { return { success: false, error: 'پاسخ رتبه‌بندی مدل معتبر نبود.' }; }
});
let mainWindow = null;

ipcMain.handle('check-for-updates', async () => {
  if (!app.isPackaged) {
    return { isDev: true, currentVersion: app.getVersion() };
  }
  try {
    const checkResult = await autoUpdater.checkForUpdates();
    return {
      success: true,
      updateInfo: checkResult?.updateInfo || null,
      currentVersion: app.getVersion(),
    };
  } catch (err) {
    return {
      success: false,
      error: err.message,
      currentVersion: app.getVersion(),
    };
  }
});

ipcMain.handle('start-download-update', async () => {
  try {
    if (app.isPackaged) {
      await autoUpdater.checkForUpdates();
      cancellationToken = new CancellationToken();
      await autoUpdater.downloadUpdate(cancellationToken);
    }
    return { success: true };
  } catch (err) {
    if (err?.message?.includes('cancelled') || err?.name === 'CancellationError') {
      return { success: true, cancelled: true };
    }
    return { success: false, error: err.message };
  }
});

ipcMain.handle('pause-download', () => {
  if (cancellationToken) {
    cancellationToken.cancel();
    cancellationToken = null;
  }
  return { success: true };
});

ipcMain.handle('cancel-download', () => {
  if (cancellationToken) {
    cancellationToken.cancel();
    cancellationToken = null;
  }
  return { success: true };
});

ipcMain.handle('quit-and-install', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.hide();
  }
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true);
  });
});

// AutoUpdater Event Listeners -> Forward to renderer
autoUpdater.on('download-progress', (progressObj) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater-download-progress', {
      percent: progressObj.percent || 0,
      bytesPerSecond: progressObj.bytesPerSecond || 0,
      transferred: progressObj.transferred || 0,
      total: progressObj.total || 0,
    });
  }
});

autoUpdater.on('update-downloaded', (info) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater-downloaded', {
      version: info?.version,
      releaseNotes: info?.releaseNotes,
    });
  }
});

autoUpdater.on('update-cancelled', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater-cancelled');
  }
});

autoUpdater.on('error', (err) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater-error', err?.message || 'خطا در دانلود به‌روزرسانی');
  }
});

app.name = 'UniSchedule';
try {
  app.setPath('userData', path.join(app.getPath('appData'), 'UniSchedule'));
} catch (e) {
  // Path fallback
}

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 360,
    minHeight: 480,
    title: 'برنامه‌ریز انتخاب واحد و تقویم دانشگاه',
    icon: path.join(__dirname, '../build/icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
    },
  });

  // Remove default menu bar for modern clean UI
  Menu.setApplicationMenu(null);

  if (isDev && process.env.ELECTRON_START_URL) {
    mainWindow.loadURL(process.env.ELECTRON_START_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
