import { BrowserWindow, nativeTheme } from 'electron';
import * as os from 'os';

export interface LiquidGlassOptions {
  /**
   * The vibrancy effect to apply. 'fullscreen-ui' automatically adapts to the system theme.
   * @default 'fullscreen-ui'
   */
  vibrancy?: 'titlebar' | 'selection' | 'menu' | 'popover' | 'sidebar' | 'header' | 'sheet' | 'window' | 'hud' | 'fullscreen-ui' | 'tooltip' | 'content' | 'under-window' | 'under-page';
  
  /**
   * A hex color string with alpha (e.g., '#00000020' or '#ffffff30') to apply a subtle tint over the glass.
   * @default '#00000000' (transparent)
   */
  tint?: string;
  
  /**
   * Corner radius of the window. Note: macOS handles corner radius automatically for standard windows,
   * but if you have a completely frameless transparent window without vibrancy, this can mock it.
   */
  borderRadius?: number;
}

/**
 * Applies authentic macOS Liquid Glass (Vibrancy) to a BrowserWindow.
 * Gracefully acts as a no-op on non-macOS platforms.
 * 
 * @param window The Electron BrowserWindow instance.
 * @param options Configuration options for the glass effect.
 */
export function applyLiquidGlass(window: BrowserWindow, options: LiquidGlassOptions = {}): void {
  if (os.platform() !== 'darwin' || !window || window.isDestroyed()) {
    return; // No-op on Windows/Linux or if window is invalid
  }

  const {
    vibrancy = 'fullscreen-ui',
    tint = '#00000000',
  } = options;

  try {
    // Apply the native macOS visual effect view
    window.setVibrancy(vibrancy);
    
    // Apply optional color tint
    window.setBackgroundColor(tint);

    // If a custom borderRadius is requested on frameless windows, inject CSS
    if (options.borderRadius !== undefined) {
      window.webContents.on('dom-ready', () => {
        window.webContents.insertCSS(`
          html, body {
            border-radius: ${options.borderRadius}px !important;
            overflow: hidden !important;
            background: transparent !important;
          }
        `);
      });
    }

    // Automatically adapt if user changes system appearance while app is running
    const themeListener = () => {
      if (!window.isDestroyed()) {
        // Re-triggering setVibrancy forces an update to the native material
        window.setVibrancy(vibrancy);
      }
    };

    nativeTheme.on('updated', themeListener);

    // Cleanup listener when window closes
    window.on('closed', () => {
      nativeTheme.off('updated', themeListener);
    });

  } catch (error) {
    console.error('[mac-glass] Failed to apply native macOS glass effects:', error);
  }
}

export default applyLiquidGlass;
