"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Loader from '@/components/ui/Loader';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/login');
      } else if (!isAdmin) {
        router.replace('/agenda');
      }
    }
  }, [user, isAdmin, isLoading, router]);

  if (isLoading) {
    return <Loader fullScreen={false} text="Verificando permisos de administrador..." />;
  }

  if (!user || !isAdmin) {
    return null;
  }

  return <>{children}</>;
}
