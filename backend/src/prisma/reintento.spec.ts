import { ConflictException } from '@nestjs/common';
import { conReintento } from './reintento';

const deadlock = () => Object.assign(new Error('deadlock'), { code: 'P2034' });

describe('conReintento (deadlocks de la base)', () => {
  it('devuelve el resultado si no hay error', async () => {
    const fn = jest.fn().mockResolvedValue('ok');
    await expect(conReintento(fn)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('reintenta un deadlock y termina bien', async () => {
    const fn = jest
      .fn()
      .mockRejectedValueOnce(deadlock())
      .mockRejectedValueOnce(deadlock())
      .mockResolvedValue('ok');
    await expect(conReintento(fn)).resolves.toBe('ok');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('si el deadlock persiste, responde 409 en vez de un error del servidor', async () => {
    const fn = jest.fn().mockRejectedValue(deadlock());
    await expect(conReintento(fn)).rejects.toBeInstanceOf(ConflictException);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('no reintenta otros errores', async () => {
    const e = Object.assign(new Error('x'), { code: 'P2002' });
    const fn = jest.fn().mockRejectedValue(e);
    await expect(conReintento(fn)).rejects.toBe(e);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
