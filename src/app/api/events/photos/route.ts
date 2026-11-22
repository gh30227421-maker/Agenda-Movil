import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

async function getAuthenticatedClient(request: Request) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;

  const token = authHeader.replace('Bearer ', '').trim();
  if (!token) return null;

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false }
  });

  const { data: { user }, error } = await client.auth.getUser(token);
  if (error || !user) return null;

  return { client, user };
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthenticatedClient(request);
    if (!auth) {
      return NextResponse.json({ error: 'No autorizado. Inicie sesión nuevamente.' }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const eventId = (formData.get('event_id') as string)?.trim();
    const caption = formData.get('caption') as string;
    const category = (formData.get('category') as string) || 'General';

    if (!file || !eventId) {
      return NextResponse.json(
        { error: 'Faltan campos obligatorios: file, event_id' },
        { status: 400 }
      );
    }

    // Validar tamaño máximo (5 MB)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'La imagen supera el límite máximo permitido de 5 MB.' },
        { status: 400 }
      );
    }

    // Validar tipo MIME permitido y asignar extensión segura
    const safeExt = ALLOWED_MIME_TYPES[file.type];
    if (!safeExt) {
      return NextResponse.json(
        { error: 'Formato de archivo no permitido. Solo se aceptan imágenes JPG, PNG, WEBP o GIF.' },
        { status: 400 }
      );
    }

    // Sanitizar eventId para evitar path traversal
    const safeEventId = eventId.replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `${safeEventId}/${crypto.randomUUID()}.${safeExt}`;

    const { error: uploadError } = await auth.client.storage
      .from('event_photos')
      .upload(fileName, file, {
        cacheControl: '3600',
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      console.error('Error uploading file to storage:', uploadError);
      return NextResponse.json({ error: 'Error al subir la imagen' }, { status: 500 });
    }

    const { data: publicUrlData } = auth.client.storage
      .from('event_photos')
      .getPublicUrl(fileName);

    const publicUrl = publicUrlData.publicUrl;

    const { data: dbData, error: dbError } = await auth.client
      .from('event_photos')
      .insert({
        event_id: eventId,
        photo_url: publicUrl,
        caption: caption || null,
        category: category,
        uploaded_by: auth.user.id
      } as any)
      .select()
      .single();

    if (dbError) {
      console.error('Error insertando metadatos en BD:', dbError);
      return NextResponse.json({ error: 'Error al guardar metadatos de la imagen' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: dbData });
  } catch (error: any) {
    console.error('Excepción en POST /api/events/photos:', error);
    return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get('event_id');

  try {
    let query = supabase.from('event_photos').select('*').order('created_at', { ascending: false });

    if (eventId) {
      query = query.eq('event_id', eventId);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: 'Error al obtener fotos' }, { status: 500 });
    }

    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await getAuthenticatedClient(request);
  if (!auth) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const photoId = searchParams.get('id');

  if (!photoId) {
    return NextResponse.json({ error: 'ID de foto requerido' }, { status: 400 });
  }

  try {
    const { data: photo, error: fetchError } = await auth.client
      .from('event_photos')
      .select('photo_url')
      .eq('id', photoId)
      .single();

    if (fetchError || !photo) {
      return NextResponse.json({ error: 'Foto no encontrada' }, { status: 404 });
    }

    const urlParts = (photo as any).photo_url.split('/event_photos/');
    if (urlParts.length > 1) {
      const storagePath = urlParts[1];
      const { error: storageError } = await auth.client.storage.from('event_photos').remove([storagePath]);
      if (storageError) console.error('Error borrando de storage:', storageError);
    }

    const { error: dbError } = await auth.client.from('event_photos').delete().eq('id', photoId);

    if (dbError) {
      return NextResponse.json({ error: 'Error al eliminar metadatos' }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
