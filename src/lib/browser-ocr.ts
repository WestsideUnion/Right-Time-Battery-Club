'use client';

/**
 * Client-side OCR powered by PaddleOCR (ppu-paddle-ocr) + ONNX Runtime Web.
 * Automatically prefers WebGPU, then WebGL, and falls back to WASM if needed.
 * All inference happens locally on the user's device — no API key required.
 */

export type OcrBackend = 'webgpu' | 'webgl' | 'wasm';

export interface BrowserOcrResult {
    text: string;
    lines: string[];
    backend: OcrBackend;
}

interface OcrServiceInstance {
    initialize: () => Promise<void>;
    recognize: (input: HTMLCanvasElement) => Promise<{
        text?: string;
        lines?: Array<{ text?: string }>;
        boxes?: Array<{ text?: string; coordinate?: number[][] }>;
    }>;
    destroy?: () => Promise<void>;
}

let cachedService: OcrServiceInstance | null = null;
let cachedBackend: OcrBackend | null = null;

async function hasWebGPU(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) return false;
    try {
        const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } }).gpu;
        if (!gpu) return false;
        const adapter = await gpu.requestAdapter();
        return adapter !== null;
    } catch {
        return false;
    }
}

function hasWebGL(): boolean {
    if (typeof document === 'undefined') return false;
    try {
        const canvas = document.createElement('canvas');
        return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
    } catch {
        return false;
    }
}

async function getCandidateBackends(): Promise<OcrBackend[]> {
    const candidates: OcrBackend[] = [];
    if (await hasWebGPU()) candidates.push('webgpu');
    if (hasWebGL()) candidates.push('webgl');
    candidates.push('wasm');
    return candidates;
}

async function fileToCanvas(file: File, maxDimension = 1600): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');

    let source: ImageBitmap | HTMLImageElement;
    let width: number;
    let height: number;
    let objectUrl: string | null = null;

    if (typeof createImageBitmap === 'function') {
        try {
            source = await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch {
            source = await createImageBitmap(file);
        }
        width = source.width;
        height = source.height;
    } else {
        objectUrl = URL.createObjectURL(file);
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Failed to load receipt image'));
            img.src = objectUrl!;
        });
        source = img;
        width = img.naturalWidth || img.width;
        height = img.naturalHeight || img.height;
    }

    try {
        const scale = Math.min(1, maxDimension / Math.max(width, height));
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));

        // White backdrop avoids black edges on transparent PNGs
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    } finally {
        if ('close' in source && typeof source.close === 'function') {
            source.close();
        }
        if (objectUrl) {
            URL.revokeObjectURL(objectUrl);
        }
    }

    return canvas;
}

function backendLabel(backend: OcrBackend): string {
    if (backend === 'webgpu') return 'WebGPU';
    if (backend === 'webgl') return 'WebGL';
    return 'WASM';
}

function normalizeOcrLines(result: {
    text?: string;
    lines?: Array<{ text?: string }>;
    boxes?: Array<{ text?: string; coordinate?: number[][] }>;
}): { text: string; lines: string[] } {
    if (result.lines && result.lines.length > 0) {
        const lines = result.lines
            .map((line) => (line.text || '').trim())
            .filter(Boolean);
        if (lines.length > 0) {
            return { text: lines.join('\n'), lines };
        }
    }

    if (result.text && result.text.trim()) {
        const lines = result.text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
        return { text: lines.join('\n'), lines };
    }

    if (result.boxes && result.boxes.length > 0) {
        const sorted = [...result.boxes]
            .filter((b) => b.text && b.text.trim())
            .sort((a, b) => {
                const ay = a.coordinate?.[0]?.[1] ?? 0;
                const by = b.coordinate?.[0]?.[1] ?? 0;
                if (Math.abs(ay - by) > 12) return ay - by;
                const ax = a.coordinate?.[0]?.[0] ?? 0;
                const bx = b.coordinate?.[0]?.[0] ?? 0;
                return ax - bx;
            });
        const lines = sorted.map((b) => b.text!.trim());
        return { text: lines.join('\n'), lines };
    }

    return { text: '', lines: [] };
}

async function initServiceForBackend(backend: OcrBackend): Promise<OcrServiceInstance> {
    const ort = await import('onnxruntime-web');
    // Keep single-threaded WASM so we don't require COOP/COEP headers
    // (COEP would block cross-origin Supabase Storage receipt images).
    if (ort.env?.wasm) {
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.simd = true;
    }

    const { PaddleOcrService } = await import('ppu-paddle-ocr/web');
    const service = new PaddleOcrService({
        session: {
            executionProviders: backend === 'wasm' ? ['wasm'] : [backend, 'wasm'],
        },
    }) as unknown as OcrServiceInstance;

    await service.initialize();
    return service;
}

export async function runBrowserOcr(
    file: File,
    onStatus?: (message: string) => void
): Promise<BrowserOcrResult> {
    onStatus?.('Preparing receipt image...');
    const canvas = await fileToCanvas(file);

    const candidates = cachedService && cachedBackend
        ? [cachedBackend, ...(await getCandidateBackends()).filter((b) => b !== cachedBackend)]
        : await getCandidateBackends();

    let lastError: unknown = null;

    for (const backend of candidates) {
        try {
            let service = cachedService && cachedBackend === backend ? cachedService : null;

            if (!service) {
                onStatus?.(`Loading OCR engine (${backendLabel(backend)}) — first run downloads models...`);
                service = await initServiceForBackend(backend);
                cachedService = service;
                cachedBackend = backend;
            }

            onStatus?.(`Reading receipt with ${backendLabel(backend)}...`);
            const rawResult = await service.recognize(canvas);
            const { text, lines } = normalizeOcrLines(rawResult);

            return { text, lines, backend };
        } catch (err) {
            lastError = err;
            console.warn(`OCR backend "${backend}" failed, trying next fallback:`, err);
            if (cachedBackend === backend) {
                try {
                    await cachedService?.destroy?.();
                } catch {
                    // ignore cleanup error
                }
                cachedService = null;
                cachedBackend = null;
            }
        }
    }

    throw lastError instanceof Error
        ? lastError
        : new Error('Unable to run OCR on this device');
}
