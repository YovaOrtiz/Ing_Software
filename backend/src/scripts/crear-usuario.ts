/**
 * Crea una cuenta INTERNA con cualquier rol de la tabla `rol` (Asesor, Gerente, Secretaria, Legal, Gerencias,
 * Dirección o un rol creado con crear-rol). Las cuentas internas no
 * se registran solas: las crea SAGI. En producción es la forma de darlas de alta (el seed de desarrollo no
 * corre ahí).
 *
 *   node dist/src/scripts/crear-usuario.js --rol ASESOR --correo ana@sagi.example --nombre "Ana Pérez" \
 *        --telefono 6671234567 --plaza Culiacán
 *   (en Docker:  docker compose -f docker-compose.prod.yml --env-file .env.produccion exec backend node dist/src/scripts/crear-usuario.js ...)
 *
 * Genera una contraseña aleatoria y la muestra UNA vez; la persona debe cambiarla al entrar (Mi cuenta).
 * --rol GERENTE_PLAZA con --plaza crea la plaza si no existe (una plaza tiene un solo gerente).
 */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';

// Roles con una fila de perfil propia (nombre, teléfono, plaza). Los demás roles solo necesitan la cuenta.
const CON_PERFIL = ['ASESOR', 'GERENTE_PLAZA', 'SECRETARIA'];

function args() {
  const a: Record<string, string> = {};
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i += 2) {
    if (!v[i]?.startsWith('--') || v[i + 1] === undefined)
      throw new Error(
        `Argumento inválido cerca de «${v[i]}». Usa --nombre valor.`,
      );
    a[v[i].slice(2)] = v[i + 1];
  }
  return a;
}

async function main() {
  const a = args();
  const rol = a.rol ?? '';
  const prisma = new PrismaClient();
  const fila = await prisma.rol.findUnique({ where: { codigo: rol } });
  if (!fila || !fila.activo || rol === 'DUENO_CLIENTE') {
    const validos = (
      await prisma.rol.findMany({ where: { activo: true, NOT: { codigo: 'DUENO_CLIENTE' } }, orderBy: { id: 'asc' } })
    ).map((r) => r.codigo);
    await prisma.$disconnect();
    throw new Error(`--rol debe ser uno de: ${validos.join(', ')}.`);
  }
  const correo = (a.correo ?? '').toLowerCase().trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo) || correo.length > 120)
    throw new Error('--correo no es un correo válido.');
  const perfil = CON_PERFIL.includes(rol);
  if (perfil) {
    if (!a.nombre || a.nombre.trim().length < 2)
      throw new Error('--nombre es obligatorio para este rol.');
    if (!/^\d{10}$/.test(a.telefono ?? ''))
      throw new Error('--telefono debe tener 10 dígitos.');
  }
  if ((rol === 'ASESOR' || rol === 'GERENTE_PLAZA') && !a.plaza)
    throw new Error(
      '--plaza (ciudad) es obligatoria para Asesor y Gerente de Plaza.',
    );

  try {
    if (await prisma.usuario.findUnique({ where: { correo } }))
      throw new Error('Ya existe una cuenta con ese correo.');
    const contrasena = randomBytes(15).toString('base64url'); // 20 caracteres
    const hash = await argon2.hash(contrasena);

    await prisma.$transaction(async (tx) => {
      const u = await tx.usuario.create({
        data: { correo, rol_id: fila.id, hash_contrasena: hash },
      });
      if (rol === 'GERENTE_PLAZA') {
        if (await tx.plaza.findUnique({ where: { ciudad: a.plaza } }))
          throw new Error(`La plaza «${a.plaza}» ya tiene gerente.`);
        const g = await tx.gerente_plaza.create({
          data: {
            usuario_id: u.id,
            nombre: a.nombre.trim(),
            telefono: a.telefono,
            correo,
          },
        });
        await tx.plaza.create({
          data: {
            nombre: `Plaza ${a.plaza}`,
            ciudad: a.plaza,
            gerente_id: g.id,
          },
        });
      } else if (rol === 'ASESOR') {
        const plaza = await tx.plaza.findUnique({ where: { ciudad: a.plaza } });
        if (!plaza)
          throw new Error(
            `No existe la plaza «${a.plaza}». Crea primero a su Gerente.`,
          );
        await tx.asesor.create({
          data: {
            usuario_id: u.id,
            plaza_id: plaza.id,
            gerente_id: plaza.gerente_id,
            nombre: a.nombre.trim(),
            telefono: a.telefono,
            correo,
            carga_maxima: Number(a.carga ?? 10),
          },
        });
      } else if (rol === 'SECRETARIA') {
        await tx.secretaria.create({
          data: {
            usuario_id: u.id,
            nombre: a.nombre.trim(),
            telefono: a.telefono,
            correo,
          },
        });
      }
    });
    console.log(`✔ Cuenta creada: ${correo} (${rol})`);
    console.log(`  Contraseña inicial (se muestra solo ahora): ${contrasena}`);
    console.log('  Pídele que la cambie al entrar, en «Mi cuenta».');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: Error) => {
  console.error(`✘ ${e.message}`);
  process.exit(1);
});
