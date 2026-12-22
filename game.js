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
            'Tab',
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

    getLogicalPoint(clientX, clientY) {
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.logicalWidth / rect.width;
        const scaleY = this.logicalHeight / rect.height;
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY,
        };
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
            holdDuration: 2.0,
            criticalLimitDuration: 2.5,
            lockedWeights: [],
            movableWeights: [],
        }));

        // Level 1: Balance Basics — 1 beam, 1 pivot, 1 movable weight, no time pressure
        this.levels[0] = {
            id: 1,
            name: 'Balance Basics',
            configured: true,
            holdDuration: 2.0,
            criticalLimitDuration: Infinity,
            timeLimit: Infinity,
            usableHalfSpanMeters: null,
            equilibriumAngleThreshold: 0.015,
            equilibriumTorqueThreshold: 0.15,
            lockedWeights: [],
            movableWeights: [{ type: 'KG_2', x: 180, y: 600 }],
        };

        // Level 2: Weight Control — multiple masses, tighter tolerance, countdown timer, limited placement space
        this.levels[1] = {
            id: 2,
            name: 'Weight Control',
            configured: true,
            holdDuration: 2.5,
            criticalLimitDuration: 3.0,
            timeLimit: 45,
            usableHalfSpanMeters: 1.45,
            equilibriumAngleThreshold: 0.010,
            equilibriumTorqueThreshold: 0.10,
            lockedWeights: [{ type: 'KG_5', beamDistance: -1.10 }],
            movableWeights: [
                { type: 'KG_2', x: 140, y: 600 },
                { type: 'KG_3', x: 205, y: 600 },
                { type: 'KG_5', x: 270, y: 600 },
            ],
        };

        // Level 3: Moving Blockers — moving obstacles with different paths and speeds
        this.levels[2] = {
            id: 3,
            name: 'Moving Blockers',
            configured: true,
            holdDuration: 2.5,
            criticalLimitDuration: 3.0,
            timeLimit: 60,
            usableHalfSpanMeters: null,
            equilibriumAngleThreshold: 0.012,
            equilibriumTorqueThreshold: 0.12,
            lockedWeights: [{ type: 'KG_3', beamDistance: -1.25 }],
            movableWeights: [
                { type: 'KG_3', x: 150, y: 600 },
                { type: 'KG_2', x: 220, y: 600 },
            ],
            blockers: [
                {
                    path: 'horizontal',
                    x: 820,
                    y: 395,
                    min: 700,
                    max: 960,
                    speed: 130,
                    width: 44,
                    height: 28,
                },
                {
                    path: 'vertical',
                    x: 680,
                    y: 320,
                    min: 265,
                    max: 430,
                    speed: 95,
                    width: 34,
                    height: 36,
                },
            ],
        };

        // Level 4: Falling Weights — timed gravity drops with interactive repositioning
        this.levels[3] = {
            id: 4,
            name: 'Falling Weights',
            configured: true,
            holdDuration: 2.5,
            criticalLimitDuration: 3.0,
            timeLimit: 65,
            usableHalfSpanMeters: null,
            equilibriumAngleThreshold: 0.012,
            equilibriumTorqueThreshold: 0.12,
            lockedWeights: [{ type: 'KG_2', beamDistance: -1.30 }],
            movableWeights: [{ type: 'KG_1', x: 140, y: 600 }],
            fallingPattern: [
                { delay: 1.5, type: 'KG_2', x: 760 },
                { delay: 5.0, type: 'KG_3', x: 520 },
                { delay: 9.0, type: 'KG_5', x: 840 },
                { delay: 13.5, type: 'KG_2', x: 440 },
            ],
        };

        // Level 5: Pendulum Challenge — swinging pendulum obstacles
        this.levels[4] = {
            id: 5,
            name: 'Pendulum Challenge',
            configured: true,
            holdDuration: 2.5,
            criticalLimitDuration: 3.0,
            timeLimit: 65,
            usableHalfSpanMeters: null,
            equilibriumAngleThreshold: 0.012,
            equilibriumTorqueThreshold: 0.12,
            lockedWeights: [{ type: 'KG_5', beamDistance: -1.15 }],
            movableWeights: [
                { type: 'KG_3', x: 140, y: 600 },
                { type: 'KG_2', x: 205, y: 600 },
            ],
            pendulums: [
                {
                    pivotX: 810,
                    pivotY: 120,
                    length: 280,
                    amplitude: 0.52,
                    frequency: 2.2,
                    phase: 0,
                    bobRadius: 20,
                },
                {
                    pivotX: 490,
                    pivotY: 110,
                    length: 250,
                    amplitude: 0.45,
                    frequency: 2.7,
                    phase: 1.5,
                    bobRadius: 18,
                },
            ],
        };

        // Level 6: Rotating Platform — rotating platform & shifting balance conditions
        this.levels[5] = {
            id: 6,
            name: 'Rotating Platform',
            configured: true,
            holdDuration: 2.0,
            criticalLimitDuration: 3.5,
            timeLimit: 70,
            usableHalfSpanMeters: null,
            equilibriumAngleThreshold: 0.015,
            equilibriumTorqueThreshold: 0.18,
            lockedWeights: [{ type: 'KG_3', beamDistance: -0.90 }],
            movableWeights: [
                { type: 'KG_2', x: 140, y: 600 },
                { type: 'KG_3', x: 205, y: 600 },
            ],
            rotatingPlatform: {
                pivotX: 640,
                pivotY: 250,
                length: 180,
                angularSpeed: 1.1,
                torqueAmplitude: 12.0,
            },
        };

        // Level 7: Wind Pressure — dynamic wind forces, gusts, and particles
        this.levels[6] = {
            id: 7,
            name: 'Wind Pressure',
            configured: true,
            holdDuration: 2.5,
            criticalLimitDuration: 3.0,
            timeLimit: 70,
            usableHalfSpanMeters: null,
            equilibriumAngleThreshold: 0.014,
            equilibriumTorqueThreshold: 0.16,
            lockedWeights: [{ type: 'KG_5', beamDistance: -1.00 }],
            movableWeights: [
                { type: 'KG_3', x: 140, y: 600 },
                { type: 'KG_2', x: 205, y: 600 },
            ],
            windConfig: {
                baseStrength: 1.5,
                gustAmplitude: 4.5,
                frequency: 0.9,
            },
        };

        // Level 8: Heavyweight Battle — heavyweight, medium, and lightweight combinations
        this.levels[7] = {
            id: 8,
            name: 'Heavyweight Battle',
            configured: true,
            holdDuration: 3.0,
            criticalLimitDuration: 2.5,
            timeLimit: 75,
            usableHalfSpanMeters: 1.55,
            equilibriumAngleThreshold: 0.010,
            equilibriumTorqueThreshold: 0.10,
            lockedWeights: [{ type: 'KG_10', beamDistance: -0.95 }],
            movableWeights: [
                { type: 'KG_1', x: 100, y: 600 },
                { type: 'KG_2', x: 155, y: 600 },
                { type: 'KG_3', x: 215, y: 600 },
                { type: 'KG_5', x: 280, y: 600 },
                { type: 'KG_10', x: 355, y: 600 },
            ],
        };

        // Level 9: Extreme Balance — all mechanics combined
        this.levels[8] = {
            id: 9,
            name: 'Extreme Balance',
            configured: true,
            holdDuration: 3.0,
            criticalLimitDuration: 3.0,
            timeLimit: 85,
            usableHalfSpanMeters: 1.65,
            equilibriumAngleThreshold: 0.015,
            equilibriumTorqueThreshold: 0.20,
            lockedWeights: [{ type: 'KG_5', beamDistance: -1.20 }],
            movableWeights: [
                { type: 'KG_2', x: 130, y: 600 },
                { type: 'KG_3', x: 195, y: 600 },
            ],
            blockers: [
                {
                    path: 'horizontal',
                    x: 840,
                    y: 390,
                    min: 730,
                    max: 950,
                    speed: 120,
                    width: 42,
                    height: 26,
                },
            ],
            pendulums: [
                {
                    pivotX: 490,
                    pivotY: 115,
                    length: 245,
                    amplitude: 0.44,
                    frequency: 2.3,
                    phase: 0,
                    bobRadius: 18,
                },
            ],
            rotatingPlatform: {
                pivotX: 640,
                pivotY: 225,
                length: 150,
                angularSpeed: 0.95,
                torqueAmplitude: 7.0,
            },
            windConfig: {
                baseStrength: 0.8,
                gustAmplitude: 2.5,
                frequency: 0.75,
            },
            fallingPattern: [
                { delay: 3.0, type: 'KG_2', x: 780 },
                { delay: 8.5, type: 'KG_3', x: 520 },
            ],
        };

        // Level 10: Grand Equilibrium — final mastery challenge
        this.levels[9] = {
            id: 10,
            name: 'Grand Equilibrium',
            configured: true,
            holdDuration: 3.5,
            criticalLimitDuration: 2.5,
            timeLimit: 90,
            usableHalfSpanMeters: 1.55,
            equilibriumAngleThreshold: 0.010,
            equilibriumTorqueThreshold: 0.12,
            lockedWeights: [{ type: 'KG_10', beamDistance: -1.10 }],
            movableWeights: [
                { type: 'KG_5', x: 130, y: 600 },
                { type: 'KG_3', x: 195, y: 600 },
                { type: 'KG_2', x: 255, y: 600 },
            ],
            blockers: [
                {
                    path: 'horizontal',
                    x: 820,
                    y: 385,
                    min: 710,
                    max: 950,
                    speed: 135,
                    width: 44,
                    height: 26,
                },
            ],
            pendulums: [
                {
                    pivotX: 480,
                    pivotY: 110,
                    length: 250,
                    amplitude: 0.46,
                    frequency: 2.4,
                    phase: 0.5,
                    bobRadius: 18,
                },
            ],
            windConfig: {
                baseStrength: 0.6,
                gustAmplitude: 2.2,
                frequency: 0.8,
            },
        };

        this.storageKey = 'balance_beam_progression_v1';
        this.unlockedMaxIndex = 0;
        this.completedLevels = new Set();
        this.bestScore = 0;
        this.levelBestScores = {};
        this._applyDifficultyTiers();
        this.loadProgress();
    }

    _applyDifficultyTiers() {
        const tiers = [
            'Beginner',
            'Beginner',
            'Intermediate',
            'Intermediate',
            'Advanced',
            'Advanced',
            'Expert',
            'Master',
            'Master',
            'Master',
        ];
        for (let i = 0; i < this.levels.length; i++) {
            this.levels[i].difficulty = tiers[i] || 'Master';
        }
    }

    loadProgress() {
        try {
            const raw = localStorage.getItem(this.storageKey);
            if (!raw) return;
            const data = JSON.parse(raw);
            if (typeof data.unlockedMaxIndex === 'number') {
                this.unlockedMaxIndex = Math.max(
                    0,
                    Math.min(this.totalLevels - 1, data.unlockedMaxIndex)
                );
            }
            if (Array.isArray(data.completedLevels)) {
                this.completedLevels = new Set(data.completedLevels);
            }
            if (typeof data.bestScore === 'number') {
                this.bestScore = data.bestScore;
            }
            if (data.levelBestScores && typeof data.levelBestScores === 'object') {
                this.levelBestScores = data.levelBestScores;
            }
        } catch {
            // Ignore storage errors
        }
    }

    saveProgress() {
        try {
            localStorage.setItem(
                this.storageKey,
                JSON.stringify({
                    unlockedMaxIndex: this.unlockedMaxIndex,
                    completedLevels: Array.from(this.completedLevels),
                    bestScore: this.bestScore,
                    levelBestScores: this.levelBestScores,
                })
            );
        } catch {
            // Ignore storage errors
        }
    }

    recordScore(levelId, levelScore, totalScore) {
        const prev = this.levelBestScores[levelId] || 0;
        if (levelScore > prev) {
            this.levelBestScores[levelId] = levelScore;
        }
        if (totalScore > this.bestScore) {
            this.bestScore = totalScore;
        }
        this.saveProgress();
    }

    isUnlocked(index) {
        return index >= 0 && index < this.totalLevels && index <= this.unlockedMaxIndex;
    }

    isCompleted(index) {
        const lvl = this.levels[index];
        return lvl ? this.completedLevels.has(lvl.id) : false;
    }

    markCompleted(index) {
        const lvl = this.levels[index];
        if (!lvl) return;
        this.completedLevels.add(lvl.id);
        if (index + 1 < this.totalLevels && index + 1 > this.unlockedMaxIndex) {
            this.unlockedMaxIndex = index + 1;
        }
        this.saveProgress();
    }

    getCurrentLevel() {
        return this.levels[this.currentIndex];
    }

    setLevel(index) {
        if (this.isUnlocked(index)) {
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
 * Renders the 2D physics laboratory environment: background, lighting,
 * calibration protractor, workbench ground, central pivot, wooden beam,
 * metallic weights, and shadows.
 */
class LabEnvironment {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.groundY = 600;
        this.pivotX = width / 2;
        this.pivotY = 470;
        this.beamLength = 760;
        this.beamThickness = 22;
        this.beamAngle = 0; // radians, 0 = level
    }

    render(ctx, state, totalLevels) {
        this._drawBackground(ctx);
        this._drawOverheadLighting(ctx);
        this._drawLabDecorations(ctx);
        this._drawProtractorArc(ctx);
        this._drawGround(ctx);
        this._drawBeamShadow(ctx);
        this._drawPivot(ctx);
        this._drawWoodenBeam(ctx);
        this._drawVignette(ctx);
        this._drawHudHeader(ctx, state, totalLevels);
    }

    _drawBackground(ctx) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, this.groundY);
        bgGrad.addColorStop(0, '#0b1120');
        bgGrad.addColorStop(0.55, '#111827');
        bgGrad.addColorStop(1, '#162032');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, this.width, this.height);

        // Subtle blueprint / lab wall grid
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
        ctx.lineWidth = 1;
        const gridSize = 40;
        for (let x = 0; x <= this.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.groundY);
            ctx.stroke();
        }
        for (let y = 0; y <= this.groundY; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(this.width, y);
            ctx.stroke();
        }
        ctx.restore();
    }

    _drawOverheadLighting(ctx) {
        ctx.save();
        // Main center spotlight cone
        const coneGrad = ctx.createRadialGradient(
            this.pivotX,
            -40,
            20,
            this.pivotX,
            280,
            560
        );
        coneGrad.addColorStop(0, 'rgba(224, 242, 254, 0.14)');
        coneGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.05)');
        coneGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = coneGrad;
        ctx.fillRect(0, 0, this.width, this.groundY);

        // Subtle overhead lamp fixtures
        const lampPositions = [this.pivotX - 280, this.pivotX, this.pivotX + 280];
        for (const lx of lampPositions) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(lx - 42, 0, 84, 10);
            ctx.fillStyle = '#bae6fd';
            ctx.fillRect(lx - 32, 10, 64, 3);
        }
        ctx.restore();
    }

    _drawLabDecorations(ctx) {
        ctx.save();
        // Left wall calibration chart panel
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1.5;
        this._roundRect(ctx, 48, 96, 170, 110, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText('EQUILIBRIUM', 64, 120);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.7)';
        ctx.font = '500 12px monospace';
        ctx.fillText('Στ = 0  (N·m)', 64, 146);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.4)';
        ctx.font = '400 11px monospace';
        ctx.fillText('τ = r × F · sin(θ)', 64, 170);

        // Right wall ambient gauge panel
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        this._roundRect(ctx, this.width - 218, 96, 170, 110, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.font = '600 11px system-ui, sans-serif';
        ctx.fillText('GRAVITY', this.width - 202, 120);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.font = '500 12px monospace';
        ctx.fillText('g = 9.81 m/s²', this.width - 202, 146);
        ctx.fillStyle = 'rgba(148, 163, 184, 0.4)';
        ctx.font = '400 11px monospace';
        ctx.fillText('LAB: STANDARD', this.width - 202, 170);
        ctx.restore();
    }

    _drawProtractorArc(ctx) {
        ctx.save();
        ctx.translate(this.pivotX, this.pivotY);

        const radius = 150;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, radius, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        // Degree ticks
        for (let deg = -60; deg <= 60; deg += 15) {
            const rad = ((deg - 90) * Math.PI) / 180;
            const inner = deg % 30 === 0 ? radius - 12 : radius - 6;
            ctx.strokeStyle =
                deg === 0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(148, 163, 184, 0.2)';
            ctx.beginPath();
            ctx.moveTo(Math.cos(rad) * inner, Math.sin(rad) * inner);
            ctx.lineTo(Math.cos(rad) * radius, Math.sin(rad) * radius);
            ctx.stroke();
        }
        ctx.restore();
    }

    _drawGround(ctx) {
        // Workbench top bevel
        const bevelGrad = ctx.createLinearGradient(0, this.groundY, 0, this.groundY + 12);
        bevelGrad.addColorStop(0, '#475569');
        bevelGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = bevelGrad;
        ctx.fillRect(0, this.groundY, this.width, 12);

        // Main workbench body
        const bodyGrad = ctx.createLinearGradient(0, this.groundY + 12, 0, this.height);
        bodyGrad.addColorStop(0, '#0f172a');
        bodyGrad.addColorStop(1, '#070b14');
        ctx.fillStyle = bodyGrad;
        ctx.fillRect(0, this.groundY + 12, this.width, this.height - (this.groundY + 12));

        // Subtle top highlight line
        ctx.fillStyle = 'rgba(226, 232, 240, 0.18)';
        ctx.fillRect(0, this.groundY, this.width, 1.5);
    }

    _drawBeamShadow(ctx) {
        ctx.save();
        const shadowGrad = ctx.createRadialGradient(
            this.pivotX,
            this.groundY + 4,
            20,
            this.pivotX,
            this.groundY + 4,
            410
        );
        shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
        shadowGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
        shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.ellipse(this.pivotX, this.groundY + 4, 410, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    _drawPivot(ctx) {
        ctx.save();
        const baseY = this.groundY;
        const topY = this.pivotY;

        // Base plate on workbench
        const plateGrad = ctx.createLinearGradient(
            this.pivotX - 70,
            baseY - 14,
            this.pivotX + 70,
            baseY
        );
        plateGrad.addColorStop(0, '#334155');
        plateGrad.addColorStop(0.5, '#64748b');
        plateGrad.addColorStop(1, '#1e293b');
        ctx.fillStyle = plateGrad;
        this._roundRect(ctx, this.pivotX - 72, baseY - 14, 144, 14, 4);
        ctx.fill();

        // Base bolts
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(this.pivotX - 54, baseY - 7, 3, 0, Math.PI * 2);
        ctx.arc(this.pivotX + 54, baseY - 7, 3, 0, Math.PI * 2);
        ctx.fill();

        // Triangular steel fulcrum
        const fulcrumGrad = ctx.createLinearGradient(
            this.pivotX - 48,
            topY,
            this.pivotX + 48,
            baseY - 14
        );
        fulcrumGrad.addColorStop(0, '#94a3b8');
        fulcrumGrad.addColorStop(0.45, '#475569');
        fulcrumGrad.addColorStop(1, '#1e293b');

        ctx.fillStyle = fulcrumGrad;
        ctx.beginPath();
        ctx.moveTo(this.pivotX, topY);
        ctx.lineTo(this.pivotX + 46, baseY - 14);
        ctx.lineTo(this.pivotX - 46, baseY - 14);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Central brass/steel axle pin
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(this.pivotX, topY + 2, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(this.pivotX - 2, topY, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    _drawWoodenBeam(ctx) {
        ctx.save();
        ctx.translate(this.pivotX, this.pivotY);
        ctx.rotate(this.beamAngle);

        const halfW = this.beamLength / 2;
        const halfH = this.beamThickness / 2;

        // Wood plank gradient
        const woodGrad = ctx.createLinearGradient(0, -halfH, 0, halfH);
        woodGrad.addColorStop(0, '#d97706');
        woodGrad.addColorStop(0.25, '#b45309');
        woodGrad.addColorStop(0.75, '#92400e');
        woodGrad.addColorStop(1, '#78350f');

        ctx.fillStyle = woodGrad;
        this._roundRect(ctx, -halfW, -halfH, this.beamLength, this.beamThickness, 4);
        ctx.fill();

        // Subtle wood grain lines
        ctx.strokeStyle = 'rgba(69, 26, 3, 0.32)';
        ctx.lineWidth = 1;
        for (let y = -halfH + 5; y < halfH; y += 5) {
            ctx.beginPath();
            ctx.moveTo(-halfW + 14, y);
            ctx.lineTo(halfW - 14, y);
            ctx.stroke();
        }

        // Top specular highlight
        ctx.fillStyle = 'rgba(254, 243, 199, 0.25)';
        ctx.fillRect(-halfW + 4, -halfH + 1, this.beamLength - 8, 2);

        // Metallic end caps
        const capWidth = 14;
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-halfW, -halfH, capWidth, this.beamThickness);
        ctx.fillRect(halfW - capWidth, -halfH, capWidth, this.beamThickness);

        // Measurement tick marks along the beam
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
        ctx.lineWidth = 1.2;
        const step = 45;
        for (let x = -step * 7; x <= step * 7; x += step) {
            if (x === 0) continue;
            const tickH = Math.abs(x) % (step * 2) === 0 ? 7 : 4;
            ctx.beginPath();
            ctx.moveTo(x, -halfH);
            ctx.lineTo(x, -halfH + tickH);
            ctx.stroke();
        }

        // Center collar
        ctx.fillStyle = '#334155';
        ctx.fillRect(-12, -halfH - 2, 24, this.beamThickness + 4);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    _drawBenchWeights(ctx) {
        // Decorative / ready metallic weights resting on the left & right workbench
        this.drawMetallicWeight(ctx, 130, this.groundY, 34, 40, '2 kg');
        this.drawMetallicWeight(ctx, 185, this.groundY, 42, 48, '5 kg');
        this.drawMetallicWeight(ctx, this.width - 145, this.groundY, 38, 44, '3 kg');
    }

    drawMetallicWeight(ctx, cx, bottomY, width, height, label) {
        ctx.save();
        // Contact shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(cx, bottomY + 2, width * 0.58, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Handle loop
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, bottomY - height - 4, width * 0.22, Math.PI, 0);
        ctx.stroke();

        // Metallic body gradient
        const metalGrad = ctx.createLinearGradient(
            cx - width / 2,
            bottomY - height,
            cx + width / 2,
            bottomY
        );
        metalGrad.addColorStop(0, '#cbd5e1');
        metalGrad.addColorStop(0.35, '#64748b');
        metalGrad.addColorStop(0.8, '#334155');
        metalGrad.addColorStop(1, '#1e293b');

        ctx.fillStyle = metalGrad;
        this._roundRect(ctx, cx - width / 2, bottomY - height, width, height, 6);
        ctx.fill();

        ctx.strokeStyle = 'rgba(241, 245, 249, 0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Engraved label
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, bottomY - height / 2 + 2);
        ctx.restore();
    }

    _drawVignette(ctx) {
        ctx.save();
        const vig = ctx.createRadialGradient(
            this.width / 2,
            this.height / 2,
            this.width * 0.32,
            this.width / 2,
            this.height / 2,
            this.width * 0.72
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(2, 6, 23, 0.55)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
    }

    _drawHudHeader(ctx, state, totalLevels) {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText('BALANCE BEAM', 24, 22);

        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.font = '500 12px monospace';
        ctx.fillText(`STATE: ${state}  |  LEVELS: ${totalLevels}`, 24, 42);
        ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    }
}

/**
 * Pure 2D rotational physics engine for the balance beam.
 * Separated from rendering: computes torque (mass * g * distance * cos(angle)),
 * moment of inertia, angular acceleration, damping, and equilibrium state.
 */
class BeamPhysics {
    constructor(options = {}) {
        this.gravity = options.gravity ?? 9.81;
        this.beamMass = options.beamMass ?? 6.0;
        this.beamLengthMeters = options.beamLengthMeters ?? 4.0;
        this.damping = options.damping ?? 2.2;
        this.maxAngle = options.maxAngle ?? 0.28; // ~16 degrees

        this.equilibriumAngleThreshold = 0.015;
        this.equilibriumVelocityThreshold = 0.02;
        this.equilibriumTorqueThreshold = 0.15;

        this.reset();
    }

    reset() {
        this.angle = 0;
        this.angularVelocity = 0;
        this.angularAcceleration = 0;
        this.netTorque = 0;
        this.leftTorque = 0;
        this.rightTorque = 0;
        this.externalTorque = 0;
        this.momentOfInertia = this._beamInertia();
        this.masses = [];
    }

    setMasses(masses) {
        this.masses = masses.map((m) => ({
            id: m.id,
            mass: m.mass,
            distance: m.distance, // signed meters from pivot (-left, +right)
        }));
    }

    _beamInertia() {
        return (1 / 12) * this.beamMass * this.beamLengthMeters * this.beamLengthMeters;
    }

    calculateMomentOfInertia() {
        let inertia = this._beamInertia();
        for (const item of this.masses) {
            inertia += item.mass * item.distance * item.distance;
        }
        return inertia;
    }

    calculateTorques() {
        const cosAngle = Math.cos(this.angle);
        let net = this.externalTorque;
        let left = 0;
        let right = 0;

        for (const item of this.masses) {
            const torque = item.mass * this.gravity * item.distance * cosAngle;
            net += torque;
            if (item.distance < 0) {
                left += Math.abs(torque);
            } else if (item.distance > 0) {
                right += Math.abs(torque);
            }
        }

        return { net, left, right };
    }

    step(dt) {
        this.momentOfInertia = this.calculateMomentOfInertia();
        const torques = this.calculateTorques();
        this.netTorque = torques.net;
        this.leftTorque = torques.left;
        this.rightTorque = torques.right;

        // α = (τ_net / I) - damping * ω
        this.angularAcceleration =
            this.netTorque / this.momentOfInertia - this.damping * this.angularVelocity;

        // Semi-implicit Euler integration
        this.angularVelocity += this.angularAcceleration * dt;
        this.angle += this.angularVelocity * dt;

        // Physical workbench stop limits
        if (this.angle > this.maxAngle) {
            this.angle = this.maxAngle;
            if (this.angularVelocity > 0) this.angularVelocity = 0;
        } else if (this.angle < -this.maxAngle) {
            this.angle = -this.maxAngle;
            if (this.angularVelocity < 0) this.angularVelocity = 0;
        }

        // Prevent micro-jitter when settled near zero torque
        if (
            Math.abs(this.netTorque) < this.equilibriumTorqueThreshold &&
            Math.abs(this.angularVelocity) < 0.001
        ) {
            this.angularVelocity = 0;
        }
    }

    isBalanced() {
        return (
            Math.abs(this.angle) <= this.equilibriumAngleThreshold &&
            Math.abs(this.angularVelocity) <= this.equilibriumVelocityThreshold &&
            Math.abs(this.netTorque) <= this.equilibriumTorqueThreshold
        );
    }
}

/**
 * Catalog of metallic weight types with distinct masses, dimensions, and finishes.
 */
const WEIGHT_TYPES = Object.freeze({
    KG_1: {
        key: 'KG_1',
        mass: 1,
        label: '1 kg',
        width: 28,
        height: 32,
        colors: ['#e2e8f0', '#94a3b8', '#64748b', '#475569'],
    },
    KG_2: {
        key: 'KG_2',
        mass: 2,
        label: '2 kg',
        width: 34,
        height: 40,
        colors: ['#cbd5e1', '#64748b', '#334155', '#1e293b'],
    },
    KG_3: {
        key: 'KG_3',
        mass: 3,
        label: '3 kg',
        width: 38,
        height: 44,
        colors: ['#fed7aa', '#c2410c', '#9a3412', '#431407'],
    },
    KG_5: {
        key: 'KG_5',
        mass: 5,
        label: '5 kg',
        width: 44,
        height: 50,
        colors: ['#94a3b8', '#475569', '#1e293b', '#0f172a'],
    },
    KG_10: {
        key: 'KG_10',
        mass: 10,
        label: '10 kg',
        width: 52,
        height: 56,
        colors: ['#fef08a', '#ca8a04', '#854d0e', '#422006'],
    },
});

/**
 * Manages spawning, dragging, positioning, releasing, collision detection,
 * and beam interaction for all metallic weights.
 */
class WeightManager {
    constructor(canvasManager, environment, physics) {
        this.canvasManager = canvasManager;
        this.environment = environment;
        this.physics = physics;

        this.pixelsPerMeter =
            this.environment.beamLength / this.physics.beamLengthMeters;
        this.maxPlacementMeters = null;
        this.weights = [];
        this.nextId = 1;
        this.selectedWeight = null;
        this.draggedWeight = null;
        this.dragOffsetX = 0;
        this.dragOffsetY = 0;
        this.feedbackMessage = '';
        this.feedbackTimer = 0;

        this._onPointerDown = this._handlePointerDown.bind(this);
        this._onPointerMove = this._handlePointerMove.bind(this);
        this._onPointerUp = this._handlePointerUp.bind(this);

        const canvas = this.canvasManager.canvas;
        canvas.addEventListener('pointerdown', this._onPointerDown);
        window.addEventListener('pointermove', this._onPointerMove);
        window.addEventListener('pointerup', this._onPointerUp);
        window.addEventListener('pointercancel', this._onPointerUp);
    }

    clear() {
        this.weights = [];
        this.selectedWeight = null;
        this.draggedWeight = null;
        this.syncToPhysics();
    }

    setFeedback(message, duration = 1.6) {
        this.feedbackMessage = message;
        this.feedbackTimer = duration;
    }

    selectNext(direction = 1) {
        const selectable = this.weights.filter((w) => !w.locked);
        if (selectable.length === 0) {
            this.selectedWeight = null;
            return;
        }
        const idx = selectable.indexOf(this.selectedWeight);
        const nextIdx =
            idx === -1
                ? 0
                : (idx + direction + selectable.length) % selectable.length;
        this.selectedWeight = selectable[nextIdx];
    }

    spawnWeight(typeKey, x, y, options = {}) {
        const spec = WEIGHT_TYPES[typeKey] || WEIGHT_TYPES.KG_2;
        const weight = {
            id: this.nextId++,
            type: spec.key,
            mass: spec.mass,
            label: spec.label,
            width: spec.width,
            height: spec.height,
            colors: spec.colors,
            x,
            y,
            vx: 0,
            vy: 0,
            onBeam: Boolean(options.onBeam),
            beamDistance: options.beamDistance ?? null,
            locked: Boolean(options.locked),
            isDragging: false,
        };

        if (weight.onBeam && weight.beamDistance !== null) {
            this._snapToBeam(weight, weight.beamDistance);
        }

        this.weights.push(weight);
        this.syncToPhysics();
        return weight;
    }

    _handlePointerDown(event) {
        const pt = this.canvasManager.getLogicalPoint(event.clientX, event.clientY);

        // Hit-test from top-most weight down
        for (let i = this.weights.length - 1; i >= 0; i--) {
            const w = this.weights[i];
            if (w.locked) continue;

            const pos = this._getWorldCenter(w);
            const halfW = w.width / 2 + 6;
            const top = pos.y - w.height - 10;
            const bottom = pos.y + 6;

            if (
                pt.x >= pos.x - halfW &&
                pt.x <= pos.x + halfW &&
                pt.y >= top &&
                pt.y <= bottom
            ) {
                this.selectedWeight = w;
                this.draggedWeight = w;
                w.isDragging = true;
                w.onBeam = false;
                w.beamDistance = null;
                w.vx = 0;
                w.vy = 0;
                w.x = pos.x;
                w.y = pos.y;
                this.dragOffsetX = pos.x - pt.x;
                this.dragOffsetY = pos.y - pt.y;

                // Bring dragged weight to front
                this.weights.splice(i, 1);
                this.weights.push(w);
                this.syncToPhysics();
                break;
            }
        }
    }

    _handlePointerMove(event) {
        if (!this.draggedWeight) return;
        const pt = this.canvasManager.getLogicalPoint(event.clientX, event.clientY);
        const w = this.draggedWeight;

        const halfW = w.width / 2;
        w.x = Math.max(
            halfW + 10,
            Math.min(this.environment.width - halfW - 10, pt.x + this.dragOffsetX)
        );
        w.y = Math.max(
            w.height + 16,
            Math.min(this.environment.groundY, pt.y + this.dragOffsetY)
        );
    }

    _handlePointerUp() {
        if (!this.draggedWeight) return;
        const w = this.draggedWeight;
        w.isDragging = false;
        this.draggedWeight = null;

        // Check if released within beam drop zone
        const local = this._worldToBeamLocal(w.x, w.y);
        const halfBeam = this.environment.beamLength / 2 - w.width / 2 - 14;
        if (local.y >= -110 && local.y <= 30) {
            if (Math.abs(local.x) <= halfBeam) {
                const distanceMeters = this._resolveBeamOverlap(
                    w,
                    local.x / this.pixelsPerMeter
                );
                if (Math.abs(distanceMeters * this.pixelsPerMeter) <= halfBeam) {
                    this._snapToBeam(w, distanceMeters);
                    this.syncToPhysics();
                } else {
                    this.setFeedback('No space on beam at this position');
                }
            } else {
                this.setFeedback('Invalid placement: outside beam');
            }
        }
    }

    _getMaxBeamMeters(weight) {
        const physicalMax =
            (this.environment.beamLength / 2 - weight.width / 2 - 14) /
            this.pixelsPerMeter;
        if (this.maxPlacementMeters !== null) {
            return Math.min(physicalMax, this.maxPlacementMeters);
        }
        return physicalMax;
    }

    _snapToBeam(weight, distanceMeters) {
        const maxDist = this._getMaxBeamMeters(weight);
        weight.beamDistance = Math.max(-maxDist, Math.min(maxDist, distanceMeters));
        weight.onBeam = true;
        weight.vx = 0;
        weight.vy = 0;
    }

    _resolveBeamOverlap(movingWeight, targetDistMeters) {
        let dist = targetDistMeters;
        const minGapMeters = 0.04;

        for (const other of this.weights) {
            if (other === movingWeight || !other.onBeam) continue;
            const minSep =
                (movingWeight.width + other.width) / (2 * this.pixelsPerMeter) +
                minGapMeters;
            const delta = dist - other.beamDistance;
            if (Math.abs(delta) < minSep) {
                dist = other.beamDistance + (delta >= 0 ? minSep : -minSep);
            }
        }
        return dist;
    }

    _worldToBeamLocal(wx, wy) {
        const dx = wx - this.environment.pivotX;
        const dy = wy - this.environment.pivotY;
        const cos = Math.cos(-this.physics.angle);
        const sin = Math.sin(-this.physics.angle);
        return {
            x: dx * cos - dy * sin,
            y: dx * sin + dy * cos,
        };
    }

    _getWorldCenter(weight) {
        if (weight.onBeam && weight.beamDistance !== null) {
            const localX = weight.beamDistance * this.pixelsPerMeter;
            const localY = -this.environment.beamThickness / 2;
            const cos = Math.cos(this.physics.angle);
            const sin = Math.sin(this.physics.angle);
            return {
                x: this.environment.pivotX + localX * cos - localY * sin,
                y: this.environment.pivotY + localX * sin + localY * cos,
            };
        }
        return { x: weight.x, y: weight.y };
    }

    _handleKeyboardControls(dt, input) {
        if (!input) return;

        if (input.wasPressed('Tab')) {
            this.selectNext(1);
        }

        if (!this.selectedWeight) {
            const first = this.weights.find((w) => !w.locked);
            if (first && (input.isDown('ArrowLeft') || input.isDown('ArrowRight') || input.isDown('KeyA') || input.isDown('KeyD') || input.wasPressed('Space'))) {
                this.selectedWeight = first;
            }
        }

        const w = this.selectedWeight;
        if (!w || w.locked || w.isDragging) return;

        let moveDir = 0;
        if (input.isDown('ArrowLeft') || input.isDown('KeyA')) moveDir -= 1;
        if (input.isDown('ArrowRight') || input.isDown('KeyD')) moveDir += 1;

        if (moveDir !== 0) {
            const massScale = 1 / Math.sqrt(w.mass / 2);
            if (w.onBeam) {
                const maxDist = this._getMaxBeamMeters(w);
                const target = Math.max(
                    -maxDist,
                    Math.min(maxDist, w.beamDistance + moveDir * 1.4 * massScale * dt)
                );
                const resolved = this._resolveBeamOverlap(w, target);
                if (Math.abs(resolved) <= maxDist) {
                    w.beamDistance = resolved;
                    this.syncToPhysics();
                }
            } else if (w.y >= this.environment.groundY - 1) {
                const halfW = w.width / 2;
                const massScale = 1 / Math.sqrt(w.mass / 2);
                w.x = Math.max(
                    halfW + 16,
                    Math.min(this.environment.width - halfW - 16, w.x + moveDir * 340 * massScale * dt)
                );
            }
        }

        if (input.wasPressed('Space') || input.wasPressed('Enter')) {
            if (w.onBeam) {
                const pos = this._getWorldCenter(w);
                w.onBeam = false;
                w.beamDistance = null;
                w.x = pos.x;
                w.y = pos.y;
                w.vy = 0;
                this.syncToPhysics();
            } else {
                const halfBeam = this.environment.beamLength / 2 - w.width / 2 - 14;
                const rawMeters = (w.x - this.environment.pivotX) / this.pixelsPerMeter;
                const clampedMeters = Math.max(
                    -halfBeam / this.pixelsPerMeter,
                    Math.min(halfBeam / this.pixelsPerMeter, rawMeters)
                );
                const resolved = this._resolveBeamOverlap(w, clampedMeters);
                if (Math.abs(resolved * this.pixelsPerMeter) <= halfBeam) {
                    this._snapToBeam(w, resolved);
                    this.syncToPhysics();
                } else {
                    this.setFeedback('No space on beam at this position');
                }
            }
        }
    }

    update(dt, input) {
        if (this.feedbackTimer > 0) {
            this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);
        }

        this._handleKeyboardControls(dt, input);

        const gravityPx = this.physics.gravity * this.pixelsPerMeter;

        for (const w of this.weights) {
            if (w.isDragging || w.onBeam) continue;

            // Apply gravity to airborne weights
            if (w.y < this.environment.groundY) {
                w.vy += gravityPx * dt;
                w.y += w.vy * dt;

                // Check collision with beam top surface while falling
                const local = this._worldToBeamLocal(w.x, w.y);
                const halfBeam = this.environment.beamLength / 2 - w.width / 2 - 14;
                const beamTopY = -this.environment.beamThickness / 2;

                if (
                    w.vy > 0 &&
                    Math.abs(local.x) <= halfBeam &&
                    local.y >= beamTopY - 8 &&
                    local.y <= beamTopY + 18
                ) {
                    const dist = this._resolveBeamOverlap(
                        w,
                        local.x / this.pixelsPerMeter
                    );
                    this._snapToBeam(w, dist);
                    this.syncToPhysics();
                    continue;
                }

                // Ground collision
                if (w.y >= this.environment.groundY) {
                    w.y = this.environment.groundY;
                    w.vy = 0;
                }
            }
        }
    }

    syncToPhysics() {
        const beamMasses = this.weights
            .filter((w) => w.onBeam && w.beamDistance !== null)
            .map((w) => ({
                id: w.id,
                mass: w.mass,
                distance: w.beamDistance,
            }));
        this.physics.setMasses(beamMasses);
    }

    render(ctx) {
        // Draw placement guide if dragging over beam
        if (this.draggedWeight) {
            const local = this._worldToBeamLocal(
                this.draggedWeight.x,
                this.draggedWeight.y
            );
            const halfBeam =
                this.environment.beamLength / 2 - this.draggedWeight.width / 2 - 14;
            if (Math.abs(local.x) <= halfBeam && local.y >= -110 && local.y <= 30) {
                ctx.save();
                ctx.translate(this.environment.pivotX, this.environment.pivotY);
                ctx.rotate(this.physics.angle);
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(local.x, -this.environment.beamThickness / 2 - 10);
                ctx.lineTo(local.x, -this.environment.beamThickness / 2);
                ctx.stroke();
                ctx.restore();
            }
        }

        for (const w of this.weights) {
            const isSelected = w === this.selectedWeight;
            if (w.onBeam && w.beamDistance !== null) {
                ctx.save();
                ctx.translate(this.environment.pivotX, this.environment.pivotY);
                ctx.rotate(this.physics.angle);
                const localX = w.beamDistance * this.pixelsPerMeter;
                const localY = -this.environment.beamThickness / 2;
                this._drawWeightShape(ctx, localX, localY, w, false, isSelected);
                if (isSelected) {
                    ctx.fillStyle = '#38bdf8';
                    ctx.font = '600 11px monospace';
                    ctx.textAlign = 'center';
                    const sign = w.beamDistance >= 0 ? '+' : '';
                    ctx.fillText(
                        `${sign}${w.beamDistance.toFixed(2)} m`,
                        localX,
                        localY - w.height - 18
                    );
                }
                ctx.restore();
            } else {
                this._drawWeightShape(ctx, w.x, w.y, w, w.isDragging, isSelected);
            }
        }

        this._drawControlsBar(ctx);
        if (this.feedbackTimer > 0 && this.feedbackMessage) {
            this._drawFeedbackToast(ctx, this.feedbackMessage);
        }
    }

    _drawControlsBar(ctx) {
        ctx.save();
        ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
        ctx.font = '500 12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
            'Drag / Tap: Select & Move   |   ← → / A D: Shift   |   Space: Place / Drop   |   Tab: Next Weight',
            this.environment.width / 2,
            this.environment.height - 26
        );
        ctx.restore();
    }

    _drawFeedbackToast(ctx, message) {
        ctx.save();
        ctx.font = '600 13px system-ui, sans-serif';
        const padding = 20;
        const textW = ctx.measureText(message).width + padding * 2;
        const x = (this.environment.width - textW) / 2;
        const y = 72;

        ctx.fillStyle = 'rgba(127, 29, 29, 0.88)';
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
        ctx.lineWidth = 1.5;
        this.environment._roundRect(ctx, x, y, textW, 34, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fecaca';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(message, this.environment.width / 2, y + 17);
        ctx.restore();
    }

    _drawWeightShape(ctx, cx, bottomY, w, isDragging, isSelected) {
        ctx.save();

        // Contact or drop shadow
        ctx.fillStyle = isDragging ? 'rgba(0, 0, 0, 0.25)' : 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.ellipse(cx, bottomY + 2, w.width * 0.56, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Handle loop
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, bottomY - w.height - 4, w.width * 0.22, Math.PI, 0);
        ctx.stroke();

        // Metallic body gradient
        const metalGrad = ctx.createLinearGradient(
            cx - w.width / 2,
            bottomY - w.height,
            cx + w.width / 2,
            bottomY
        );
        metalGrad.addColorStop(0, w.colors[0]);
        metalGrad.addColorStop(0.35, w.colors[1]);
        metalGrad.addColorStop(0.8, w.colors[2]);
        metalGrad.addColorStop(1, w.colors[3]);

        ctx.fillStyle = metalGrad;
        this.environment._roundRect(
            ctx,
            cx - w.width / 2,
            bottomY - w.height,
            w.width,
            w.height,
            6
        );
        ctx.fill();

        ctx.strokeStyle = isDragging || isSelected
            ? 'rgba(56, 189, 248, 0.95)'
            : 'rgba(241, 245, 249, 0.3)';
        ctx.lineWidth = isDragging || isSelected ? 2.5 : 1;
        ctx.stroke();

        // Engraved label
        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(w.label, cx, bottomY - w.height / 2 + 2);

        ctx.restore();
    }

    destroy() {
        const canvas = this.canvasManager.canvas;
        canvas.removeEventListener('pointerdown', this._onPointerDown);
        window.removeEventListener('pointermove', this._onPointerMove);
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('pointercancel', this._onPointerUp);
    }
}

const BALANCE_ZONE = Object.freeze({
    SAFE: 'SAFE',
    WARNING: 'WARNING',
    CRITICAL: 'CRITICAL',
});

/**
 * Monitors beam angle, angular velocity, and net torque to classify
 * safe/warning/critical zones, reward stable equilibrium, and detect tilt failure.
 */
class BalanceMonitor {
    constructor(physics, weightManager, options = {}) {
        this.physics = physics;
        this.weightManager = weightManager;

        this.safeMaxDeg = options.safeMaxDeg ?? 3.0;
        this.warningMaxDeg = options.warningMaxDeg ?? 10.0;
        this.holdDuration = options.holdDuration ?? 2.0;
        this.criticalLimitDuration = options.criticalLimitDuration ?? 2.5;

        this.reset();
    }

    reset() {
        this.zone = BALANCE_ZONE.SAFE;
        this.angleDeg = 0;
        this.holdTimer = 0;
        this.criticalTimer = 0;
        this.equilibriumAchieved = false;
        this.failed = false;
    }

    update(dt) {
        if (this.equilibriumAchieved || this.failed) return;

        this.angleDeg = (this.physics.angle * 180) / Math.PI;
        const absDeg = Math.abs(this.angleDeg);

        if (absDeg <= this.safeMaxDeg) {
            this.zone = BALANCE_ZONE.SAFE;
            this.criticalTimer = Math.max(0, this.criticalTimer - dt * 2);
        } else if (absDeg <= this.warningMaxDeg) {
            this.zone = BALANCE_ZONE.WARNING;
            this.criticalTimer = Math.max(0, this.criticalTimer - dt);
        } else {
            this.zone = BALANCE_ZONE.CRITICAL;
            this.criticalTimer += dt;
            if (this.criticalTimer >= this.criticalLimitDuration) {
                this.failed = true;
            }
        }

        const hasBeamWeights = this.weightManager.weights.some((w) => w.onBeam);
        if (hasBeamWeights && this.physics.isBalanced()) {
            this.holdTimer += dt;
            if (this.holdTimer >= this.holdDuration) {
                this.equilibriumAchieved = true;
            }
        } else {
            this.holdTimer = Math.max(0, this.holdTimer - dt * 1.5);
        }
    }

    render(ctx, canvasWidth) {
        const panelW = 260;
        const panelH = 86;
        const x = (canvasWidth - panelW) / 2;
        const y = 16;

        const zoneColors = {
            [BALANCE_ZONE.SAFE]: { bg: 'rgba(16, 185, 129, 0.18)', border: '#10b981', text: '#6ee7b7' },
            [BALANCE_ZONE.WARNING]: { bg: 'rgba(245, 158, 11, 0.18)', border: '#f59e0b', text: '#fcd34d' },
            [BALANCE_ZONE.CRITICAL]: { bg: 'rgba(239, 68, 68, 0.22)', border: '#ef4444', text: '#fca5a5' },
        };
        const palette = zoneColors[this.zone];

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x, y, panelW, panelH, 8);
        ctx.fill();
        ctx.stroke();

        // Zone badge
        ctx.fillStyle = palette.bg;
        ctx.beginPath();
        ctx.roundRect(x + 12, y + 10, 86, 22, 4);
        ctx.fill();

        ctx.fillStyle = palette.text;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.zone, x + 55, y + 21);

        // Live telemetry + balance percentage
        const balancePct = Math.round(
            Math.max(0, 1 - Math.abs(this.physics.angle) / this.physics.maxAngle) * 100
        );
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '600 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(
            `${this.angleDeg.toFixed(1)}°  (${balancePct}%)`,
            x + panelW - 12,
            y + 21
        );

        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'left';
        ctx.fillText(
            `τ: ${this.physics.netTorque.toFixed(2)} N·m   ω: ${this.physics.angularVelocity.toFixed(2)} rad/s`,
            x + 12,
            y + 48
        );

        // Progress bar (equilibrium hold or critical countdown)
        const barX = x + 12;
        const barY = y + 66;
        const barW = panelW - 24;
        const barH = 7;

        ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
        ctx.fillRect(barX, barY, barW, barH);

        if (this.zone === BALANCE_ZONE.CRITICAL) {
            const ratio = Math.min(1, this.criticalTimer / this.criticalLimitDuration);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(barX, barY, barW * ratio, barH);
        } else {
            const ratio = Math.min(1, this.holdTimer / this.holdDuration);
            ctx.fillStyle = '#10b981';
            ctx.fillRect(barX, barY, barW * ratio, barH);
        }

        ctx.restore();
    }
}

/**
 * Manages moving obstacles with configurable paths, speeds, warning indicators,
 * and AABB sprite collision detection against weights.
 */
class BlockerManager {
    constructor(environment, weightManager) {
        this.environment = environment;
        this.weightManager = weightManager;
        this.blockers = [];
        this.pulseTime = 0;
    }

    clear() {
        this.blockers = [];
    }

    setBlockers(configs = []) {
        this.blockers = configs.map((cfg) => ({
            path: cfg.path || 'horizontal',
            x: cfg.x,
            y: cfg.y,
            min: cfg.min,
            max: cfg.max,
            speed: cfg.speed ?? 100,
            dir: 1,
            width: cfg.width ?? 40,
            height: cfg.height ?? 30,
        }));
    }

    update(dt) {
        this.pulseTime += dt;

        for (const b of this.blockers) {
            if (b.path === 'horizontal') {
                b.x += b.dir * b.speed * dt;
                if (b.x >= b.max) {
                    b.x = b.max;
                    b.dir = -1;
                } else if (b.x <= b.min) {
                    b.x = b.min;
                    b.dir = 1;
                }
            } else if (b.path === 'vertical') {
                b.y += b.dir * b.speed * dt;
                if (b.y >= b.max) {
                    b.y = b.max;
                    b.dir = -1;
                } else if (b.y <= b.min) {
                    b.y = b.min;
                    b.dir = 1;
                }
            }
        }

        this._checkCollisions();
    }

    _checkCollisions() {
        if (this.blockers.length === 0) return;

        for (const b of this.blockers) {
            const bLeft = b.x - b.width / 2;
            const bRight = b.x + b.width / 2;
            const bTop = b.y - b.height / 2;
            const bBottom = b.y + b.height / 2;

            for (const w of this.weightManager.weights) {
                if (w.locked) continue;

                const pos = this.weightManager._getWorldCenter(w);
                const wLeft = pos.x - w.width / 2;
                const wRight = pos.x + w.width / 2;
                const wTop = pos.y - w.height;
                const wBottom = pos.y;

                const overlaps =
                    bLeft < wRight &&
                    bRight > wLeft &&
                    bTop < wBottom &&
                    bBottom > wTop;

                if (overlaps) {
                    if (w.isDragging) {
                        w.isDragging = false;
                        if (this.weightManager.draggedWeight === w) {
                            this.weightManager.draggedWeight = null;
                        }
                    }
                    if (w.onBeam) {
                        w.onBeam = false;
                        w.beamDistance = null;
                        w.x = pos.x;
                        w.y = pos.y;
                        this.weightManager.syncToPhysics();
                    }
                    w.vy = 140;
                    w.x += b.dir * 24;
                    this.weightManager.setFeedback('Hit by moving blocker!');
                }
            }
        }
    }

    render(ctx) {
        for (const b of this.blockers) {
            this._drawPathIndicator(ctx, b);
            this._drawBlockerSprite(ctx, b);
        }
    }

    _drawPathIndicator(ctx, b) {
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        if (b.path === 'horizontal') {
            ctx.moveTo(b.min, b.y);
            ctx.lineTo(b.max, b.y);
        } else {
            ctx.moveTo(b.x, b.min);
            ctx.lineTo(b.x, b.max);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // End-point warning markers
        ctx.fillStyle = 'rgba(248, 113, 113, 0.45)';
        if (b.path === 'horizontal') {
            ctx.beginPath();
            ctx.arc(b.min, b.y, 4, 0, Math.PI * 2);
            ctx.arc(b.max, b.y, 4, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.beginPath();
            ctx.arc(b.x, b.min, 4, 0, Math.PI * 2);
            ctx.arc(b.x, b.max, 4, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    _drawBlockerSprite(ctx, b) {
        ctx.save();
        const x = b.x - b.width / 2;
        const y = b.y - b.height / 2;

        // Body
        ctx.fillStyle = '#7f1d1d';
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 2;
        this.environment._roundRect(ctx, x, y, b.width, b.height, 6);
        ctx.fill();
        ctx.stroke();

        // Pulsing warning light
        const pulse = 0.55 + 0.45 * Math.sin(this.pulseTime * 8);
        ctx.fillStyle = `rgba(252, 165, 165, ${pulse})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}

/**
 * Schedules and previews falling weight drops for levels with dynamic mass arrivals.
 */
class FallingWeightScheduler {
    constructor(weightManager) {
        this.weightManager = weightManager;
        this.pattern = [];
        this.elapsed = 0;
        this.spawnedIndices = new Set();
    }

    setPattern(pattern = []) {
        this.pattern = pattern;
        this.elapsed = 0;
        this.spawnedIndices.clear();
    }

    update(dt) {
        if (this.pattern.length === 0) return;
        this.elapsed += dt;

        for (let i = 0; i < this.pattern.length; i++) {
            if (this.spawnedIndices.has(i)) continue;
            const entry = this.pattern[i];
            if (this.elapsed >= entry.delay) {
                this.spawnedIndices.add(i);
                const w = this.weightManager.spawnWeight(entry.type, entry.x, 82, {
                    onBeam: false,
                    locked: false,
                });
                w.vy = 40;
            }
        }
    }

    render(ctx) {
        if (this.pattern.length === 0) return;

        ctx.save();
        for (let i = 0; i < this.pattern.length; i++) {
            if (this.spawnedIndices.has(i)) continue;
            const entry = this.pattern[i];
            const timeUntil = entry.delay - this.elapsed;
            if (timeUntil > 0 && timeUntil <= 1.2) {
                const spec = WEIGHT_TYPES[entry.type] || WEIGHT_TYPES.KG_2;
                ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
                ctx.font = '700 12px system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(`▼ ${spec.label}`, entry.x, 72);
            }
        }
        ctx.restore();
    }
}

/**
 * Manages swinging pendulum obstacles with configurable amplitude, frequency,
 * warning arcs, and circle-vs-AABB collision detection against weights.
 */
class PendulumManager {
    constructor(weightManager) {
        this.weightManager = weightManager;
        this.pendulums = [];
        this.elapsed = 0;
    }

    setPendulums(configs = []) {
        this.elapsed = 0;
        this.pendulums = configs.map((cfg) => ({
            pivotX: cfg.pivotX,
            pivotY: cfg.pivotY,
            length: cfg.length ?? 260,
            amplitude: cfg.amplitude ?? 0.5,
            frequency: cfg.frequency ?? 2.2,
            phase: cfg.phase ?? 0,
            bobRadius: cfg.bobRadius ?? 20,
            angle: 0,
            bobX: cfg.pivotX,
            bobY: cfg.pivotY + (cfg.length ?? 260),
        }));
    }

    update(dt) {
        if (this.pendulums.length === 0) return;
        this.elapsed += dt;

        for (const p of this.pendulums) {
            p.angle = p.amplitude * Math.sin(p.frequency * this.elapsed + p.phase);
            p.bobX = p.pivotX + Math.sin(p.angle) * p.length;
            p.bobY = p.pivotY + Math.cos(p.angle) * p.length;
        }

        this._checkCollisions();
    }

    _checkCollisions() {
        for (const p of this.pendulums) {
            for (const w of this.weightManager.weights) {
                if (w.locked) continue;

                const pos = this.weightManager._getWorldCenter(w);
                const wLeft = pos.x - w.width / 2;
                const wRight = pos.x + w.width / 2;
                const wTop = pos.y - w.height;
                const wBottom = pos.y;

                const closestX = Math.max(wLeft, Math.min(p.bobX, wRight));
                const closestY = Math.max(wTop, Math.min(p.bobY, wBottom));
                const dx = p.bobX - closestX;
                const dy = p.bobY - closestY;

                if (dx * dx + dy * dy <= p.bobRadius * p.bobRadius) {
                    if (w.isDragging) {
                        w.isDragging = false;
                        if (this.weightManager.draggedWeight === w) {
                            this.weightManager.draggedWeight = null;
                        }
                    }
                    if (w.onBeam) {
                        w.onBeam = false;
                        w.beamDistance = null;
                        w.x = pos.x;
                        w.y = pos.y;
                        this.weightManager.syncToPhysics();
                    }
                    w.vy = 140;
                    w.x += p.bobX < pos.x ? 26 : -26;
                    this.weightManager.setFeedback('Hit by swinging pendulum!');
                }
            }
        }
    }

    render(ctx) {
        for (const p of this.pendulums) {
            ctx.save();

            // Swing arc warning indicator
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.22)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.arc(
                p.pivotX,
                p.pivotY,
                p.length,
                Math.PI / 2 - p.amplitude,
                Math.PI / 2 + p.amplitude
            );
            ctx.stroke();
            ctx.setLineDash([]);

            // Rod
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(p.pivotX, p.pivotY);
            ctx.lineTo(p.bobX, p.bobY);
            ctx.stroke();

            // Pivot anchor
            ctx.fillStyle = '#94a3b8';
            ctx.beginPath();
            ctx.arc(p.pivotX, p.pivotY, 5, 0, Math.PI * 2);
            ctx.fill();

            // Pendulum bob
            const bobGrad = ctx.createRadialGradient(
                p.bobX - 5,
                p.bobY - 5,
                2,
                p.bobX,
                p.bobY,
                p.bobRadius
            );
            bobGrad.addColorStop(0, '#fca5a5');
            bobGrad.addColorStop(0.5, '#b91c1c');
            bobGrad.addColorStop(1, '#450a0a');

            ctx.fillStyle = bobGrad;
            ctx.beginPath();
            ctx.arc(p.bobX, p.bobY, p.bobRadius, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(254, 202, 202, 0.65)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.restore();
        }
    }
}

/**
 * Manages a rotating auxiliary platform that shifts balance conditions
 * via dynamic external torque and checks collision with nearby weights.
 */
class RotatingPlatformManager {
    constructor(physics, weightManager) {
        this.physics = physics;
        this.weightManager = weightManager;
        this.config = null;
        this.angle = 0;
    }

    setPlatform(config = null) {
        this.config = config;
        this.angle = 0;
        if (!config) {
            this.audio.update(dt);
        this.effects.update(dt);
        this.physics.externalTorque = 0;
        }
    }

    update(dt) {
        if (!this.config) return;

        this.angle += this.config.angularSpeed * dt;
        this.physics.externalTorque +=
            this.config.torqueAmplitude * Math.sin(this.angle);

        // Check collision between rotating bar ends and dragged/airborne weights
        const halfLen = this.config.length / 2;
        const cos = Math.cos(this.angle);
        const sin = Math.sin(this.angle);

        for (const w of this.weightManager.weights) {
            if (w.locked) continue;
            const pos = this.weightManager._getWorldCenter(w);
            const dx = pos.x - this.config.pivotX;
            const dy = pos.y - w.height / 2 - this.config.pivotY;
            const localX = dx * cos + dy * sin;
            const localY = -dx * sin + dy * cos;

            if (
                Math.abs(localX) <= halfLen + w.width / 2 &&
                Math.abs(localY) <= 10 + w.height / 2
            ) {
                if (w.isDragging) {
                    w.isDragging = false;
                    if (this.weightManager.draggedWeight === w) {
                        this.weightManager.draggedWeight = null;
                    }
                    w.vy = 120;
                    this.weightManager.setFeedback('Blocked by rotating platform!');
                }
            }
        }
    }

    render(ctx) {
        if (!this.config) return;
        const { pivotX, pivotY, length } = this.config;

        ctx.save();
        ctx.translate(pivotX, pivotY);
        ctx.rotate(this.angle);

        // Rotating platform bar
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-length / 2, -8, length, 16, 6);
        ctx.fill();
        ctx.stroke();

        // Center hub
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}

/**
 * Manages dynamic environmental wind forces, gusts, streak particles,
 * and wind influence on the beam and airborne weights.
 */
class WindManager {
    constructor(environment, physics, weightManager) {
        this.environment = environment;
        this.physics = physics;
        this.weightManager = weightManager;
        this.config = null;
        this.elapsed = 0;
        this.currentWind = 0;
        this.particles = [];
    }

    setWind(config = null) {
        this.config = config;
        this.elapsed = 0;
        this.currentWind = 0;
        if (!config) {
            this.particles = [];
            return;
        }

        this.particles = Array.from({ length: 35 }, () => ({
            x: Math.random() * this.environment.width,
            y: 70 + Math.random() * (this.environment.groundY - 90),
            len: 20 + Math.random() * 35,
            alpha: 0.12 + Math.random() * 0.25,
        }));
    }

    update(dt) {
        if (!this.config) return;

        this.elapsed += dt;
        this.currentWind =
            this.config.baseStrength +
            this.config.gustAmplitude * Math.sin(this.config.frequency * this.elapsed);

        // Influence beam torque
        this.physics.externalTorque += this.currentWind * 2.2;

        // Influence airborne weights
        for (const w of this.weightManager.weights) {
            if (!w.onBeam && !w.isDragging && w.y < this.environment.groundY) {
                w.x += this.currentWind * 14 * dt;
            }
        }

        // Update wind streak particles
        const speed = this.currentWind * 95;
        for (const p of this.particles) {
            p.x += speed * dt;
            if (p.x > this.environment.width + 50) p.x = -50;
            if (p.x < -50) p.x = this.environment.width + 50;
        }
    }

    render(ctx) {
        if (!this.config) return;

        ctx.save();
        for (const p of this.particles) {
            ctx.strokeStyle = `rgba(186, 230, 253, ${p.alpha})`;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.len * Math.sign(this.currentWind || 1), p.y);
            ctx.stroke();
        }

        // Wind indicator in top-right below timer
        const arrow = this.currentWind >= 0 ? '→' : '←';
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '600 12px monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(
            `WIND: ${arrow} ${Math.abs(this.currentWind).toFixed(1)} m/s`,
            this.environment.width - 24,
            62
        );
        ctx.restore();
    }
}

/**
 * Web Audio API sound & ambient music manager with mute and volume controls.
 */
class AudioManager {
    constructor() {
        this.ctx = null;
        this.masterGain = null;
        this.muted = false;
        this.volume = 0.45;
        this.musicEnabled = true;
        this.musicInterval = null;
        this.warningCooldown = 0;

        this._unlock = this.unlock.bind(this);
        window.addEventListener('pointerdown', this._unlock, { once: true });
        window.addEventListener('keydown', this._unlock, { once: true });
    }

    unlock() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.muted ? 0 : this.volume;
            this.masterGain.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        if (this.musicEnabled && !this.musicInterval) {
            this._startAmbientMusic();
        }
    }

    toggleMute() {
        this.muted = !this.muted;
        if (this.masterGain && this.ctx) {
            this.masterGain.gain.setValueAtTime(
                this.muted ? 0 : this.volume,
                this.ctx.currentTime
            );
        }
        return this.muted;
    }

    toggleMusic() {
        this.musicEnabled = !this.musicEnabled;
        if (this.musicEnabled) {
            this._startAmbientMusic();
        } else {
            this._stopAmbientMusic();
        }
        return this.musicEnabled;
    }

    _playTone(freqStart, freqEnd, duration, type = 'sine', gainPeak = 0.18, delay = 0) {
        if (!this.ctx || !this.masterGain || this.muted) return;
        const now = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, now);
        if (freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
        }

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    playPickup() {
        this._playTone(380, 620, 0.09, 'triangle', 0.14);
    }

    playPlace() {
        this._playTone(190, 95, 0.12, 'sine', 0.22);
    }

    playCollision() {
        this._playTone(240, 110, 0.18, 'sawtooth', 0.16);
    }

    playWarning() {
        if (this.warningCooldown > 0) return;
        this.warningCooldown = 0.85;
        this._playTone(680, 680, 0.1, 'sine', 0.1);
    }

    playVictory() {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, i) => {
            this._playTone(n, n, 0.22, 'triangle', 0.16, i * 0.09);
        });
    }

    playFailure() {
        this._playTone(300, 130, 0.35, 'sawtooth', 0.16);
    }

    update(dt) {
        if (this.warningCooldown > 0) {
            this.warningCooldown = Math.max(0, this.warningCooldown - dt);
        }
    }

    _startAmbientMusic() {
        if (this.musicInterval || !this.ctx) return;
        const chord = [130.81, 164.81, 196.0, 246.94];
        let step = 0;
        this.musicInterval = setInterval(() => {
            if (!this.musicEnabled || this.muted || !this.ctx) return;
            const note = chord[step % chord.length];
            this._playTone(note, note, 1.4, 'sine', 0.03);
            step++;
        }, 1600);
    }

    _stopAmbientMusic() {
        if (this.musicInterval) {
            clearInterval(this.musicInterval);
            this.musicInterval = null;
        }
    }

    destroy() {
        this._stopAmbientMusic();
        window.removeEventListener('pointerdown', this._unlock);
        window.removeEventListener('keydown', this._unlock);
        if (this.ctx) {
            this.ctx.close().catch(() => {});
        }
    }
}

/**
 * Manages lightweight particle bursts, ambient lab dust motes,
 * glowing pivot balance aura, and level transition fades.
 */
class EffectsManager {
    constructor(environment) {
        this.environment = environment;
        this.particles = [];
        this.transitionAlpha = 0;
        this.time = 0;
        this.motes = Array.from({ length: 18 }, () => ({
            x: Math.random() * environment.width,
            y: 40 + Math.random() * (environment.groundY - 60),
            r: 1 + Math.random() * 1.8,
            speedY: -6 - Math.random() * 10,
            alpha: 0.1 + Math.random() * 0.2,
        }));
    }

    triggerTransition() {
        this.transitionAlpha = 1.0;
    }

    emitBurst(x, y, color = '#38bdf8', count = 12) {
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
            const speed = 50 + Math.random() * 110;
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 40,
                life: 0.45 + Math.random() * 0.25,
                maxLife: 0.7,
                size: 2.5 + Math.random() * 2.5,
                color,
            });
        }
        if (this.particles.length > 120) {
            this.particles.splice(0, this.particles.length - 120);
        }
    }

    update(dt) {
        this.time += dt;
        if (this.transitionAlpha > 0) {
            this.transitionAlpha = Math.max(0, this.transitionAlpha - dt * 2.8);
        }

        for (const m of this.motes) {
            m.y += m.speedY * dt;
            if (m.y < 20) {
                m.y = this.environment.groundY - 20;
                m.x = Math.random() * this.environment.width;
            }
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 260 * dt;
            p.life -= dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }

    renderBackgroundMotes(ctx) {
        ctx.save();
        for (const m of this.motes) {
            ctx.fillStyle = `rgba(186, 230, 253, ${m.alpha})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }

    renderPivotGlow(ctx, zone, isBalanced) {
        const color = isBalanced
            ? '16, 185, 129'
            : zone === BALANCE_ZONE.CRITICAL
                ? '239, 68, 68'
                : zone === BALANCE_ZONE.WARNING
                    ? '245, 158, 11'
                    : '56, 189, 248';
        const pulse = 0.22 + 0.1 * Math.sin(this.time * 4);

        ctx.save();
        const grad = ctx.createRadialGradient(
            this.environment.pivotX,
            this.environment.pivotY,
            6,
            this.environment.pivotX,
            this.environment.pivotY,
            64
        );
        grad.addColorStop(0, `rgba(${color}, ${pulse})`);
        grad.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(this.environment.pivotX, this.environment.pivotY, 64, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    renderForeground(ctx) {
        ctx.save();
        for (const p of this.particles) {
            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x, p.y, p.size, p.size);
        }
        ctx.globalAlpha = 1;

        if (this.transitionAlpha > 0) {
            ctx.fillStyle = `rgba(2, 6, 23, ${this.transitionAlpha})`;
            ctx.fillRect(0, 0, this.environment.width, this.environment.height);
        }
        ctx.restore();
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
        this.physics = new BeamPhysics();
        this.environment = new LabEnvironment(
            CONFIG.LOGICAL_WIDTH,
            CONFIG.LOGICAL_HEIGHT
        );
        this.weightManager = new WeightManager(
            this.canvasManager,
            this.environment,
            this.physics
        );
        this.balanceMonitor = new BalanceMonitor(
            this.physics,
            this.weightManager
        );
        this.blockerManager = new BlockerManager(
            this.environment,
            this.weightManager
        );
        this.fallingScheduler = new FallingWeightScheduler(this.weightManager);
        this.audio = new AudioManager();
        this.effects = new EffectsManager(this.environment);
        this.pendulumManager = new PendulumManager(this.weightManager);
        this.rotatingPlatformManager = new RotatingPlatformManager(
            this.physics,
            this.weightManager
        );
        this.windManager = new WindManager(
            this.environment,
            this.physics,
            this.weightManager
        );

        this.state = GAME_STATE.READY;
        this.running = false;
        this.rafId = null;
        this.lastTimestamp = 0;
        this.accumulator = 0;

        this.showLevelSelect = false;
        this.victoryParticles = [];
        this.score = 0;
        this.lastScoreBreakdown = null;
        this._onCanvasClick = this._handleCanvasClick.bind(this);
        this.canvasManager.canvas.addEventListener('click', this._onCanvasClick);

        this._tick = this._loop.bind(this);
        this._initMenus();
        this.state = GAME_STATE.READY;
        this._syncMenus();
    }

    _initMenus() {
        this.ui = {
            btnPause: document.getElementById('btn-pause'),
            menuMain: document.getElementById('menu-main'),
            menuPause: document.getElementById('menu-pause'),
            menuInstructions: document.getElementById('menu-instructions'),
            menuSettings: document.getElementById('menu-settings'),
            btnToggleMute: document.getElementById('btn-toggle-mute'),
            btnToggleMusic: document.getElementById('btn-toggle-music'),
        };

        document.getElementById('btn-play')?.addEventListener('click', () => {
            this.loadLevel(this.levels.unlockedMaxIndex);
            this._syncMenus();
        });
        document.getElementById('btn-levels')?.addEventListener('click', () => {
            this.showLevelSelect = true;
            this._syncMenus();
        });
        document.getElementById('btn-instructions')?.addEventListener('click', () => {
            this.ui.menuMain?.classList.add('hidden');
            this.ui.menuInstructions?.classList.remove('hidden');
        });
        document.getElementById('btn-inst-back')?.addEventListener('click', () => {
            this.ui.menuInstructions?.classList.add('hidden');
            this.ui.menuMain?.classList.remove('hidden');
        });
        document.getElementById('btn-settings')?.addEventListener('click', () => {
            this.ui.menuMain?.classList.add('hidden');
            this.ui.menuSettings?.classList.remove('hidden');
        });
        document.getElementById('btn-set-back')?.addEventListener('click', () => {
            this.ui.menuSettings?.classList.add('hidden');
            this.ui.menuMain?.classList.remove('hidden');
        });
        this.ui.btnToggleMute?.addEventListener('click', () => {
            const muted = this.audio.toggleMute();
            this.ui.btnToggleMute.textContent = `Sound: ${muted ? 'OFF' : 'ON'}`;
        });
        this.ui.btnToggleMusic?.addEventListener('click', () => {
            const on = this.audio.toggleMusic();
            this.ui.btnToggleMusic.textContent = `Music: ${on ? 'ON' : 'OFF'}`;
        });
        document.getElementById('btn-reset-progress')?.addEventListener('click', () => {
            this.levels.unlockedMaxIndex = 0;
            this.levels.completedLevels.clear();
            this.levels.bestScore = 0;
            this.levels.levelBestScores = {};
            this.levels.saveProgress();
            this.score = 0;
            this.weightManager.setFeedback('Progress reset');
        });
        this.ui.btnPause?.addEventListener('click', () => this.togglePause());
        document.getElementById('btn-resume')?.addEventListener('click', () => this.togglePause());
        document.getElementById('btn-restart')?.addEventListener('click', () => {
            this.loadLevel(this.levels.currentIndex);
            this._syncMenus();
        });
        document.getElementById('btn-pause-levels')?.addEventListener('click', () => {
            this.showLevelSelect = true;
            this._syncMenus();
        });
        document.getElementById('btn-main-menu')?.addEventListener('click', () => {
            this.state = GAME_STATE.READY;
            this._syncMenus();
        });
    }

    togglePause() {
        if (this.state === GAME_STATE.PLAYING) {
            this.state = GAME_STATE.PAUSED;
        } else if (this.state === GAME_STATE.PAUSED) {
            this.state = GAME_STATE.PLAYING;
        }
        this._syncMenus();
    }

    _syncMenus() {
        if (!this.ui) return;
        const hideAll = () => {
            this.ui.menuMain?.classList.add('hidden');
            this.ui.menuPause?.classList.add('hidden');
            this.ui.menuInstructions?.classList.add('hidden');
            this.ui.menuSettings?.classList.add('hidden');
        };
        hideAll();
        this.ui.btnPause?.classList.toggle('hidden', this.state !== GAME_STATE.PLAYING);
        if (this.showLevelSelect) return;
        if (this.state === GAME_STATE.READY) {
            this.ui.menuMain?.classList.remove('hidden');
        } else if (this.state === GAME_STATE.PAUSED) {
            this.ui.menuPause?.classList.remove('hidden');
        }
    }

    _handleCanvasClick(event) {
        if (!this.showLevelSelect) return;
        const pt = this.canvasManager.getLogicalPoint(event.clientX, event.clientY);

        const cols = 5;
        const cardW = 190;
        const cardH = 100;
        const gap = 20;
        const startX = (CONFIG.LOGICAL_WIDTH - (cols * cardW + (cols - 1) * gap)) / 2;
        const startY = 210;

        for (let i = 0; i < this.levels.totalLevels; i++) {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = startX + col * (cardW + gap);
            const y = startY + row * (cardH + gap);

            if (pt.x >= x && pt.x <= x + cardW && pt.y >= y && pt.y <= y + cardH) {
                if (this.levels.isUnlocked(i)) {
                    this.showLevelSelect = false;
                    this.loadLevel(i);
                } else {
                    this.weightManager.setFeedback('Complete previous level to unlock!');
                }
                break;
            }
        }
    }

    loadLevel(index) {
        if (!this.levels.setLevel(index)) return;
        const level = this.levels.getCurrentLevel();

        this.physics.reset();
        this.physics.equilibriumAngleThreshold =
            level.equilibriumAngleThreshold ?? 0.015;
        this.physics.equilibriumTorqueThreshold =
            level.equilibriumTorqueThreshold ?? 0.15;

        this.weightManager.clear();
        this.weightManager.maxPlacementMeters = level.usableHalfSpanMeters ?? null;

        this.balanceMonitor.reset();
        this.balanceMonitor.holdDuration = level.holdDuration ?? 2.0;
        this.balanceMonitor.criticalLimitDuration =
            level.criticalLimitDuration ?? 2.5;
        this.levelTimer = level.timeLimit ?? Infinity;

        this.blockerManager.setBlockers(level.blockers || []);
        this.fallingScheduler.setPattern(level.fallingPattern || []);
        this.victoryParticles = [];
        this.effects.triggerTransition();
        this.pendulumManager.setPendulums(level.pendulums || []);
        this.rotatingPlatformManager.setPlatform(level.rotatingPlatform || null);
        this.windManager.setWind(level.windConfig || null);

        for (const lw of level.lockedWeights || []) {
            this.weightManager.spawnWeight(lw.type, 0, 0, {
                onBeam: true,
                beamDistance: lw.beamDistance,
                locked: true,
            });
        }

        for (const mw of level.movableWeights || []) {
            this.weightManager.spawnWeight(mw.type, mw.x, mw.y, {
                onBeam: false,
                locked: false,
            });
        }

        this.state = GAME_STATE.PLAYING;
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

    update(dt) {
        if (this.input.wasPressed('Escape')) {
            this.togglePause();
        }
        if (this.input.wasPressed('KeyM')) {
            this.audio.toggleMute();
        }
        if (this.input.wasPressed('KeyB')) {
            this.audio.toggleMusic();
        }
        if (this.input.wasPressed('KeyL')) {
            this.showLevelSelect = !this.showLevelSelect;
            this._syncMenus();
        }

        if (this.showLevelSelect) return;

        if (this.input.wasPressed('KeyR')) {
            this.loadLevel(this.levels.currentIndex);
            return;
        }

        if (
            this.state === GAME_STATE.LEVEL_COMPLETE &&
            this.input.wasPressed('KeyN') &&
            this.levels.hasNextLevel()
        ) {
            const nextLevel = this.levels.levels[this.levels.currentIndex + 1];
            if (nextLevel && nextLevel.configured) {
                this.loadLevel(this.levels.currentIndex + 1);
                return;
            }
        }

        if (this.state === GAME_STATE.LEVEL_COMPLETE && this.levels.currentIndex === 9) {
            for (const p of this.victoryParticles) {
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                p.vy += 180 * dt;
                if (p.y > CONFIG.LOGICAL_HEIGHT) {
                    p.y = -10;
                    p.vy = 40 + Math.random() * 80;
                }
            }
        }

        if (this.state !== GAME_STATE.PLAYING) return;

        if (Number.isFinite(this.levelTimer)) {
            this.levelTimer = Math.max(0, this.levelTimer - dt);
            if (this.levelTimer <= 0) {
                this.state = GAME_STATE.GAME_OVER;
                return;
            }
        }

        this.audio.update(dt);
        this.effects.update(dt);
        this.physics.externalTorque = 0;
        this.fallingScheduler.update(dt);
        this.weightManager.update(dt, this.input);
        this.blockerManager.update(dt);
        this.pendulumManager.update(dt);
        this.rotatingPlatformManager.update(dt);
        this.windManager.update(dt);
        this.physics.step(dt);
        this.balanceMonitor.update(dt);

        if (this.balanceMonitor.zone === BALANCE_ZONE.CRITICAL) {
            this.audio.playWarning();
        }

        if (this.balanceMonitor.equilibriumAchieved) {
            this.audio.playVictory();
            const level = this.levels.getCurrentLevel();
            this.levels.markCompleted(this.levels.currentIndex);

            const basePoints = 500;
            const accuracyBonus = Math.round(
                Math.max(0, 1 - Math.abs(this.physics.angle) / this.physics.maxAngle) * 300
            );
            const timeBonus = Number.isFinite(this.levelTimer)
                ? Math.round(this.levelTimer * 10)
                : 150;
            const placementBonus =
                this.weightManager.weights.filter((w) => !w.locked && w.onBeam).length * 50;
            const levelScore = basePoints + accuracyBonus + timeBonus + placementBonus;

            this.score += levelScore;
            this.lastScoreBreakdown = {
                basePoints,
                accuracyBonus,
                timeBonus,
                placementBonus,
                levelScore,
            };
            this.levels.recordScore(level.id, levelScore, this.score);

            this.state = GAME_STATE.LEVEL_COMPLETE;
            if (this.levels.currentIndex === 9) {
                this._spawnVictoryParticles();
            }
        } else if (this.balanceMonitor.failed) {
            this.audio.playFailure();
            this.state = GAME_STATE.GAME_OVER;
        }
    }

    render(ctx) {
        this.environment.beamAngle = this.physics.angle;
        this.environment.render(ctx, this.state, this.levels.totalLevels);
        this.effects.renderBackgroundMotes(ctx);
        this.effects.renderPivotGlow(
            ctx,
            this.balanceMonitor.zone,
            this.physics.isBalanced()
        );
        this._renderPlacementBounds(ctx);
        this.blockerManager.render(ctx);
        this.pendulumManager.render(ctx);
        this.rotatingPlatformManager.render(ctx);
        this.windManager.render(ctx);
        this.fallingScheduler.render(ctx);
        this.weightManager.render(ctx);
        this.effects.renderForeground(ctx);
        this.balanceMonitor.render(ctx, CONFIG.LOGICAL_WIDTH);
        this._renderLevelStatus(ctx);
        this._renderHudStats(ctx);
        this._renderLevelTutorial(ctx);
        if (this.state === GAME_STATE.LEVEL_COMPLETE && this.levels.currentIndex < 9) {
            const b = this.lastScoreBreakdown;
            const detail = b
                ? `LEVEL COMPLETE! +${b.levelScore} pts (Acc +${b.accuracyBonus}, Time +${b.timeBonus}, Place +${b.placementBonus})  |  N: Next  |  R: Replay`
                : 'LEVEL COMPLETE! Press N for Next Level  |  R to Replay';
            this._renderStateBanner(
                ctx,
                detail,
                'rgba(6, 78, 59, 0.88)',
                '#34d399'
            );
        } else if (this.state === GAME_STATE.GAME_OVER) {
            this._renderStateBanner(
                ctx,
                'CHALLENGE FAILED — Press R to Retry  |  L for Level Select',
                'rgba(127, 29, 29, 0.88)',
                '#f87171'
            );
        }
        if (this.state === GAME_STATE.LEVEL_COMPLETE && this.levels.currentIndex === 9) {
            this._renderChampionshipVictory(ctx);
        }
        if (this.showLevelSelect) {
            this._renderLevelSelectOverlay(ctx);
        }
    }

    _renderHudStats(ctx) {
        const remainingWeights = this.weightManager.weights.filter(
            (w) => !w.locked && !w.onBeam
        ).length;
        const completedCount = this.levels.completedLevels.size;

        ctx.save();
        ctx.fillStyle = '#94a3b8';
        ctx.font = '600 12px monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(
            `SCORE: ${this.score} (BEST: ${this.levels.bestScore})  |  PROGRESS: ${completedCount}/${this.levels.totalLevels}  |  WEIGHTS LEFT: ${remainingWeights}  |  M: ${this.audio.muted ? 'MUTED' : 'SOUND ON'}`,
            24,
            62
        );
        ctx.restore();
    }

    _renderStateBanner(ctx, text, bgColor, borderColor) {
        ctx.save();
        ctx.font = '700 15px system-ui, sans-serif';
        const boxW = Math.min(680, ctx.measureText(text).width + 48);
        const x = (CONFIG.LOGICAL_WIDTH - boxW) / 2;
        const y = 160;

        ctx.fillStyle = bgColor;
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 2;
        this.environment._roundRect(ctx, x, y, boxW, 44, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, CONFIG.LOGICAL_WIDTH / 2, y + 22);
        ctx.restore();
    }

    _spawnVictoryParticles() {
        const colors = ['#fbbf24', '#38bdf8', '#34d399', '#f472b6', '#a78bfa'];
        this.victoryParticles = Array.from({ length: 70 }, () => ({
            x: Math.random() * CONFIG.LOGICAL_WIDTH,
            y: Math.random() * -300,
            vx: (Math.random() - 0.5) * 140,
            vy: 60 + Math.random() * 140,
            size: 4 + Math.random() * 5,
            color: colors[Math.floor(Math.random() * colors.length)],
        }));
    }

    _renderChampionshipVictory(ctx) {
        ctx.save();
        for (const p of this.victoryParticles) {
            ctx.fillStyle = p.color;
            ctx.fillRect(p.x, p.y, p.size, p.size);
        }

        ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.5;
        const boxW = 540;
        const boxH = 190;
        const x = (CONFIG.LOGICAL_WIDTH - boxW) / 2;
        const y = (CONFIG.LOGICAL_HEIGHT - boxH) / 2 - 20;
        this.environment._roundRect(ctx, x, y, boxW, boxH, 14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.font = '800 26px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MASTER OF BALANCE!', CONFIG.LOGICAL_WIDTH / 2, y + 54);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '500 15px system-ui, sans-serif';
        ctx.fillText(
            'Championship Complete — All 10 Physics Levels Mastered',
            CONFIG.LOGICAL_WIDTH / 2,
            y + 98
        );

        ctx.fillStyle = '#94a3b8';
        ctx.font = '500 13px monospace';
        ctx.fillText(
            'Press R to Replay  |  Press L for Level Select',
            CONFIG.LOGICAL_WIDTH / 2,
            y + 144
        );
        ctx.restore();
    }

    _renderLevelSelectOverlay(ctx) {
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
        ctx.fillRect(0, 0, CONFIG.LOGICAL_WIDTH, CONFIG.LOGICAL_HEIGHT);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '700 24px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SELECT LEVEL (Press L to close)', CONFIG.LOGICAL_WIDTH / 2, 150);

        const cols = 5;
        const cardW = 190;
        const cardH = 100;
        const gap = 20;
        const startX = (CONFIG.LOGICAL_WIDTH - (cols * cardW + (cols - 1) * gap)) / 2;
        const startY = 210;

        for (let i = 0; i < this.levels.totalLevels; i++) {
            const lvl = this.levels.levels[i];
            const unlocked = this.levels.isUnlocked(i);
            const completed = this.levels.isCompleted(i);
            const isCurrent = i === this.levels.currentIndex;

            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = startX + col * (cardW + gap);
            const y = startY + row * (cardH + gap);

            ctx.fillStyle = unlocked ? 'rgba(30, 41, 59, 0.95)' : 'rgba(15, 23, 42, 0.75)';
            ctx.strokeStyle = isCurrent
                ? '#38bdf8'
                : completed
                    ? '#10b981'
                    : unlocked
                        ? '#64748b'
                        : '#334155';
            ctx.lineWidth = isCurrent ? 2.5 : 1.5;
            this.environment._roundRect(ctx, x, y, cardW, cardH, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = unlocked ? '#f8fafc' : '#64748b';
            ctx.font = '700 16px system-ui, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(`Level ${lvl.id}`, x + 14, y + 26);

            ctx.font = '500 12px system-ui, sans-serif';
            ctx.fillStyle = unlocked ? '#cbd5e1' : '#475569';
            ctx.fillText(lvl.name, x + 14, y + 50);

            ctx.font = '700 11px monospace';
            ctx.fillStyle = completed ? '#34d399' : unlocked ? '#38bdf8' : '#64748b';
            ctx.fillText(
                completed ? 'COMPLETED' : unlocked ? 'UNLOCKED' : 'LOCKED',
                x + 14,
                y + 78
            );
        }
        ctx.restore();
    }

    _renderPlacementBounds(ctx) {
        const limit = this.weightManager.maxPlacementMeters;
        if (limit === null) return;

        const limitPx = limit * this.weightManager.pixelsPerMeter;
        const halfBeam = this.environment.beamLength / 2;
        const halfH = this.environment.beamThickness / 2;

        ctx.save();
        ctx.translate(this.environment.pivotX, this.environment.pivotY);
        ctx.rotate(this.physics.angle);

        ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.fillRect(-halfBeam + 14, -halfH, halfBeam - 14 - limitPx, this.environment.beamThickness);
        ctx.fillRect(limitPx, -halfH, halfBeam - 14 - limitPx, this.environment.beamThickness);

        ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-limitPx, -halfH - 6);
        ctx.lineTo(-limitPx, halfH + 6);
        ctx.moveTo(limitPx, -halfH - 6);
        ctx.lineTo(limitPx, halfH + 6);
        ctx.stroke();

        ctx.restore();
    }

    _renderLevelStatus(ctx) {
        const level = this.levels.getCurrentLevel();
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(
            `LEVEL ${level.id}: ${level.name.toUpperCase()}  [${level.difficulty}]`,
            CONFIG.LOGICAL_WIDTH - 24,
            22
        );Phase 19 – HUD System
        Create a professional gameplay HUD displaying current level, score, countdown timer, beam angle, balance percentage, remaining weights and progress.Add animated balance meters, warning indicators and clear status messages.Ensure readability across screen sizes.



            if(Number.isFinite(this.levelTimer)) {
            ctx.fillStyle = this.levelTimer <= 10 ? '#f87171' : '#94a3b8';
            ctx.font = '600 13px monospace';
            ctx.fillText(
                `TIME: ${this.levelTimer.toFixed(1)}s`,
                CONFIG.LOGICAL_WIDTH - 24,
                42
            );
        }
        ctx.restore();
    }

    _renderLevelTutorial(ctx) {
        const level = this.levels.getCurrentLevel();
        if (level.id !== 1) return;

        const hasBeamWeight = this.weightManager.weights.some((w) => w.onBeam);
        let message = '';
        if (this.state === GAME_STATE.LEVEL_COMPLETE) {
            message =
                'Level 1 Complete! Net torque τ = mass × g × distance = 0 when balanced. Press R to replay.';
        } else if (!hasBeamWeight) {
            message =
                'Level 1: Drag the 2 kg weight onto the beam (or press Space) to see how distance creates torque.';
        } else if (!this.physics.isBalanced()) {
            message =
                'Slide the weight toward the center pivot (0.00 m) so net torque approaches 0 N·m.';
        } else {
            message =
                'Hold the beam level for 2.0 seconds to complete Level 1!';
        }

        ctx.save();
        ctx.font = '500 13px system-ui, sans-serif';
        const boxW = Math.min(720, ctx.measureText(message).width + 36);
        const x = (CONFIG.LOGICAL_WIDTH - boxW) / 2;
        const y = 114;

        ctx.fillStyle =
            this.state === GAME_STATE.LEVEL_COMPLETE
                ? 'rgba(6, 78, 59, 0.85)'
                : 'rgba(15, 23, 42, 0.82)';
        ctx.strokeStyle =
            this.state === GAME_STATE.LEVEL_COMPLETE
                ? 'rgba(52, 211, 153, 0.7)'
                : 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.2;
        this.environment._roundRect(ctx, x, y, boxW, 34, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(message, CONFIG.LOGICAL_WIDTH / 2, y + 17);
        ctx.restore();
    }

    destroy() {
        this.stop();
        this.audio.destroy();
        this.canvasManager.canvas.removeEventListener('click', this._onCanvasClick);
        this.weightManager.destroy();
        this.input.destroy();
        this.canvasManager.destroy();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    if (!canvas) {Phase 18 – Level 10: Master of Balance
    Create the final championship level.Combine all previously introduced physics mechanics.Introduce multiple obstacles, complex weight combinations and strict equilibrium requirements.Add an exciting final victory animation and championship completion screen.


        throw new Error('Game canvas element #game-canvas not found.');
    }

    const engine = new GameEngine(canvas);
    engine.start();

    window.BalanceBeam = engine;
});
