'use client';

import { useEffect, useRef } from 'react';

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    rotation: number;
    vRot: number;
    tilt: number;
    vTilt: number;
    color: [number, number, number];
    cssColor: string;
    life: number;
    maxLife: number;
    delay: number;
}

const PALETTE: Array<{ rgb: [number, number, number]; css: string }> = [
    { rgb: [0.831, 0.659, 0.263], css: '#d4a843' }, // brand gold
    { rgb: [0.992, 0.902, 0.541], css: '#fde68a' }, // warm gold highlight
    { rgb: [0.910, 0.784, 0.447], css: '#e8c872' }, // light gold
    { rgb: [0.980, 0.800, 0.082], css: '#facc15' }, // bright yellow
    { rgb: [0.376, 0.647, 0.980], css: '#60a5fa' }, // sky accent
    { rgb: [0.290, 0.871, 0.502], css: '#4ade80' }, // green accent
    { rgb: [1.0, 1.0, 1.0], css: '#ffffff' },       // sparkle white
];

const PARTICLE_COUNT = 80;

function createParticles(width: number, height: number): Particle[] {
    const cx = width * 0.5;
    const cy = height * 0.42;
    const spread = Math.min(width, 600);

    return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
        const entry = PALETTE[i % PALETTE.length];
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.45;
        const speed = (0.38 + Math.random() * 0.68) * (spread * 0.95);
        return {
            x: cx + (Math.random() - 0.5) * 40,
            y: cy + (Math.random() - 0.5) * 20,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 80,
            size: 6 + Math.random() * 7,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 10,
            tilt: Math.random() * Math.PI * 2,
            vTilt: 3 + Math.random() * 6,
            color: entry.rgb,
            cssColor: entry.css,
            life: 0,
            maxLife: 1.9 + Math.random() * 1.2,
            delay: Math.random() * 0.18,
        };
    });
}

function stepParticles(particles: Particle[], dt: number, elapsed: number): boolean {
    let anyAlive = false;
    const gravity = 460;
    const drag = Math.pow(0.985, dt * 60);

    for (const p of particles) {
        if (elapsed < p.delay) {
            anyAlive = true;
            continue;
        }
        p.life += dt;
        if (p.life >= p.maxLife) continue;

        anyAlive = true;
        p.vy += gravity * dt;
        p.vx *= drag;
        p.vy *= drag;
        p.x += (p.vx + Math.sin(p.tilt) * 28) * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.tilt += p.vTilt * dt;
    }

    return anyAlive;
}

function initWebGL(canvas: HTMLCanvasElement) {
    const gl =
        canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }) ||
        canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });

    if (!gl) return null;

    const vertexSource = `
        attribute vec2 a_pos;
        attribute vec4 a_color;
        uniform vec2 u_resolution;
        varying vec4 v_color;
        void main() {
            vec2 zeroToOne = a_pos / u_resolution;
            vec2 clip = zeroToOne * 2.0 - 1.0;
            gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
            v_color = a_color;
        }
    `;

    const fragmentSource = `
        precision mediump float;
        varying vec4 v_color;
        void main() {
            gl_FragColor = vec4(v_color.rgb * v_color.a, v_color.a);
        }
    `;

    const compile = (type: number, source: string) => {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, vertexSource);
    const fs = compile(gl.FRAGMENT_SHADER, fragmentSource);
    if (!vs || !fs) {
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        return null;
    }

    const program = gl.createProgram();
    if (!program) {
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return null;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return null;
    }

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const posBuffer = gl.createBuffer();
    const colorBuffer = gl.createBuffer();
    const posLoc = gl.getAttribLocation(program, 'a_pos');
    const colorLoc = gl.getAttribLocation(program, 'a_color');
    const resLoc = gl.getUniformLocation(program, 'u_resolution');

    // 6 vertices per quad (2 triangles)
    const positions = new Float32Array(PARTICLE_COUNT * 6 * 2);
    const colors = new Float32Array(PARTICLE_COUNT * 6 * 4);

    const draw = (particles: Particle[], width: number, height: number, elapsed: number) => {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(resLoc, width, height);

        let vertexCount = 0;

        for (const p of particles) {
            if (elapsed < p.delay || p.life >= p.maxLife) continue;
            const progress = p.life / p.maxLife;
            const alpha = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;

            const hw = p.size * 0.55;
            const hh = p.size * 0.32 * Math.max(0.25, Math.abs(Math.cos(p.tilt)));
            const cosR = Math.cos(p.rotation);
            const sinR = Math.sin(p.rotation);

            const x0 = p.x + (-hw * cosR - -hh * sinR);
            const y0 = p.y + (-hw * sinR + -hh * cosR);
            const x1 = p.x + (hw * cosR - -hh * sinR);
            const y1 = p.y + (hw * sinR + -hh * cosR);
            const x2 = p.x + (hw * cosR - hh * sinR);
            const y2 = p.y + (hw * sinR + hh * cosR);
            const x3 = p.x + (-hw * cosR - hh * sinR);
            const y3 = p.y + (-hw * sinR + hh * cosR);

            const pi = vertexCount * 2;
            positions[pi] = x0;
            positions[pi + 1] = y0;
            positions[pi + 2] = x1;
            positions[pi + 3] = y1;
            positions[pi + 4] = x2;
            positions[pi + 5] = y2;
            positions[pi + 6] = x0;
            positions[pi + 7] = y0;
            positions[pi + 8] = x2;
            positions[pi + 9] = y2;
            positions[pi + 10] = x3;
            positions[pi + 11] = y3;

            const [r, g, b] = p.color;
            const ci = vertexCount * 4;
            for (let k = 0; k < 6; k++) {
                colors[ci + k * 4] = r;
                colors[ci + k * 4 + 1] = g;
                colors[ci + k * 4 + 2] = b;
                colors[ci + k * 4 + 3] = alpha;
            }
            vertexCount += 6;
        }

        if (vertexCount === 0) return;

        gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, positions.subarray(0, vertexCount * 2), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, colorBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, colors.subarray(0, vertexCount * 4), gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(colorLoc);
        gl.vertexAttribPointer(colorLoc, 4, gl.FLOAT, false, 0, 0);

        gl.drawArrays(gl.TRIANGLES, 0, vertexCount);
    };

    const dispose = () => {
        if (posBuffer) gl.deleteBuffer(posBuffer);
        if (colorBuffer) gl.deleteBuffer(colorBuffer);
        gl.deleteProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        // Release iOS Safari WebGL context slot immediately on close
        gl.getExtension('WEBGL_lose_context')?.loseContext();
    };

    return { gl, draw, dispose };
}

function drawCanvas2D(
    ctx: CanvasRenderingContext2D,
    particles: Particle[],
    width: number,
    height: number,
    elapsed: number
) {
    ctx.clearRect(0, 0, width, height);

    for (const p of particles) {
        if (elapsed < p.delay || p.life >= p.maxLife) continue;
        const progress = p.life / p.maxLife;
        const alpha = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const w = p.size * 1.1;
        const h = p.size * 0.64 * Math.max(0.25, Math.abs(Math.cos(p.tilt)));
        ctx.fillStyle = p.cssColor;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
    }
}

export default function RewardConfettiCanvas() {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        // Respect OS accessibility reduced-motion setting on iOS/Android/Desktop
        if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        let rafId = 0;
        let stopped = false;
        let width = window.innerWidth;
        let height = window.innerHeight;
        // Clamp DPR to 2 to stay light on 3x Retina iPhones & high-DPI Android phones
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const resize = () => {
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.max(1, Math.round(width * dpr));
            canvas.height = Math.max(1, Math.round(height * dpr));
        };
        resize();

        const particles = createParticles(width, height);
        const webgl = initWebGL(canvas);
        const ctx2d = !webgl ? canvas.getContext('2d') : null;

        if (ctx2d) {
            ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        let lastTime = performance.now();
        let elapsed = 0;

        const onContextLost = (e: Event) => {
            e.preventDefault();
            stopped = true;
            cancelAnimationFrame(rafId);
        };
        canvas.addEventListener('webglcontextlost', onContextLost);

        const onResize = () => {
            resize();
            if (ctx2d) {
                ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        };
        window.addEventListener('resize', onResize, { passive: true });

        const tick = (now: number) => {
            if (stopped) return;
            const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
            lastTime = now;
            elapsed += dt;

            const alive = stepParticles(particles, dt, elapsed);

            if (webgl) {
                webgl.draw(particles, width, height, elapsed);
            } else if (ctx2d) {
                drawCanvas2D(ctx2d, particles, width, height, elapsed);
            }

            if (alive) {
                rafId = requestAnimationFrame(tick);
            }
        };

        rafId = requestAnimationFrame(tick);

        return () => {
            stopped = true;
            cancelAnimationFrame(rafId);
            canvas.removeEventListener('webglcontextlost', onContextLost);
            window.removeEventListener('resize', onResize);
            webgl?.dispose();
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            className="fixed inset-0 w-full h-full pointer-events-none z-0"
        />
    );
}
