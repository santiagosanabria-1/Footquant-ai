'use client';

import { Button } from '@footquant/ui/components/button';
import { StateMessage } from '@footquant/ui/components/state-message';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="contenido" className="mx-auto max-w-xl px-4 py-16">
      <StateMessage
        variant="error"
        title="Algo salió mal"
        description="Se produjo un error inesperado al mostrar esta página."
        action={
          <Button variant="outline" size="sm" onClick={reset}>
            Reintentar
          </Button>
        }
      />
    </main>
  );
}
