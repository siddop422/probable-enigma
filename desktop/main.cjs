'use strict';

const { app, BrowserWindow, Menu, screen, ipcMain } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

app.setName('DEEP DEBT');
app.setAppUserModelId('com.siddop422.deepdebt');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const webRoot = path.join(__dirname, '..', 'www');
const preloadPath = path.join(__dirname, 'preload.cjs');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2'
};

const RESOLUTION_PRESETS = [
  { width: 600, height: 400 },
  { width: 640, height: 360 },
  { width: 640, height: 480 },
  { width: 800, height: 450 },
  { width: 800, height: 600 },
  { width: 960, height: 540 },
  { width: 1024, height: 576 },
  { width: 1024, height: 600 },
  { width: 1024, height: 768 },
  { width: 1152, height: 648 },
  { width: 1280, height: 720 },
  { width: 1280, height: 800 },
  { width: 1360, height: 768 },
  { width: 1366, height: 768 },
  { width: 1600, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 }
];

let server;
let gameUrl;
let mainWindow;
let windowMode = 'windowed';
let previousWindowMode = 'windowed';
let windowHasFrame = true;
let windowResolution = { width: 1152, height: 648 };
let isRecreatingWindow = false;
let modeChangeQueue = Promise.resolve();

function getAvailableResolutions() {
  const display = screen.getPrimaryDisplay();
  return RESOLUTION_PRESETS.filter(size =>
    size.width <= display.size.width && size.height <= display.size.height
  );
}

function createLocalServer() {
  return http.createServer((req, res) => {
    let requested;
    try {
      requested = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      res.writeHead(400).end('Bad request');
      return;
    }

    if (requested === '/') requested = '/index.html';
    const file = path.resolve(webRoot, '.' + requested);
    if (file !== webRoot && !file.startsWith(webRoot + path.sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    fs.readFile(file, (error, data) => {
      if (error) {
        res.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(data);
    });
  });
}

async function ensureLocalServer() {
  if (server) return;
  server = createLocalServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  gameUrl = 'http://127.0.0.1:' + address.port + '/';
}

function installDisplayPanel(presets, selectedSize) {
  if (!document.body || document.getElementById('deep-debt-display-root')) return;

  const style = document.createElement('style');
  style.textContent = [
    '#deep-debt-display-root{position:fixed;right:12px;top:12px;z-index:2147483647;font-family:Segoe UI,Arial,sans-serif;color:#eef5ff;font-size:13px;pointer-events:auto}',
    '#deep-debt-display-root *{box-sizing:border-box;font-family:inherit}',
    '#deep-debt-display-toggle{border:1px solid rgba(142,190,220,.35);border-radius:9px;background:rgba(5,13,22,.92);color:#eaf6ff;padding:9px 13px;font-size:12px;font-weight:700;letter-spacing:.04em;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.35)}',
    '#deep-debt-display-toggle:hover{background:#142b3b;border-color:#5ca9d5}',
    '#deep-debt-display-panel{display:none;width:270px;margin-top:8px;padding:15px;border:1px solid rgba(120,174,205,.35);border-radius:12px;background:rgba(5,12,20,.97);box-shadow:0 12px 36px rgba(0,0,0,.5);backdrop-filter:blur(12px)}',
    '#deep-debt-display-panel.dd-open{display:block}',
    '#deep-debt-display-panel h3{margin:0 0 4px;font-size:14px;letter-spacing:.12em;color:#d9efff}',
    '#deep-debt-display-panel p{margin:0 0 12px;color:#91a9bc;font-size:11px;line-height:1.5}',
    '.dd-mode-row{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0 13px}',
    '.dd-mode-row button,.dd-panel-close{border:1px solid #29445a;border-radius:7px;background:#102131;color:#dceeff;padding:8px 7px;font-size:11px;cursor:pointer}',
    '.dd-mode-row button:hover,.dd-panel-close:hover{background:#1b3d54;border-color:#5ca9d5}',
    '.dd-mode-row button.dd-wide{grid-column:1 / -1}',
    '#deep-debt-display-panel label{display:block;margin:0 0 6px;color:#b9ccdc;font-size:11px;font-weight:700}',
    '#deep-debt-resolution{width:100%;border:1px solid #35536b;border-radius:7px;background:#0c1b29;color:#eef5ff;padding:9px;font-size:12px;outline:none}',
    '#deep-debt-display-panel .dd-hint{margin:10px 0 0;color:#7893a9;font-size:10px}',
    '#deep-debt-display-panel .dd-panel-close{width:100%;margin-top:12px}'
  ].join('');
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'deep-debt-display-root';

  const toggle = document.createElement('button');
  toggle.id = 'deep-debt-display-toggle';
  toggle.type = 'button';
  toggle.textContent = '▦  DISPLAY';

  const panel = document.createElement('section');
  panel.id = 'deep-debt-display-panel';
  panel.innerHTML = '<h3>DISPLAY SETTINGS</h3><p>Choose how DEEP DEBT is shown on your screen.</p>';

  const modeRow = document.createElement('div');
  modeRow.className = 'dd-mode-row';

  const modes = [
    { id: 'windowed', label: 'Windowed', wide: false },
    { id: 'borderless', label: 'Borderless', wide: false },
    { id: 'fullscreen', label: 'Fullscreen', wide: true }
  ];

  modes.forEach(mode => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = mode.label;
    if (mode.wide) button.className = 'dd-wide';
    button.addEventListener('click', () => {
      if (window.deepDebtDisplay) window.deepDebtDisplay.setWindowMode(mode.id);
    });
    modeRow.appendChild(button);
  });
  panel.appendChild(modeRow);

  const label = document.createElement('label');
  label.htmlFor = 'deep-debt-resolution';
  label.textContent = 'WINDOW SIZE  ·  WINDOWED MODE';
  panel.appendChild(label);

  const select = document.createElement('select');
  select.id = 'deep-debt-resolution';
  presets.forEach(size => {
    const option = document.createElement('option');
    option.value = size.width + 'x' + size.height;
    option.textContent = size.width + ' × ' + size.height;
    if (size.width === selectedSize.width && size.height === selectedSize.height) {
      option.selected = true;
    }
    select.appendChild(option);
  });
  select.addEventListener('change', () => {
    const parts = select.value.split('x').map(Number);
    if (window.deepDebtDisplay) {
      window.deepDebtDisplay.setResolution(parts[0], parts[1]);
    }
  });
  panel.appendChild(select);

  const hint = document.createElement('p');
  hint.className = 'dd-hint';
  hint.textContent = 'F11: fullscreen  ·  Ctrl+Shift+B: borderless  ·  Ctrl+Shift+W: windowed';
  panel.appendChild(hint);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'dd-panel-close';
  close.textContent = 'Close';
  close.addEventListener('click', () => panel.classList.remove('dd-open'));
  panel.appendChild(close);

  toggle.addEventListener('click', () => panel.classList.toggle('dd-open'));
  root.appendChild(toggle);
  root.appendChild(panel);
  document.body.appendChild(root);
}

function injectDisplayPanel(targetWindow) {
  const presets = getAvailableResolutions();
  const script = '(' + installDisplayPanel.toString() + ')(' +
    JSON.stringify(presets) + ',' + JSON.stringify(windowResolution) + ')';
  targetWindow.webContents.executeJavaScript(script).catch(() => {});
}

function buildApplicationMenu() {
  const resolutions = getAvailableResolutions();
  const template = [
    {
      label: 'Game',
      submenu: [
        { label: 'Reload Game', role: 'reload' },
        { type: 'separator' },
        { label: 'Quit DEEP DEBT', role: 'quit' }
      ]
    },
    {
      label: 'Display',
      submenu: [
        {
          label: 'Windowed',
          type: 'radio',
          checked: windowMode === 'windowed',
          click: () => queueWindowMode('windowed')
        },
        {
          label: 'Borderless',
          type: 'radio',
          checked: windowMode === 'borderless',
          click: () => queueWindowMode('borderless')
        },
        {
          label: 'Fullscreen',
          type: 'radio',
          checked: windowMode === 'fullscreen',
          click: () => queueWindowMode('fullscreen')
        },
        { type: 'separator' },
        {
          label: 'Window Size  (selecting a size switches to Windowed)',
          submenu: resolutions.map(size => ({
            label: size.width + ' × ' + size.height,
            type: 'radio',
            checked: windowResolution.width === size.width && windowResolution.height === size.height,
            click: () => {
              windowResolution = { width: size.width, height: size.height };
              queueWindowMode('windowed');
            }
          }))
        }
      ]
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Display controls: F11 / Ctrl+Shift+D', enabled: false },
        { label: 'Borderless: Ctrl+Shift+B', enabled: false },
        { label: 'Windowed: Ctrl+Shift+W', enabled: false }
      ]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function queueWindowMode(mode) {
  modeChangeQueue = modeChangeQueue
    .then(() => applyWindowMode(mode))
    .catch(error => {
      console.error('Could not change display mode:', error);
    });
}

async function recreateWindow(mode) {
  isRecreatingWindow = true;
  try {
    const oldWindow = mainWindow;
    mainWindow = null;
    if (oldWindow && !oldWindow.isDestroyed()) oldWindow.destroy();

    windowMode = mode;
    windowHasFrame = mode !== 'borderless';

    const display = screen.getPrimaryDisplay();
    const isWindowed = mode === 'windowed';
    const isBorderless = mode === 'borderless';

    const options = {
      title: 'DEEP DEBT',
      show: false,
      frame: !isBorderless,
      autoHideMenuBar: !isWindowed,
      backgroundColor: '#02060c',
      resizable: isWindowed,
      minimizable: true,
      maximizable: isWindowed,
      fullscreen: mode === 'fullscreen',
      webPreferences: {
        preload: preloadPath,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true,
        spellcheck: false
      }
    };

    if (isWindowed) {
      options.width = windowResolution.width;
      options.height = windowResolution.height;
      options.useContentSize = true;
      options.minWidth = 600;
      options.minHeight = 400;
      options.center = true;
    } else if (isBorderless) {
      options.x = display.bounds.x;
      options.y = display.bounds.y;
      options.width = display.bounds.width;
      options.height = display.bounds.height;
    } else {
      options.width = display.bounds.width;
      options.height = display.bounds.height;
    }

    const newWindow = new BrowserWindow(options);
    mainWindow = newWindow;

    newWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    newWindow.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;

      const key = String(input.key || '').toLowerCase();
      if (key === 'f11' || (key === 'enter' && input.alt)) {
        event.preventDefault();
        queueWindowMode(windowMode === 'fullscreen' ? 'windowed' : 'fullscreen');
      } else if (input.control && input.shift && key === 'b') {
        event.preventDefault();
        queueWindowMode('borderless');
      } else if (input.control && input.shift && key === 'w') {
        event.preventDefault();
        queueWindowMode('windowed');
      } else if (input.control && input.shift && key === 'd') {
        event.preventDefault();
        newWindow.webContents.executeJavaScript(
          "document.getElementById('deep-debt-display-toggle')?.click()"
        ).catch(() => {});
      }
    });

    newWindow.webContents.on('did-finish-load', () => injectDisplayPanel(newWindow));
    newWindow.once('ready-to-show', () => {
      if (!newWindow.isDestroyed()) newWindow.show();
    });
    newWindow.on('closed', () => {
      if (mainWindow === newWindow) mainWindow = null;
    });

    buildApplicationMenu();
    await newWindow.loadURL(gameUrl);
  } finally {
    isRecreatingWindow = false;
  }
}

async function applyWindowMode(mode) {
  if (!['windowed', 'borderless', 'fullscreen'].includes(mode)) return;

  if (!mainWindow || mainWindow.isDestroyed()) {
    await recreateWindow(mode);
    return;
  }
  if (mode === windowMode) return;

  if (mode === 'fullscreen') {
    previousWindowMode = windowMode;
    windowMode = 'fullscreen';
    mainWindow.setMenuBarVisibility(false);
    mainWindow.setFullScreen(true);
    buildApplicationMenu();
    return;
  }

  if (windowMode === 'fullscreen') {
    mainWindow.setFullScreen(false);
  }

  const needsFrame = mode !== 'borderless';
  if (needsFrame !== windowHasFrame) {
    await recreateWindow(mode);
    return;
  }

  windowMode = mode;
  if (mode === 'windowed') {
    mainWindow.setFullScreen(false);
    mainWindow.setResizable(true);
    mainWindow.setMinimumSize(600, 400);
    mainWindow.setMenuBarVisibility(true);
    mainWindow.setContentSize(windowResolution.width, windowResolution.height);
    mainWindow.center();
  } else {
    const display = screen.getPrimaryDisplay();
    mainWindow.setFullScreen(false);
    mainWindow.setResizable(false);
    mainWindow.setMenuBarVisibility(false);
    mainWindow.setBounds(display.bounds);
  }
  buildApplicationMenu();
}

ipcMain.on('deep-debt:set-window-mode', (_event, mode) => {
  if (['windowed', 'borderless', 'fullscreen'].includes(mode)) queueWindowMode(mode);
});

ipcMain.on('deep-debt:set-resolution', (_event, size) => {
  if (!size || !Number.isInteger(size.width) || !Number.isInteger(size.height)) return;
  const preset = RESOLUTION_PRESETS.find(item =>
    item.width === size.width && item.height === size.height
  );
  if (!preset) return;
  const display = screen.getPrimaryDisplay();
  if (preset.width > display.size.width || preset.height > display.size.height) return;
  windowResolution = { width: preset.width, height: preset.height };
  queueWindowMode('windowed');
});

async function createWindow(mode) {
  await ensureLocalServer();
  await recreateWindow(mode || 'windowed');
}

app.whenReady().then(() => createWindow('windowed')).catch(error => {
  console.error('DEEP DEBT failed to start:', error);
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow('windowed').catch(error => console.error(error));
  }
});

app.on('window-all-closed', () => {
  if (!isRecreatingWindow) app.quit();
});

app.on('before-quit', () => {
  if (server) server.close();
});
