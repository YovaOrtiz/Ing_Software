import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { tipoArchivoReal } from '../reglas';

export type Carpeta = 'fotos' | 'documentos';
const LIMITE: Record<Carpeta, number> = {
  fotos: 5 * 1024 * 1024,
  documentos: 10 * 1024 * 1024,
};
const PERMITIDOS: Record<Carpeta, string[]> = {
  fotos: ['image/jpeg', 'image/png', 'image/webp'],
  documentos: ['image/jpeg', 'image/png', 'application/pdf'],
};

/** Almacenamiento privado: fuera de cualquier carpeta pública, con nombres aleatorios. */
@Injectable()
export class AlmacenService {
  private raiz = process.env.UPLOADS_DIR ?? path.join(process.cwd(), 'uploads');

  /** Valida el contenido real del archivo (no la extensión ni el tipo que declara el cliente). */
  async guardar(carpeta: Carpeta, archivo: Express.Multer.File | undefined) {
    if (!archivo?.buffer?.length)
      throw new BadRequestException('Selecciona un archivo.');
    if (archivo.size > LIMITE[carpeta])
      throw new BadRequestException(
        `El archivo pesa demasiado. El máximo es ${LIMITE[carpeta] / 1024 / 1024} MB.`,
      );
    const real = tipoArchivoReal(archivo.buffer);
    if (!real || !PERMITIDOS[carpeta].includes(real.mime))
      throw new BadRequestException(
        carpeta === 'fotos'
          ? 'La foto debe ser JPG, PNG o WEBP.'
          : 'El documento debe ser PDF, JPG o PNG.',
      );
    const nombre = `${randomBytes(16).toString('hex')}.${real.ext}`;
    await fs.mkdir(path.join(this.raiz, carpeta), { recursive: true });
    await fs.writeFile(path.join(this.raiz, carpeta, nombre), archivo.buffer, {
      mode: 0o600,
    });
    return { nombre, mime: real.mime };
  }

  /** basename() impide salirse de la carpeta aunque el nombre guardado fuera manipulado. */
  ruta(carpeta: Carpeta, nombre: string) {
    return path.join(this.raiz, carpeta, path.basename(nombre));
  }

  async existe(carpeta: Carpeta, nombre: string) {
    try {
      await fs.access(this.ruta(carpeta, nombre));
      return true;
    } catch {
      return false;
    }
  }

  async borrar(carpeta: Carpeta, nombre: string) {
    await fs.unlink(this.ruta(carpeta, nombre)).catch(() => undefined);
  }

  async exigir(carpeta: Carpeta, nombre: string) {
    if (!(await this.existe(carpeta, nombre)))
      throw new NotFoundException('No encontramos el archivo.');
    return this.ruta(carpeta, nombre);
  }
}
