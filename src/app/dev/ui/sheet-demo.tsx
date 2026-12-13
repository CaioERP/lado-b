'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { List, ListRow } from '@/components/ui/list-row';
import { Score } from '@/components/ui/score';
import { Sheet } from '@/components/ui/sheet';

interface SheetDemoProps {
  sampleCoverSrc: string;
}

export function SheetDemo({ sampleCoverSrc }: SheetDemoProps) {
  const [open, setOpen] = useState(false);

  return (
    <div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Abrir folha de avaliação
      </Button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Avaliar disco"
        description="No celular abre por baixo; em telas a partir de 768px aparece centralizado."
      >
        <div className="space-y-5">
          <div className="flex items-center gap-3.5">
            <Cover src={sampleCoverSrc} alt="Clube da Esquina" size="md" />
            <div className="min-w-0 flex-1">
              <p className="display-condensed truncate text-title text-papel">Clube da Esquina</p>
              <p className="truncate text-body text-encarte">Milton Nascimento e Lô Borges</p>
              <p className="text-caption tabular-nums text-encarte">1972</p>
            </div>
            <Score value={9.5} size="md" tone="mine" />
          </div>

          <List aria-label="Resumo da rodada">
            <ListRow
              trailing={<span className="text-caption tabular-nums text-encarte">4 de 6</span>}
            >
              <span className="text-body text-papel">Amigos que já votaram</span>
            </ListRow>
            <ListRow
              trailing={<span className="text-caption text-contraponto">Ocultas até domingo</span>}
            >
              <span className="text-body text-papel">Notas da rodada</span>
            </ListRow>
          </List>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Publicar nota
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
