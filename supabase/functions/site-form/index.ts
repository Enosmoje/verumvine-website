// site-form – receives the forms on verumvine.co.za
// (contact, waitlist, partner pledge, account-deletion request).
// Public endpoint: no login needed. Protected by an origin check, a hidden
// "honeypot" field, a minimum fill-in time and a per-visitor rate limit.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendPush } from '../_shared/push.ts';

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const ORIGINS = [
  'https://verumvine.co.za', 'https://www.verumvine.co.za',
  ...(Deno.env.get('SITE_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
];
const allowed = (o: string | null) =>
  !!o && (ORIGINS.includes(o) || /^https:\/\/[a-z0-9-]+\.github\.io$/i.test(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));

const INQUIRIES = ['General enquiry', 'Church or ministry onboarding', 'Partnership and sponsorship', 'Prayer and support'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LIMIT = 6;            // submissions per visitor…
const WINDOW_MIN = 15;      // …per 15 minutes

function cors(origin: string | null) {
  return {
    'Access-Control-Allow-Origin': allowed(origin) ? origin! : 'https://verumvine.co.za',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type',
    'Vary': 'Origin',
  };
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function makeReference() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return 'VV' + [...bytes].map((b) => abc[b % abc.length]).join('');
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+$/g, '').trim().slice(0, max) : '');

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  const headers = cors(origin);
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers });

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return reply({ ok: false, error: 'Not allowed.' }, 405);
  if (!allowed(origin)) return reply({ ok: false, error: 'Please use the form on verumvine.co.za.' }, 403);

  const b = await req.json().catch(() => null);
  if (!b || typeof b !== 'object') return reply({ ok: false, error: 'Please try again.' }, 400);

  const kind = String(b.kind);
  if (!['contact', 'waitlist', 'partner', 'deletion'].includes(kind)) return reply({ ok: false, error: 'Unknown form.' }, 400);

  // Bots: fill the hidden field or submit instantly. Pretend all is well, save nothing.
  if (clean(b.company, 100) || Number(b.elapsed) < 2500) {
    return reply(kind === 'partner' ? { ok: true, reference: makeReference(), amount_rands: Number(b.amount_rands) || 0, frequency: b.frequency, bank: null } : { ok: true });
  }

  const name = clean(b.name, 100);
  const email = clean(b.email, 200).toLowerCase();
  const message = clean(b.message, 3000);
  if (!EMAIL.test(email)) return reply({ ok: false, error: 'Please enter a valid email address.' }, 400);
  if (kind !== 'deletion' && name.length < 2) return reply({ ok: false, error: 'Please enter your name.' }, 400);
  if (b.consent !== true) return reply({ ok: false, error: 'Please tick the box to let us keep your details.' }, 400);
  if (kind === 'contact' && message.length < 5) return reply({ ok: false, error: 'Please write a short message.' }, 400);

  const row: Record<string, unknown> = { kind, name: name || null, email, message: message || null };
  if (kind === 'contact') row.inquiry_type = INQUIRIES.includes(b.inquiry_type) ? b.inquiry_type : 'General enquiry';
  if (kind === 'partner') {
    const amount = Math.round(Number(b.amount_rands));
    if (!Number.isFinite(amount) || amount < 10 || amount > 1000000) return reply({ ok: false, error: 'Please choose an amount between R10 and R1 000 000.' }, 400);
    row.amount_rands = amount;
    row.frequency = b.frequency === 'monthly' ? 'monthly' : 'once';
    row.reference = makeReference();
  }

  // Rate limit per visitor (IP is hashed, never stored as-is)
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  row.ip_hash = await sha256(ip + (Deno.env.get('CRON_SECRET') ?? 'verumvine'));
  const since = new Date(Date.now() - WINDOW_MIN * 60000).toISOString();
  const { count } = await supabase.from('site_submissions').select('id', { count: 'exact', head: true })
    .eq('ip_hash', row.ip_hash).gte('created_at', since);
  if ((count ?? 0) >= LIMIT) return reply({ ok: false, error: 'Thank you! We have received several messages from you. Please try again a little later.' }, 429);

  // Waitlist: one entry per email is enough
  if (kind === 'waitlist') {
    const { data: dup } = await supabase.from('site_submissions').select('id').eq('kind', 'waitlist').eq('email', email).limit(1);
    if (dup?.length) return reply({ ok: true, already: true });
  }

  let { error } = await supabase.from('site_submissions').insert(row);
  if (error?.code === '23505' && kind === 'partner') {          // reference clash – very rare
    row.reference = makeReference();
    ({ error } = await supabase.from('site_submissions').insert(row));
  }
  if (error) {
    console.error('site-form insert failed', error);
    return reply({ ok: false, error: 'Sorry, we could not save that. Please try again.' }, 500);
  }

  // Tell the VerumVine team (admins with the app installed)
  try {
    const { data: admins } = await supabase.from('profiles').select('expo_push_token').eq('is_admin', true).not('expo_push_token', 'is', null);
    const money = (n: number) => 'R' + n.toLocaleString('en-ZA');
    const title = { contact: '✉️ New website message', waitlist: '📝 New waitlist sign-up', partner: '💙 New partner pledge', deletion: '⚠️ Account deletion request' }[kind]!;
    const body = kind === 'partner'
      ? `${name}: ${money(row.amount_rands as number)} ${row.frequency === 'monthly' ? 'every month' : 'once-off'} (${row.reference})`
      : kind === 'deletion' ? email : `${name}${message ? ': ' + message.slice(0, 80) : ''}`;
    await sendPush((admins ?? []).map((a: { expo_push_token: string }) => ({ to: a.expo_push_token, title, body, data: { url: '/admin' } })));
  } catch (e) { console.error('admin push failed', e); }

  if (kind !== 'partner') return reply({ ok: true });

  // Pledge: send back the banking details to complete the gift
  const { data: s } = await supabase.from('donation_settings').select('*').eq('id', true).maybeSingle();
  const bank = s?.account_number ? {
    bank_name: s.bank_name, account_name: s.account_name, account_number: s.account_number,
    branch_code: s.branch_code, account_type: s.account_type, swift_code: s.swift_code,
  } : null;
  return reply({ ok: true, reference: row.reference, amount_rands: row.amount_rands, frequency: row.frequency, bank, paypal_url: s?.paypal_url ?? null });
});
