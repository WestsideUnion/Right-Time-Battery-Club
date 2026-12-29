'use client';

import { useState } from 'react';
import { redeemFreeBattery } from '@/app/admin/actions';

interface RedeemButtonProps {
    customerId: string;
    customerLabel: string;
}

export default function RedeemButton({ customerId, customerLabel }: RedeemButtonProps) {
    const [loading, setLoading] = useState(false);

    const handleRedeem = async () => {
        if (!confirm(`Redeem 1 free battery change (4 points) for ${customerLabel}?`)) {
            return;
        }
        setLoading(true);
        try {
            const result = await redeemFreeBattery(customerId);
            if (!result.ok) {
                alert(result.error || 'Could not redeem offer.');
            }
        } catch (err) {
            alert(err instanceof Error ? err.message : 'Redeem failed.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleRedeem}
            disabled={loading}
            className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--brand-gold)]/15 text-[var(--brand-gold)] border border-[var(--brand-gold)]/30 hover:bg-[var(--brand-gold)]/25 transition-colors cursor-pointer disabled:opacity-50"
        >
            {loading ? 'Redeeming…' : 'Redeem'}
        </button>
    );
}
