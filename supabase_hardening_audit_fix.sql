-- ==============================================================================
-- SCRIPT CONSOLIDADO DE SEGURIDAD Y LIMPIEZA (AUDITORÍA BNC MÓVIL)
-- Ejecutar en el SQL Editor de Supabase
-- ==============================================================================

BEGIN;

-- 1. SINCRONIZAR ROLES DE ADMINISTRADOR EN public.profiles Y app_metadata
-- Asegura que los administradores actuales mantengan su acceso sin depender de user_metadata editable
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

INSERT INTO public.profiles (id, role)
SELECT
    id,
    COALESCE(raw_app_meta_data->>'role', raw_user_meta_data->>'role', 'user')
FROM auth.users
ON CONFLICT (id) DO UPDATE
SET role = EXCLUDED.role;

-- Sincronizar también hacia raw_app_meta_data en auth.users (no modificable por el cliente)
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', COALESCE(raw_user_meta_data->>'role', 'user'))
WHERE raw_user_meta_data ? 'role';

-- 2. ENDURECER POLÍTICAS RLS EN CIFRAS OPERATIVAS Y SALDOS DE CIERRE
-- (Elimina acceso público/anónimo manteniendo acceso total a usuarios autenticados)
ALTER TABLE public.cifras_operativas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir lectura y escritura a todos en cifras_operativas" ON public.cifras_operativas;
DROP POLICY IF EXISTS "Authenticated users full access on cifras_operativas" ON public.cifras_operativas;
CREATE POLICY "Authenticated users full access on cifras_operativas"
    ON public.cifras_operativas FOR ALL
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL)
    WITH CHECK ((select auth.uid()) IS NOT NULL);

ALTER TABLE public.saldos_financieros_cierre ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Permitir lectura y escritura a todos en saldos_financieros_cierre" ON public.saldos_financieros_cierre;
DROP POLICY IF EXISTS "Authenticated users full access on saldos_financieros_cierre" ON public.saldos_financieros_cierre;
CREATE POLICY "Authenticated users full access on saldos_financieros_cierre"
    ON public.saldos_financieros_cierre FOR ALL
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL)
    WITH CHECK ((select auth.uid()) IS NOT NULL);

-- 3. ENDURECER POLÍTICAS RLS EN SEGUIMIENTO DE RENTABILIDAD (12 MESES)
-- (Revoca permisos CRUD anónimos; mantiene CRUD para usuarios autenticados)
ALTER TABLE public.event_rentability_tracking ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow anon read access" ON public.event_rentability_tracking;
DROP POLICY IF EXISTS "Allow anon insert access" ON public.event_rentability_tracking;
DROP POLICY IF EXISTS "Allow anon update access" ON public.event_rentability_tracking;
DROP POLICY IF EXISTS "Allow anon delete access" ON public.event_rentability_tracking;

-- 4. ENDURECER POLÍTICAS EN GESTIÓN EN VIVO (live_config y registros_en_vivo)
-- Permite que el formulario público /captura/[eventId] siga leyendo live_config e insertando registros,
-- pero bloquea que usuarios sin sesión modifiquen live_config o lean las cédulas registradas.
ALTER TABLE public.live_config ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public update live_config" ON public.live_config;
DROP POLICY IF EXISTS "Allow authenticated update live_config" ON public.live_config;
CREATE POLICY "Allow authenticated update live_config"
    ON public.live_config FOR UPDATE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL)
    WITH CHECK ((select auth.uid()) IS NOT NULL);

ALTER TABLE public.registros_en_vivo ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public select on registros_en_vivo" ON public.registros_en_vivo;
DROP POLICY IF EXISTS "Allow authenticated select on registros_en_vivo" ON public.registros_en_vivo;
CREATE POLICY "Allow authenticated select on registros_en_vivo"
    ON public.registros_en_vivo FOR SELECT
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

-- 5. RESTRINGIR LECTURA DE ACTIVOS Y FOTOS A USUARIOS AUTENTICADOS
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.assets;
DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.assets;
CREATE POLICY "Enable read access for authenticated users"
    ON public.assets FOR SELECT
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

-- 6. ELIMINAR TABLA LEGADA event_metrics (0 referencias en el código actual)
DROP TABLE IF EXISTS public.event_metrics;

COMMIT;
