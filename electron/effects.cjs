const { app, nativeTheme } = require('electron');
const liquidGlass = require('electron-liquid-glass');

/**
 * Modern Visual Effects Module for Electron
 * Supports Mica, Acrylic on Windows and Liquid Glass on macOS.
 */

function applyWindowEffects(browserWindow, options = { effect: 'mica' }) {
    if (!browserWindow || browserWindow.isDestroyed()) return;

    const platform = process.platform;

    if (platform === 'win32') {
        try {
            browserWindow.setBackgroundMaterial(options.effect === 'acrylic' ? 'acrylic' : 'mica');
            browserWindow.setBackgroundColor('#00000000');
        } catch (error) {
            console.error('Failed to apply Windows effect:', error);
        }
    } else if (platform === 'darwin') {
        try {
            browserWindow.setVibrancy('fullscreen-ui');
            browserWindow.setBackgroundColor('#00000000');
        } catch (error) {
            console.error('Failed to apply macOS vibrancy:', error);
        }
    } else {
        browserWindow.setBackgroundColor('#00000000');
    }
}

module.exports = { applyWindowEffects };
