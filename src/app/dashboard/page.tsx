import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getWarrantyStatus, getDaysRemaining } from '@/lib/warranty';
import { getDisplayNameFromUser } from '@/lib/utils';
import { calculateRewards, POINTS_PER_FREE_BATTERY } from '@/lib/rewards';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';

export default async function DashboardPage() {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();

    const { data: customerData } = await supabase
        .from('customers')
        .select('id, display_name, email')
        .eq('auth_user_id', user!.id)
        .maybeSingle();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const customer = customerData as any;

    // Belt-and-suspenders: if display_name wasn't synced to the customers table yet,
    // fall back to reading the name from auth user metadata/identities and persist it.
    const metaName = getDisplayNameFromUser(user);
    const displayName: string = customer?.display_name || metaName || '';

    if (customer?.id && !customer?.display_name && metaName) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase.from('customers') as any)
            .update({ display_name: metaName })
            .eq('id', customer.id);
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let receipts: any[] = [];
    let redeemedPoints = 0;

    if (customer?.id) {
        const { data: receiptsData } = await supabase
            .from('receipts')
            .select('*, receipt_items(*)')
            .eq('customer_id', customer.id)
            .order('created_at', { ascending: false });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        receipts = (receiptsData as any[]) || [];

        // Gracefully handle environments where migration 010 hasn't been applied yet
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: redemptionsData, error: redemptionsError } = await (supabase.from('reward_redemptions') as any)
            .select('points_used')
            .eq('customer_id', customer.id);

        if (!redemptionsError && Array.isArray(redemptionsData)) {
            redeemedPoints = redemptionsData.reduce(
                (sum: number, row: { points_used?: number }) => sum + (Number(row.points_used) || 0),
                0
            );
        }
    }

    const activeReceipts = receipts.filter((r) => r.status === 'confirmed' && r.service_date);
    const activeCount = activeReceipts.filter((r) => getWarrantyStatus(r.service_date!) === 'active').length;
    const expiringCount = activeReceipts.filter((r) => getWarrantyStatus(r.service_date!) === 'expiring').length;

    // 1 confirmed battery change item = 1 point
    const confirmedReceipts = receipts.filter((r) => r.status === 'confirmed');
    const earnedPoints = confirmedReceipts.reduce(
        (sum, r) => sum + ((r.receipt_items && r.receipt_items.length) || 0),
        0
    );
    const rewards = calculateRewards(earnedPoints, redeemedPoints);

    return (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-fade-in">
            {/* Welcome */}
            <div className="flex items-center justify-between mb-8 gap-4 flex-wrap">
                <div>
                    <h1 className="text-2xl font-bold text-white">
                        Welcome{displayName ? `, ${displayName}` : ''}
                    </h1>
                    <p className="text-sm text-[var(--brand-slate)] mt-1">{customer?.email || user?.email}</p>
                </div>
                <Link
                    href="/dashboard/upload"
                    className="inline-flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-[var(--brand-gold)] to-[var(--brand-gold-light)] text-[var(--brand-navy)] font-semibold rounded-xl hover:shadow-lg hover:shadow-[var(--brand-gold)]/20 transition-all duration-200 text-sm"
                >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                    </svg>
                    Upload Receipt
                </Link>
            </div>

            {/* Loyalty Points Card */}
            <Card glow className="mb-8 border border-[var(--brand-gold)]/20">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-gold)]">
                                Battery Club Points
                            </span>
                            <span className="text-xs px-2 py-0.5 rounded-full bg-white/5 text-[var(--brand-slate)]">
                                1 battery change = 1 pt
                            </span>
                        </div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-bold text-white">{rewards.availablePoints}</span>
                            <span className="text-sm text-[var(--brand-slate)]">
                                point{rewards.availablePoints === 1 ? '' : 's'} collected
                            </span>
                        </div>
                        <p className="text-sm text-[var(--brand-slate)]">
                            {rewards.freeOffersAvailable > 0 ? (
                                rewards.pointsToNextOffer === 0
                                    ? 'You have unlocked a free battery change offer!'
                                    : `${rewards.pointsToNextOffer} more point${rewards.pointsToNextOffer === 1 ? '' : 's'} toward your next free battery change.`
                            ) : (
                                `${rewards.pointsToNextOffer} more point${rewards.pointsToNextOffer === 1 ? '' : 's'} to earn a free battery change.`
                            )}
                        </p>
                        {rewards.redeemedCount > 0 && (
                            <p className="text-xs text-[var(--brand-slate)]/80">
                                {rewards.redeemedCount} free offer{rewards.redeemedCount === 1 ? '' : 's'} redeemed previously
                            </p>
                        )}
                    </div>

                    {/* 4-Stamp Visual Progress */}
                    <div className="flex items-center gap-3">
                        {Array.from({ length: POINTS_PER_FREE_BATTERY }).map((_, index) => {
                            const filled = index < rewards.stampsFilled;
                            return (
                                <div
                                    key={index}
                                    className={`w-12 h-12 rounded-full flex items-center justify-center border-2 transition-all ${
                                        filled
                                            ? 'bg-gradient-to-br from-[var(--brand-gold)] to-[var(--brand-gold-light)] border-[var(--brand-gold)] text-[var(--brand-navy)] shadow-lg shadow-[var(--brand-gold)]/20'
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

                {rewards.freeOffersAvailable > 0 && (
                    <div className="mt-5 px-4 py-3 rounded-xl bg-[var(--brand-gold)]/10 border border-[var(--brand-gold)]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[var(--brand-gold)]">
                            {rewards.freeOffersAvailable} Free Battery Change Offer{rewards.freeOffersAvailable === 1 ? '' : 's'} Available!
                        </p>
                        <p className="text-xs text-white/80">
                            Show your dashboard at Right Time to redeem in store.
                        </p>
                    </div>
                )}
            </Card>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4 mb-8">
                <Card>
                    <div className="text-center">
                        <p className="text-3xl font-bold text-white">{activeReceipts.length}</p>
                        <p className="text-xs text-[var(--brand-slate)] mt-1">Total Receipts</p>
                    </div>
                </Card>
                <Card>
                    <div className="text-center">
                        <p className="text-3xl font-bold text-green-400">{activeCount}</p>
                        <p className="text-xs text-[var(--brand-slate)] mt-1">Under Warranty</p>
                    </div>
                </Card>
                <Card>
                    <div className="text-center">
                        <p className="text-3xl font-bold text-yellow-400">{expiringCount}</p>
                        <p className="text-xs text-[var(--brand-slate)] mt-1">Expiring Soon</p>
                    </div>
                </Card>
            </div>

            {/* Receipt List */}
            <h2 className="text-lg font-semibold text-white mb-4">Your Receipts</h2>
            {activeReceipts.length === 0 ? (
                <Card>
                    <div className="text-center py-12">
                        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[var(--brand-surface-light)] flex items-center justify-center">
                            <svg className="w-8 h-8 text-[var(--brand-slate)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                            </svg>
                        </div>
                        <p className="text-[var(--brand-slate)]">No receipts yet</p>
                        <Link href="/dashboard/upload" className="text-sm text-[var(--brand-gold)] hover:underline mt-2 inline-block">
                            Upload your first receipt →
                        </Link>
                    </div>
                </Card>
            ) : (
                <div className="space-y-3">
                    {activeReceipts.map((receipt) => {
                        const status = getWarrantyStatus(receipt.service_date!);
                        const days = getDaysRemaining(receipt.service_date!);
                        const items = receipt.receipt_items || [];

                        return (
                            <Link key={receipt.id} href={`/dashboard/receipts/${receipt.id}`}>
                                <Card className="hover:bg-white/[0.03] transition-colors duration-200 cursor-pointer">
                                    <div className="flex items-center justify-between">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-3 mb-1">
                                                <h3 className="text-white font-medium truncate">
                                                    {items.length > 0
                                                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                        ? items.map((i: any) => i.watch_model).join(', ')
                                                        : 'Untitled Receipt'}
                                                </h3>
                                                <Badge status={status} />
                                            </div>
                                            <p className="text-sm text-[var(--brand-slate)]">
                                                {new Date(receipt.service_date!).toLocaleDateString('en-US', {
                                                    year: 'numeric', month: 'short', day: 'numeric',
                                                })}
                                                {' · '}
                                                {items.length} item{items.length !== 1 ? 's' : ''}
                                                {status !== 'expired' && ` · ${days} days remaining`}
                                            </p>
                                        </div>
                                        <svg className="w-5 h-5 text-[var(--brand-slate)] flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                                        </svg>
                                    </div>
                                </Card>
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
