'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import RewardClaimModal from '@/components/rewards/RewardClaimModal';
import { logRewardBattery } from '@/app/admin/actions';
import type { PreviousWatch } from '@/lib/rewards';

interface LogRewardButtonProps {
    customerId: string;
    customerLabel: string;
    previousWatches: PreviousWatch[];
}

export default function LogRewardButton({
    customerId,
    customerLabel,
    previousWatches,
}: LogRewardButtonProps) {
    const [open, setOpen] = useState(false);
    const router = useRouter();

    const handleSubmit = async (data: {
        watchModel: string;
        batteryNumbers: string;
        serviceDate: string;
    }) => {
        const result = await logRewardBattery({
            customerId,
            watchModel: data.watchModel,
            batteryNumbers: data.batteryNumbers,
            serviceDate: data.serviceDate,
        });
        if (result.ok) {
            router.refresh();
        }
        return result;
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--brand-gold)]/15 text-[var(--brand-gold)] border border-[var(--brand-gold)]/30 hover:bg-[var(--brand-gold)]/25 transition-colors cursor-pointer"
            >
                Log Reward
            </button>

            {open && (
                <RewardClaimModal
                    title="Log $25 Off Reward Battery"
                    subtitle={`Record the 5th battery for ${customerLabel}. Points will automatically reset to 0/4.`}
                    submitLabel="Save & Reset to 0"
                    previousWatches={previousWatches}
                    onSubmit={handleSubmit}
                    onClose={() => setOpen(false)}
                />
            )}
        </>
    );
}
