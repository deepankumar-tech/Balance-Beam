/**
 * BALANCE BEAM — Phase 01: Project Setup
 * Core architecture: Configuration, Responsive 2D Canvas, Keyboard Input Manager,
 * 10-Level Registry foundation, and Fixed-Timestep Game Loop.
 */

'use strict';

const CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.1,
    TOTAL_LEVELS: 10,
    BACKGROUND_COLOR: '#111827',
});

const GAME_STATE = Object.freeze({
    BOOT: 'BOOT',
    READY: 'READY',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER',
});

/**
 * Manages keyboard state with both continuous (isDown) and
 * single-frame edge-triggered (wasPressed) queries.
 */
class InputManager {
    constructor() {
        this.downKeys = new Set();
        this.pressedKeys = new Set();
        this.preventDefaultCodes = new Set([
            'ArrowUp',
            'ArrowDown',
            'ArrowLeft',
            'ArrowRight',
            'Space',
        ]);

        this._onKeyDown = this._handleKeyDown.bind(this);
        this._onKeyUp = this._handleKeyUp.bind(this);
        this._onBlur = this._handleBlur.bind(this);

        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    }

    _handleKeyDown(event) {
        if (this.preventDefaultCodes.has(event.code)) {
            event.preventDefault();
        }
        if (!this.downKeys.has(event.code)) {
            this.pressedKeys.add(event.code);
        }
        this.downKeys.add(event.code);
    }

    _handleKeyUp(event) {
        this.downKeys.delete(event.code);
    }

    _handleBlur() {
        this.downKeys.clear();
        this.pressedKeys.clear();
    }

    isDown(code) {
        return this.downKeys.has(code);
    }

    wasPressed(code) {
        return this.pressedKeys.has(code);
    }

    endFrame() {
        this.pressedKeys.clear();
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
    }
}

/**
 * Handles responsive 2D Canvas sizing, devicePixelRatio scaling,
 * and logical coordinate mapping (1280x720).
 */
class CanvasManager {
    constructor(canvas, logicalWidth, logicalHeight) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.logicalWidth = logicalWidth;
        this.logicalHeight = logicalHeight;
        this.dpr = 1;

        this._onResize = this.resize.bind(this);
        window.addEventListener('resize', this._onResize);
        this.resize();
    }

    resize() {
        const container = this.canvas.parentElement;
        const maxWidth = container ? container.clientWidth - 24 : window.innerWidth;
        const maxHeight = container ? container.clientHeight - 24 : window.innerHeight;
        const aspect = this.logicalWidth / this.logicalHeight;

        let displayWidth = maxWidth;
        let displayHeight = displayWidth / aspect;

        if (displayHeight > maxHeight) {
            displayHeight = maxHeight;
            displayWidth = displayHeight * aspect;
        }

        displayWidth = Math.max(320, Math.floor(displayWidth));
        displayHeight = Math.max(180, Math.floor(displayHeight));

        this.dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.canvas.style.width = `${displayWidth}px`;
        this.canvas.style.height = `${displayHeight}px`;
        this.canvas.width = Math.floor(this.logicalWidth * this.dpr);
        this.canvas.height = Math.floor(this.logicalHeight * this.dpr);

        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    clear(color = CONFIG.BACKGROUND_COLOR) {
        this.ctx.fillStyle = color;
        this.ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);
    }

    destroy() {
        window.removeEventListener('resize', this._onResize);
    }
}

/**
 * Foundation registry for the 10-level physics progression.
 * Level definitions will be populated in subsequent phases.
 */
class LevelRegistry {
    constructor(totalLevels = CONFIG.TOTAL_LEVELS) {
        this.totalLevels = totalLevels;
        this.currentIndex = 0;
        this.levels = Array.from({ length: totalLevels }, (_, index) => ({
            id: index + 1,
            name: `Level ${index + 1}`,
            configured: false,
        }));
    }

    getCurrentLevel() {
        return this.levels[this.currentIndex];
    }

    setLevel(index) {
        if (index >= 0 && index < this.totalLevels) {
            this.currentIndex = index;
            return true;
        }
        return false;
    }

    hasNextLevel() {
        return this.currentIndex + 1 < this.totalLevels;
    }
}

/**
 * Core game engine managing the fixed-timestep loop and subsystems.
 */
class GameEngine {
    constructor(canvasElement) {
        this.canvasManager = new CanvasManager(
            canvasElement,
            CONFIG.LOGICAL_WIDTH,
            CONFIG.LOGICAL_HEIGHT
        );
        this.input = new InputManager();
        this.levels = new LevelRegistry(CONFIG.TOTAL_LEVELS);

        this.state = GAME_STATE.READY;
        this.running = false;
        this.rafId = null;
        this.lastTimestamp = 0;
        this.accumulator = 0;

        this._tick = this._loop.bind(this);
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.lastTimestamp = performance.now();
        this.rafId = requestAnimationFrame(this._tick);
    }

    stop() {
        this.running = false;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    _loop(timestamp) {
        if (!this.running) return;

        const rawDt = (timestamp - this.lastTimestamp) / 1000;
        this.lastTimestamp = timestamp;
        const frameDt = Math.min(rawDt, CONFIG.MAX_FRAME_DT);

        this.accumulator += frameDt;
        while (this.accumulator >= CONFIG.FIXED_DT) {
            this.update(CONFIG.FIXED_DT);
            this.accumulator -= CONFIG.FIXED_DT;
        }

        this.render(this.canvasManager.ctx);
        this.input.endFrame();

        this.rafId = requestAnimationFrame(this._tick);
    }

    update(_dt) {
        // Physics and gameplay systems will be attached here in upcoming phases.
    }

    render(ctx) {
        this.canvasManager.clear();

        // Minimal system status readout (no placeholder gameplay)
        ctx.save();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 14px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(
            `BALANCE BEAM  |  STATE: ${this.state}  |  LEVELS: ${this.levels.totalLevels}`,
            24,
            20
        );
        ctx.restore();
    }

    destroy() {
        this.stop();
        this.input.destroy();
        this.canvasManager.destroy();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {
        throw new Error('Game canvas element #game-canvas not found.');
    }

    const engine = new GameEngine(canvas);
    engine.start();

    window.BalanceBeam = engine;
});
