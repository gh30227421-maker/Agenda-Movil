import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function verifyAdmin(request: Request) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;

  const token = authHeader.replace('Bearer ', '').trim();
  if (!token) return null;

  try {
    // 1. Verificar firma criptográfica y validez del token con Supabase Auth
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      console.warn('[API admin/users] Token inválido o expirado:', error?.message);
      return null;
    }

    // 2. Verificar rol administrador exclusivamente en app_metadata (no editable por el usuario) o public.profiles
    if (user.app_metadata?.role === 'admin') {
      return user;
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    if (profile?.role === 'admin') {
      return user;
    }

    console.warn('[API admin/users] Usuario sin permisos de administrador:', user.email);
    return null;
  } catch (err) {
    console.error('[API admin/users] Error inesperado en verifyAdmin:', err);
    return null;
  }
}

export async function GET(request: Request) {
  const adminUser = await verifyAdmin(request);
  if (!adminUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { data, error } = await supabaseAdmin.auth.admin.listUsers();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const users = data.users.map(u => ({
    id: u.id,
    email: u.email,
    created_at: u.created_at,
    last_sign_in_at: u.user_metadata?.ultimo_acceso || u.last_sign_in_at,
    role: u.app_metadata?.role || u.user_metadata?.role || 'user',
  }));

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const adminUser = await verifyAdmin(request);
  if (!adminUser) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { email, password, role } = await request.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const assignedRole = role === 'admin' ? 'admin' : 'user';

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: assignedRole },
      user_metadata: { role: assignedRole }
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Sincronizar también en public.profiles si la tabla existe
    if (data.user) {
      await supabaseAdmin
        .from('profiles')
        .upsert({ id: data.user.id, role: assignedRole }, { onConflict: 'id' });
    }

    return NextResponse.json({ user: { id: data.user.id, email: data.user.email } }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Internal Error' }, { status: 500 });
  }
}
