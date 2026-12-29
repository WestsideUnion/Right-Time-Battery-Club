'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { calculateRewards, REWARD_DISCOUNT_AMOUNT } from '@/lib/rewards';

export interface ClaimRewardInput {
    watchModel: string;
    batteryNumbers: string;
    serviceDate: string;
    imagePath?: string | null;
}

export async function claimOwnRewardBattery(
    input: ClaimRewardInput
): Promise<{ ok: boolean; error?: string }> {
    const watchModel = input.watchModel.trim();
    const batteryNumbers = input.batteryNumbers.trim();
    const serviceDateStr = input.serviceDate.trim();

    if (!watchModel) {
        return { ok: false, error: 'Please enter the watch brand or model.' };
    }

    const parsedDate = serviceDateStr ? new Date(serviceDateStr) : new Date();
    if (isNaN(parsedDate.getTime())) {
        return { ok: false, error: 'Please choose a valid service date.' };
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: 'Please sign in first.' };

    const { data: customerData } = await supabase
        .from('customers')
        .select('id, shop_id')
        .eq('auth_user_id', user.id)
        .maybeSingle();

    const customer = customerData as { id: string; shop_id: string } | null;
    if (!customer) {
        return { ok: false, error: 'Customer profile not found.' };
    }

    // Verify customer actually has 4/4 points unlocked
    const { data: receiptsData } = await supabase
        .from('receipts')
        .select('id, receipt_items(id)')
        .eq('customer_id', customer.id)
        .eq('status', 'confirmed');

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const earnedPoints = ((receiptsData as any[]) || []).reduce(
        (sum, r) => sum + ((r.receipt_items && r.receipt_items.length) || 0),
        0
    );
    const rewards = calculateRewards(earnedPoints);
    if (!rewards.hasRewardOffer) {
        return {
            ok: false,
            error: 'Your $25 off reward is only available once you reach 4/4 points.',
        };
    }

    const expiresAt = new Date(parsedDate);
    expiresAt.setMonth(expiresAt.getMonth() + 12);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: receipt, error: receiptError } = await (supabase.from('receipts') as any)
        .insert({
            customer_id: customer.id,
            shop_id: customer.shop_id,
            image_path: input.imagePath || null,
            service_date: parsedDate.toISOString(),
            raw_text: `Reward redemption: $${REWARD_DISCOUNT_AMOUNT} Off Battery (customer logged)`,
            status: 'confirmed',
            confirmed_at: new Date().toISOString(),
            expires_at: expiresAt.toISOString(),
        })
        .select('id')
        .single();

    if (receiptError || !receipt) {
        return { ok: false, error: receiptError?.message || 'Failed to save reward battery.' };
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: itemError } = await (supabase.from('receipt_items') as any).insert({
        receipt_id: receipt.id,
        shop_id: customer.shop_id,
        watch_model: watchModel,
        brand_code: batteryNumbers || null,
        price: 0,
        confirmed: true,
    });

    if (itemError) {
        return { ok: false, error: itemError.message };
    }

    revalidatePath('/dashboard');
    revalidatePath('/admin');
    revalidatePath('/admin/customers');
    return { ok: true };
}
