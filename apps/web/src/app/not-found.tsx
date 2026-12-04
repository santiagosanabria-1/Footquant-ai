import Link from 'next/link';
import { StateMessage } from '@footquant/ui/components/state-message';

export default function NotFound() {
  return (
    <main id="contenido" className="mx-auto max-w-xl px-4 py-16">
      <StateMessage
        variant="empty"
        title="Página no encontrada"
        description="La dirección no existe o ya no está disponible."
        action={
          <Link href="/" className="text-sm font-medium text-info-strong underline-offset-4 hover:underline">
            Volver al inicio
          </Link>
        }
      />
    </main>
  );
}
