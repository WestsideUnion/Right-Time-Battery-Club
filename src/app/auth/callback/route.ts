import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getDisplayNameFromUser } from '@/lib/utils';

export async function GET(request: NextRequest) {
    const { searchParams, origin } = new URL(request.url);
    const code = searchParams.get('code');
    let redirect = searchParams.get('redirect');

    if (!redirect || redirect === '/') {
        redirect = '/dashboard';
    }

    if (code) {
        const supabase = await createClient();
        const { data: { user }, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) console.error('Auth Exchange Error:', error);

        if (!error && user) {
            // Ensure a customer record exists for this user
            const { data: existingCustomer } = await supabase
                .from('customers')
                .select('id, display_name')
                .eq('auth_user_id', user.id)
                .maybeSingle();

            if (!existingCustomer) {
                // Get the default shop
                const { data: shop } = await supabase
                    .from('shops')
                    .select('id')
                    .eq('slug', 'right-time')
                    .single();

                if (shop) {
                    const displayName = getDisplayNameFromUser(user);

                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const { error: insertError } = await (supabase.from('customers') as any).insert({
                        auth_user_id: user.id,
                        email: user.email!,
                        display_name: displayName || null,
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        shop_id: (shop as any).id,
                    });
                    if (insertError) console.error('Customer Insert Error:', insertError);
                }
            } else {
                // Always try to repair the name from the latest Google metadata.
                // This heals any race-condition where the first login captured
                // an empty metadata window and stored a blank display_name.
                const freshName = getDisplayNameFromUser(user);
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const existingName = (existingCustomer as any).display_name || '';

                if (freshName && freshName !== existingName) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    const { error: updateError } = await (supabase.from('customers') as any)
                        .update({ display_name: freshName })
                        // eslint-disable-next-line @typescript-eslint/no-explicit-any
                        .eq('id', (existingCustomer as any).id);
                    if (updateError) console.error('Customer Name Update Error:', updateError);
                }
            }

            // Check if user is an admin to potentially override redirect
            const { data: membershipData } = await supabase
                .from('shop_members')
                .select('role')
                .eq('user_id', user.id)
                .maybeSingle();

            const membership = membershipData as { role: string } | null;

            if (membership?.role === 'admin' && redirect === '/dashboard') {
                redirect = '/admin';
            }

            return NextResponse.redirect(`${origin}${redirect}`);
        }
    }

    // Auth error — redirect to login with error
    return NextResponse.redirect(`${origin}/login?error=auth`);
}
