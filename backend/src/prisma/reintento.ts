import { ConflictException } from '@nestjs/common';

/**
 * Un deadlock de la base (Prisma P2034) revierte una de las dos transacciones que compiten.
 * Se reintenta unas veces: la repetición ve el estado ya cambiado y responde bien (éxito o un
 * 409 claro). Si sigue fallando, se avisa al usuario en vez de devolver un error del servidor.
 */
export async function conReintento<T>(
  fn: () => Promise<T>,
  intentos = 3,
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if ((e as { code?: string }).code !== 'P2034') throw e;
      if (i >= intentos)
        throw new ConflictException(
          'Hay mucha actividad en este momento. Inténtalo de nuevo.',
        );
      await new Promise((r) => setTimeout(r, 30 * i));
    }
  }
}
