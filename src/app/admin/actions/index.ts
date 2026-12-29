'use server';

import { createClient } from '@/lib/supabase/server';
import { calculateRewards, POINTS_PER_FREE_BATTERY } from '@/lib/rewards';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export async function searchReceipts(formData: FormData) {
    const query = formData.get('query')?.toString();
    if (query) {
        redirect(`/admin?q=${encodeURIComponent(query)}`);
    } else {
        redirect('/admin');
    }
}

export async function deleteReceipt(receiptId: string) {
    const supabase = await createClient();

    // Verify admin
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Unauthorized');

    const { data: membership } = await supabase
        .from('shop_members')
        .select('role')
        .eq('user_id', user.id)
        .single();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (!membership || (membership as any).role !== 'admin') {
        throw new Error('Unauthorized');
    }

    const { error } = await supabase
        .from('receipts')
        .delete()
        .eq('id', receiptId);

    if (error) throw error;

    revalidatePath('/admin');
    redirect('/admin');
}

export async function redeemFreeBattery(customerId: string): Promise<{ ok: boolean; error?: string }> {
    const supabase = await createClient();

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'Unauthorized' };

    const { data: membershipData } = await supabase
        .from('shop_members')
        .select('shop_id, role')
        .eq('user_id', user.id)
        .maybeSingle();

    const membership = membershipData as { shop_id: string; role: string } | null;
    if (!membership || membership.role !== 'admin') {
        return { ok: false, error: 'Forbidden' };
    }

    // Verify customer belongs to this shop
    const { data: customer } = await supabase
        .from('customers')
        .select('id, shop_id')
        .eq('id', customerId)
        .eq('shop_id', membership.shop_id)
        .maybeSingle();

    if (!customer) {
        return { ok: false, error: 'Customer not found' };
    }

    // Verify customer has enough available points
    const { data: receiptsData } = await supabase
        .from('receipts')
        .select('id, status, receipt_items(id)')
        .eq('customer_id', customerId)
        .eq('status', 'confirmed');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const earnedPoints = ((receiptsData as any[]) || []).reduce(
        (sum, r) => sum + ((r.receipt_items && r.receipt_items.length) || 0),
        0
    );

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: redemptionsData, error: redemptionsError } = await (supabase.from('reward_redemptions') as any)
        .select('points_used')
        .eq('customer_id', customerId);

    if (redemptionsError) {
        return {
            ok: false,
            error: 'Run migration 010_reward_redemptions.sql in Supabase first to enable redemptions.',
        };
    }

    const redeemedPoints = ((redemptionsData as Array<{ points_used?: number }>) || []).reduce(
        (sum, row) => sum + (Number(row.points_used) || 0),
        0
    );

    const rewards = calculateRewards(earnedPoints, redeemedPoints);
    if (rewards.freeOffersAvailable < 1) {
        return { ok: false, error: 'Customer does not have enough points for a free offer.' };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: insertError } = await (supabase.from('reward_redemptions') as any).insert({
        customer_id: customerId,
        shop_id: membership.shop_id,
        points_used: POINTS_PER_FREE_BATTERY,
        redeemed_by: user.id,
        notes: 'Free battery change offer redeemed in store',
    });

    if (insertError) {
        return { ok: false, error: insertError.message };
    }

    revalidatePath('/admin/customers');
    revalidatePath('/dashboard');
    return { ok: true };
}
