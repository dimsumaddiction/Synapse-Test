const { nativeTheme } = require('electron');

/**
 * Authentic macOS Liquid Glass Effect
 * Hooks into native macOS vibrancy and respects system light/dark mode.
 */
function applyLiquidGlass(window, options = {}) {
    // Only execute on macOS to prevent crashing on Windows/Linux
    if (process.platform !== 'darwin' || !window || window.isDestroyed()) {
        if (window && process.platform === 'win32') {
            // Safe fallback for Windows
            window.setBackgroundMaterial('mica');
            window.setBackgroundColor('#00000000');
        }
        return;
    }

    const {
        tint = '#00000000', // Hex with alpha for color tinting
        vibrancy = 'fullscreen-ui' // 'fullscreen-ui' automatically adapts to light/dark
    } = options;

    try {
        // Native macOS frosted glass API
        window.setVibrancy(vibrancy);
        
        // Add subtle color tint over the glass
        window.setBackgroundColor(tint);

        // Auto-update if system theme changes
        nativeTheme.on('updated', () => {
            if (!window.isDestroyed()) {
                window.setVibrancy(vibrancy);
            }
        });
    } catch (e) {
        console.error('Failed to apply liquid glass APIs', e);
    }
}

module.exports = { applyLiquidGlass };
