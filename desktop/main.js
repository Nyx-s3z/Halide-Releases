const { app, BrowserWindow } = require('electron');
const SITE = 'https://PUT-YOUR-RAILWAY-DOMAIN-HERE';
const open = () => new BrowserWindow({ width: 1400, height: 900, autoHideMenuBar: true }).loadURL(SITE);
app.whenReady().then(() => { open(); app.on('activate', () => BrowserWindow.getAllWindows().length || open()); });
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
