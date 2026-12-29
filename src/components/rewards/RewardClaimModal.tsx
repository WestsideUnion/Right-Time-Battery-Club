'use client';

import { useEffect, useState, FormEvent } from 'react';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import type { PreviousWatch } from '@/lib/rewards';

interface RewardClaimModalProps {
    title: string;
    subtitle: string;
    submitLabel: string;
    previousWatches?: PreviousWatch[];
    allowOptionalPhoto?: boolean;
    onSubmit: (data: {
        watchModel: string;
        batteryNumbers: string;
        serviceDate: string;
        photoFile?: File | null;
    }) => Promise<{ ok: boolean; error?: string }>;
    onClose: () => void;
}

export default function RewardClaimModal({
    title,
    subtitle,
    submitLabel,
    previousWatches = [],
    allowOptionalPhoto = false,
    onSubmit,
    onClose,
}: RewardClaimModalProps) {
    const [watchModel, setWatchModel] = useState('');
    const [batteryNumbers, setBatteryNumbers] = useState('');
    const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, []);

    const handlePickWatch = (watch: PreviousWatch) => {
        setWatchModel(watch.watchModel);
        setBatteryNumbers(watch.batteryNumbers);
        setError('');
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError('');
        if (!watchModel.trim()) {
            setError('Please enter the watch brand or model.');
            return;
        }
        setSubmitting(true);
        try {
            const result = await onSubmit({
                watchModel: watchModel.trim(),
                batteryNumbers: batteryNumbers.trim(),
                serviceDate,
                photoFile,
            });
            if (!result.ok) {
                setError(result.error || 'Could not save reward battery.');
                return;
            }
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 h-[100dvh] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in touch-manipulation"
            style={{
                paddingTop: 'max(1rem, env(safe-area-inset-top))',
                paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
                paddingLeft: 'max(1rem, env(safe-area-inset-left))',
                paddingRight: 'max(1rem, env(safe-area-inset-right))',
            }}
            role="dialog"
            aria-modal="true"
            onClick={onClose}
        >
            <div
                className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl p-6 bg-gradient-to-b from-[#1e293b] to-[#0f172a] border border-[var(--brand-gold)]/40 glow-gold"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-4 mb-5">
                    <div>
                        <h2 className="text-lg font-bold text-white">{title}</h2>
                        <p className="text-xs text-[var(--brand-slate)] mt-1">{subtitle}</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="text-[var(--brand-slate)] hover:text-white p-1 -mr-1 cursor-pointer"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {previousWatches.length > 0 && (
                    <div className="mb-5">
                        <p className="text-xs font-medium text-[var(--brand-slate)] mb-2">
                            Quick-fill from previous watches
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {previousWatches.map((watch, idx) => (
                                <button
                                    key={`${watch.watchModel}-${watch.batteryNumbers}-${idx}`}
                                    type="button"
                                    onClick={() => handlePickWatch(watch)}
                                    className="text-xs px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-white hover:border-[var(--brand-gold)]/60 hover:bg-[var(--brand-gold)]/10 transition-colors cursor-pointer"
                                >
                                    {watch.watchModel || 'Watch'}
                                    {watch.batteryNumbers ? ` · ${watch.batteryNumbers}` : ''}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <Input
                        label="Watch Brand / Model"
                        required
                        value={watchModel}
                        onChange={(e) => setWatchModel(e.target.value)}
                        placeholder="e.g. Seiko SNK809"
                    />
                    <Input
                        label="Battery Numbers"
                        value={batteryNumbers}
                        onChange={(e) => setBatteryNumbers(e.target.value)}
                        placeholder="e.g. SR920SW, 371"
                    />
                    <Input
                        label="Service Date"
                        type="date"
                        required
                        value={serviceDate}
                        onChange={(e) => setServiceDate(e.target.value)}
                    />

                    {allowOptionalPhoto && (
                        <div className="space-y-1.5">
                            <label className="block text-sm font-medium text-[var(--brand-slate)]">
                                Watch / Tag Photo <span className="text-xs opacity-70">(optional)</span>
                            </label>
                            <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                                className="w-full text-xs text-[var(--brand-slate)] file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/15 cursor-pointer"
                            />
                        </div>
                    )}

                    {error && (
                        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-2 rounded-lg">
                            {error}
                        </p>
                    )}

                    <div className="flex gap-2 pt-2">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                            className="flex-1"
                        >
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            loading={submitting}
                            className="flex-1"
                        >
                            {submitLabel}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}
