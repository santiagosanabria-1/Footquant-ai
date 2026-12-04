import { SidebarInset, SidebarProvider } from '@footquant/ui/components/sidebar';
import { AppHeader } from '@/components/shell/app-header';
import { AppSidebar } from '@/components/shell/app-sidebar';

/** Área autenticada: proxy.ts redirige sin cookie y la API valida la sesión en cada dato. */
export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <AppHeader />
        <div id="contenido" className="flex-1">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
