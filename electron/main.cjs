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

const AI_MODEL = 'glm-5.3-flash-free';
const AI_BASE_URL = 'https://router.bynara.id/v1';
const aiKeyFile = () => path.join(app.getPath('userData'), 'ai-provider-key.enc');

function readAiKey() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('ذخیره‌سازی امن کلید در سیستم‌عامل در دسترس نیست.');
  }
  const encrypted = fs.readFileSync(aiKeyFile());
  return safeStorage.decryptString(encrypted);
}

ipcMain.handle('ai-key-status', () => ({
  configured: fs.existsSync(aiKeyFile()),
  secureStorageAvailable: safeStorage.isEncryptionAvailable(),
  model: AI_MODEL,
}));

ipcMain.handle('save-ai-key', (_, value) => {
  if (!safeStorage.isEncryptionAvailable()) {
    return { success: false, error: 'ذخیره‌سازی امن کلید در سیستم‌عامل در دسترس نیست.' };
  }
  const key = typeof value === 'string' ? value.trim() : '';
  if (!/^sk-nry-[A-Za-z0-9_-]{20,}$/.test(key)) {
    return { success: false, error: 'قالب کلید NaraRouter معتبر نیست.' };
  }
  try {
    fs.mkdirSync(path.dirname(aiKeyFile()), { recursive: true });
    fs.writeFileSync(aiKeyFile(), safeStorage.encryptString(key), { mode: 0o600 });
    return { success: true };
  } catch {
    return { success: false, error: 'ذخیره امن کلید انجام نشد.' };
  }
});

ipcMain.handle('remove-ai-key', () => {
  try {
    if (fs.existsSync(aiKeyFile())) fs.unlinkSync(aiKeyFile());
    return { success: true };
  } catch {
    return { success: false, error: 'حذف کلید ذخیره‌شده انجام نشد.' };
  }
});

ipcMain.handle('test-ai-connection', async () => {
  let key;
  try { key = readAiKey(); } catch (error) { return { success: false, error: error.message }; }
  try {
    const response = await fetch(AI_BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
        max_tokens: 16,
        temperature: 0
      }),
      signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) return { success: false, error: response.status === 401 ? 'کلید API رد شد؛ کلید و دسترسی حساب را بررسی کن.' : 'درخواست آزمایشی ناموفق بود (HTTP ' + response.status + ').' };
    const data = await response.json();
    return { success: Boolean(data?.choices?.[0]?.message?.content), model: AI_MODEL };
  } catch {
    return { success: false, error: 'ارتباط با NaraRouter برقرار نشد؛ اینترنت و وضعیت سرویس را بررسی کن.' };
  }
});

ipcMain.handle('rank-ai-scenarios', async (_, payload) => {
  let key;
  try { key = readAiKey(); } catch (error) { return { success: false, error: error.message }; }
  const scenarios = Array.isArray(payload?.scenarios) ? payload.scenarios.slice(0, 20) : [];
  if (!scenarios.length || JSON.stringify(scenarios).length > 24000) {
    return { success: false, error: 'فهرست سناریوها خالی یا بیش از اندازه بزرگ است.' };
  }
  const safeScenarios = scenarios.map(item => ({
    id: String(item.id || ''),
    credits: Number(item.credits) || 0,
    courses: Array.isArray(item.courses) ? item.courses.slice(0, 30).map(course => ({
      code: String(course.code || ''),
      name: String(course.name || '').slice(0, 100),
      credits: Number(course.credits) || 0,
      preferred: Boolean(course.preferred)
    })) : []
  }));
  try {
    const response = await fetch(AI_BASE_URL + '/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: AI_MODEL,
        temperature: 0.1,
        max_tokens: 1200,
        messages: [
          { role: 'system', content: 'You rank already validated university course schedules. Do not add, remove, or alter courses. Return only JSON: {"rankedScenarioIds":["id1","id2"]}. Prefer balanced credit totals, starred/preferred courses, and sensible course variety. Never invent IDs.' },
          { role: 'user', content: JSON.stringify(safeScenarios) }
        ]
      }),
      signal: AbortSignal.timeout(45000)
    });
    if (!response.ok) return { success: false, error: 'مدل هوش مصنوعی پاسخ موفق نداد (HTTP ' + response.status + ').' };
    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content;
    if (typeof raw !== 'string') return { success: false, error: 'پاسخ مدل قابل خواندن نبود.' };
    const parsed = JSON.parse(raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim());
    const allowed = new Set(safeScenarios.map(item => item.id));
    const rankedScenarioIds = Array.isArray(parsed.rankedScenarioIds)
      ? parsed.rankedScenarioIds.filter(id => allowed.has(String(id))).map(String)
      : [];
    return { success: true, rankedScenarioIds, model: AI_MODEL };
  } catch {
    return { success: false, error: 'پاسخ مدل نامعتبر بود یا ارتباط با NaraRouter قطع شد.' };
  }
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
