import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import type { ConfirmDialogTone } from './ConfirmDialog';

export type ConfirmOptions = {
  title: string;
  message: string;
  details?: string[];
  tone?: ConfirmDialogTone;
  confirmText?: string;
  cancelText?: string;
  requireText?: string;
};

type PendingDialog = ConfirmOptions & { id: number };

/**
 * Exemplo:
 * const { confirm, dialog } = useConfirmDialog();
 * const ok = await confirm({ title: 'Cancelar escala?', message: '...', tone: 'warning' });
 * if (!ok) return;
 * // executar operação existente
 * No JSX do componente, renderize {dialog} junto ao conteúdo.
 */
export function useConfirmDialog() {
  const [current, setCurrent] = useState<PendingDialog | null>(null);
  const resolver = useRef<((result: boolean) => void) | null>(null);
  const sequence = useRef(0);

  const settle = useCallback((value: boolean) => {
    const resolve = resolver.current;
    resolver.current = null;
    setCurrent(null);
    resolve?.(value);
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    // Evita deixar uma Promise anterior sem resolução quando houver chamadas simultâneas.
    resolver.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setCurrent({ ...options, id: ++sequence.current });
    });
  }, []);

  useEffect(() => {
    return () => {
      resolver.current?.(false);
      resolver.current = null;
    };
  }, []);

  const dialog = (
    <ConfirmDialog
      key={current?.id ?? 0}
      open={current !== null}
      title={current?.title ?? ''}
      message={current?.message ?? ''}
      details={current?.details}
      tone={current?.tone}
      confirmText={current?.confirmText}
      cancelText={current?.cancelText}
      requireText={current?.requireText}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  );

  return { confirm, dialog };
}
