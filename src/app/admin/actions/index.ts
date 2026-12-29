'use server';

import { createClient, createServiceClient } from '@/lib/supabase/server';
import { calculateRewards, REWARD_DISCOUNT_AMOUNT } from '@/lib/rewards';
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

export interface AdminLogRewardInput {
    customerId: string;
    watchModel: string;
    batteryNumbers: string;
    serviceDate: string;
}

export async function logRewardBattery(
    input: AdminLogRewardInput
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

    // Verify caller is an admin for this shop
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

    const serviceClient = await createServiceClient();

    // Verify customer belongs to this shop
    const { data: customer } = await serviceClient
        .from('customers')
        .select('id, shop_id')
        .eq('id', input.customerId)
        .eq('shop_id', membership.shop_id)
        .maybeSingle();

    if (!customer) {
        return { ok: false, error: 'Customer not found.' };
    }

    // Verify customer is at 4/4 points
    const { data: receiptsData } = await serviceClient
        .from('receipts')
        .select('id, receipt_items(id)')
        .eq('customer_id', input.customerId)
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
            error: 'This customer is not currently at 4/4 points.',
        };
    }

    const expiresAt = new Date(parsedDate);
    expiresAt.setMonth(expiresAt.getMonth() + 12);

    // Use service client because RLS only allows customer self-insert on receipts/receipt_items
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: receipt, error: receiptError } = await (serviceClient.from('receipts') as any)
        .insert({
            customer_id: input.customerId,
            shop_id: membership.shop_id,
            image_path: null,
            service_date: parsedDate.toISOString(),
            raw_text: `Reward redemption: $${REWARD_DISCOUNT_AMOUNT} Off Battery (logged by staff)`,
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
    const { error: itemError } = await (serviceClient.from('receipt_items') as any).insert({
        receipt_id: receipt.id,
        shop_id: membership.shop_id,
        watch_model: watchModel,
        brand_code: batteryNumbers || null,
        price: 0,
        confirmed: true,
    });

    if (itemError) {
        return { ok: false, error: itemError.message };
    }

    revalidatePath('/admin');
    revalidatePath('/admin/customers');
    revalidatePath('/dashboard');
    return { ok: true };
}
