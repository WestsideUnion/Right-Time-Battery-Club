'use client';

import { useEffect, useState, CSSProperties } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import {
    POINTS_PER_REWARD,
    REWARD_DISCOUNT_AMOUNT,
    type RewardsSummary,
} from '@/lib/rewards';

interface RewardOfferSectionProps {
    customerId: string;
    rewards: RewardsSummary;
}

const CONFETTI_PIECES: Array<{ tx: number; ty: number; color: string; delay: number }> = [
    { tx: -140, ty: -130, color: '#d4a843', delay: 0 },
    { tx: -95, ty: -165, color: '#fde68a', delay: 0.04 },
    { tx: -40, ty: -180, color: '#60a5fa', delay: 0.08 },
    { tx: 25, ty: -175, color: '#e8c872', delay: 0.03 },
    { tx: 85, ty: -155, color: '#facc15', delay: 0.06 },
    { tx: 135, ty: -120, color: '#4ade80', delay: 0.02 },
    { tx: -155, ty: -45, color: '#facc15', delay: 0.05 },
    { tx: 155, ty: -55, color: '#d4a843', delay: 0.07 },
    { tx: -120, ty: 35, color: '#60a5fa', delay: 0.09 },
    { tx: 120, ty: 40, color: '#fde68a', delay: 0.05 },
    { tx: -70, ty: -110, color: '#4ade80', delay: 0.1 },
    { tx: 75, ty: -105, color: '#f472b6', delay: 0.08 },
];

export default function RewardOfferSection({ customerId, rewards }: RewardOfferSectionProps) {
    const [showPopup, setShowPopup] = useState(false);

    useEffect(() => {
        if (!rewards.hasRewardOffer || !customerId) return;
        const storageKey = `rtbc_reward_25off_seen_${customerId}_${rewards.cycleIndex}`;
        try {
            if (!window.localStorage.getItem(storageKey)) {
                setShowPopup(true);
            }
        } catch {
            // If storage is unavailable, still show the celebratory popup
            setShowPopup(true);
        }
    }, [customerId, rewards.hasRewardOffer, rewards.cycleIndex]);

    const handleDismissPopup = () => {
        setShowPopup(false);
        if (!customerId) return;
        const storageKey = `rtbc_reward_25off_seen_${customerId}_${rewards.cycleIndex}`;
        try {
            window.localStorage.setItem(storageKey, '1');
        } catch {
            // ignore storage errors
        }
    };

    return (
        <>
            <div
                className={`mb-8 grid gap-4 ${
                    rewards.hasRewardOffer ? 'lg:grid-cols-[1fr_320px]' : 'grid-cols-1'
                }`}
            >
                {/* Points Collection Card */}
                <Card glow className="border border-[var(--brand-gold)]/20 flex flex-col justify-between">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-gold)]">
                                    Battery Club Points
                                </span>
                                <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 text-[var(--brand-slate)]">
                                    1 battery change = 1 pt
                                </span>
                            </div>
                            <div className="flex items-baseline gap-2">
                                <span className="text-3xl font-bold text-white">
                                    {rewards.currentPoints}
                                </span>
                                <span className="text-sm text-[var(--brand-slate)]">
                                    / {POINTS_PER_REWARD} points
                                </span>
                            </div>
                            <p className="text-sm text-[var(--brand-slate)]">
                                {rewards.hasRewardOffer ? (
                                    <span className="text-[var(--brand-gold)] font-medium">
                                        You reached 4 points! Your next battery is ${REWARD_DISCOUNT_AMOUNT} off.
                                    </span>
                                ) : (
                                    <>
                                        {rewards.pointsToNextOffer} more battery change{rewards.pointsToNextOffer === 1 ? '' : 's'} to unlock{' '}
                                        <span className="text-white font-medium">${REWARD_DISCOUNT_AMOUNT} off</span> your next battery.
                                    </>
                                )}
                            </p>
                            {rewards.completedCycles > 0 && (
                                <p className="text-xs text-[var(--brand-slate)]/80">
                                    {rewards.completedCycles} reward cycle{rewards.completedCycles === 1 ? '' : 's'} completed · points reset automatically on every 5th battery receipt.
                                </p>
                            )}
                        </div>

                        {/* 4-Stamp Visual Progress */}
                        <div className="flex items-center gap-3 flex-shrink-0">
                            {Array.from({ length: POINTS_PER_REWARD }).map((_, index) => {
                                const filled = index < rewards.stampsFilled;
                                return (
                                    <div
                                        key={index}
                                        className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all ${
                                            filled
                                                ? 'bg-gradient-to-br from-[var(--brand-gold)] to-[var(--brand-gold-light)] border-[var(--brand-gold)] text-[var(--brand-navy)] shadow-lg shadow-[var(--brand-gold)]/25'
                                                : 'border-dashed border-white/20 text-[var(--brand-slate)]/60 bg-white/[0.02]'
                                        }`}
                                        aria-label={filled ? `Point ${index + 1} collected` : `Point ${index + 1} empty`}
                                    >
                                        {filled ? (
                                            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                                            </svg>
                                        ) : (
                                            <span className="text-xs font-semibold">{index + 1}</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </Card>

                {/* $25 Off Battery Offer Card (shown beside the points section once at 4 points) */}
                {rewards.hasRewardOffer && (
                    <div className="gradient-border rounded-[var(--radius)]">
                        <Card glow className="h-full flex flex-col justify-between bg-[var(--brand-navy)]/90 border border-[var(--brand-gold)]/40 relative overflow-hidden">
                            <div className="absolute -top-8 -right-8 w-28 h-28 rounded-full bg-[var(--brand-gold)]/15 blur-2xl pointer-events-none" />
                            <div className="relative space-y-2">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-[var(--brand-gold)]/15 text-[var(--brand-gold)]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-gold)] animate-pulse" />
                                    Offer Unlocked
                                </span>
                                <div>
                                    <p className="text-3xl font-extrabold animate-reward-shimmer leading-tight">
                                        ${REWARD_DISCOUNT_AMOUNT} Off Battery
                                    </p>
                                    <p className="text-xs text-[var(--brand-slate)] mt-1">
                                        Valid on your next battery change at Right Time. Resets to 0 after your 5th receipt.
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowPopup(true)}
                                className="relative mt-4 w-full py-2 rounded-xl bg-gradient-to-r from-[var(--brand-gold)] to-[var(--brand-gold-light)] text-[var(--brand-navy)] text-xs font-bold uppercase tracking-wider hover:shadow-lg hover:shadow-[var(--brand-gold)]/20 transition-all cursor-pointer"
                            >
                                Show Offer
                            </button>
                        </Card>
                    </div>
                )}
            </div>

            {/* Celebratory Animated Popup Modal */}
            {showPopup && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="reward-offer-title"
                    onClick={handleDismissPopup}
                >
                    <div
                        className="relative w-full max-w-sm rounded-2xl p-8 text-center bg-gradient-to-b from-[#1e293b] to-[#0f172a] border border-[var(--brand-gold)]/50 glow-gold animate-reward-pop overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Confetti Burst */}
                        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                            {CONFETTI_PIECES.map((piece, i) => (
                                <span
                                    key={i}
                                    className="confetti-piece"
                                    style={
                                        {
                                            backgroundColor: piece.color,
                                            animationDelay: `${piece.delay}s`,
                                            '--tx': `${piece.tx}px`,
                                            '--ty': `${piece.ty}px`,
                                        } as CSSProperties
                                    }
                                />
                            ))}
                        </div>

                        {/* Pulsing Gold Icon */}
                        <div className="relative mx-auto mb-5 w-20 h-20 flex items-center justify-center">
                            <span className="absolute inset-0 rounded-full border-2 border-[var(--brand-gold)] animate-reward-pulse-ring" />
                            <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-[var(--brand-gold)] to-[var(--brand-gold-light)] flex items-center justify-center shadow-lg shadow-[var(--brand-gold)]/30">
                                <svg className="w-8 h-8 text-[var(--brand-navy)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 11.25v8.25a1.5 1.5 0 01-1.5 1.5H5.25a1.5 1.5 0 01-1.5-1.5v-8.25M12 4.875A2.625 2.625 0 109.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1114.625 7.5H12m0 0V21m-8.625-9.75h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z" />
                                </svg>
                            </div>
                        </div>

                        <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-gold)] mb-2">
                            Congratulations! 4 / 4 Points
                        </p>
                        <h2
                            id="reward-offer-title"
                            className="text-4xl font-extrabold animate-reward-shimmer mb-2"
                        >
                            ${REWARD_DISCOUNT_AMOUNT} OFF
                        </h2>
                        <p className="text-lg font-semibold text-white mb-3">
                            Your Next Battery Change
                        </p>
                        <p className="text-sm text-[var(--brand-slate)] mb-6">
                            Show this screen at Right Time to claim your ${REWARD_DISCOUNT_AMOUNT} off offer.
                            Once you scan your 5th battery receipt, your points will automatically reset to 0.
                        </p>

                        <Button onClick={handleDismissPopup} className="w-full" size="lg">
                            Got It!
                        </Button>
                    </div>
                </div>
            )}
        </>
    );
}
