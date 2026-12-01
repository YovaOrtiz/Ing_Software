/**
 * Crea (o actualiza) un ROL con sus permisos. Un rol es una fila de la tabla `rol`; sus permisos son filas de
 * `rol_permiso`. No hace falta tocar el código: el backend lee los permisos de la base (se aplican en segundos).
 *
 *   node dist/src/scripts/crear-rol.js --listar                       roles existentes con sus permisos
 *   node dist/src/scripts/crear-rol.js --permisos                     permisos que se pueden asignar
 *   node dist/src/scripts/crear-rol.js --codigo SUPERVISOR_LEGAL --nombre "Supervisor legal" \
 *        --descripcion "Revisa documentos y ve reportes" --permisos legal.revisar,archivos.ver,reportes.ver
 *
 * Si el rol ya existe (y no es uno de los 8 de sistema) sus permisos se REEMPLAZAN por los indicados.
 * Después se asigna a una cuenta con:  UPDATE usuario SET rol_id = (SELECT id FROM rol WHERE codigo='SUPERVISOR_LEGAL')
 * WHERE correo = '…';   o creando la cuenta con crear-usuario.js --rol SUPERVISOR_LEGAL.
 *
 * Un permiso abre RUTAS y PANTALLAS. Los que operan sobre datos personales (casos.atender, valoracion.gestionar,
 * plaza.administrar, agenda…) además exigen que la cuenta tenga su perfil (fila en asesor, gerente_plaza…).
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

function args() {
  const a: Record<string, string> = {};
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length;) {
    if (!v[i].startsWith('--'))
      throw new Error(`Argumento inválido «${v[i]}».`);
    const k = v[i].slice(2);
    if (v[i + 1] === undefined || v[i + 1].startsWith('--')) {
      a[k] = '';
      i += 1;
    } else {
      a[k] = v[i + 1];
      i += 2;
    }
  }
  return a;
}

async function main() {
  const a = args();
  if ('listar' in a) {
    for (const r of await prisma.rol.findMany({
      orderBy: { id: 'asc' },
      include: {
        permisos: { include: { permiso: true } },
        _count: { select: { usuarios: true } },
      },
    }))
      console.log(
        `${r.codigo}${r.de_sistema ? ' (sistema)' : ''}${r.activo ? '' : ' [INACTIVO]'} · ${r.nombre} · ${r._count.usuarios} usuario(s)\n   ${
          r.permisos
            .map((p) => p.permiso.codigo)
            .sort()
            .join(', ') || '(sin permisos)'
        }`,
      );
    return;
  }
  if ('permisos' in a && !a.codigo) {
    for (const p of await prisma.permiso.findMany({
      orderBy: { codigo: 'asc' },
    }))
      console.log(`${p.codigo.padEnd(24)} ${p.descripcion}`);
    return;
  }

  const codigo = (a.codigo ?? '').toUpperCase().trim();
  if (!/^[A-Z][A-Z0-9_]{2,39}$/.test(codigo))
    throw new Error(
      '--codigo debe ser MAYÚSCULAS_CON_GUION_BAJO (3 a 40 caracteres), p. ej. SUPERVISOR_LEGAL.',
    );
  if (!a.nombre || a.nombre.trim().length < 3)
    throw new Error('--nombre es obligatorio (lo que verá la persona).');
  const pedidos = [
    ...new Set(
      (a.permisos ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  if (!pedidos.length)
    throw new Error(
      '--permisos es obligatorio: lista separada por comas. Mira los disponibles con --permisos.',
    );
  const existentes = await prisma.permiso.findMany({
    where: { codigo: { in: pedidos } },
  });
  const faltan = pedidos.filter((c) => !existentes.some((e) => e.codigo === c));
  if (faltan.length)
    throw new Error(
      `Permisos que no existen: ${faltan.join(', ')}. Mira los disponibles con --permisos.`,
    );

  const previo = await prisma.rol.findUnique({ where: { codigo } });
  if (previo?.de_sistema)
    throw new Error(
      `«${codigo}» es un rol de sistema: no se modifica con este script.`,
    );

  await prisma.$transaction(async (tx) => {
    const r = await tx.rol.upsert({
      where: { codigo },
      update: {
        nombre: a.nombre.trim(),
        descripcion: a.descripcion?.trim() || null,
        activo: true,
      },
      create: {
        codigo,
        nombre: a.nombre.trim(),
        descripcion: a.descripcion?.trim() || null,
      },
    });
    await tx.rol_permiso.deleteMany({ where: { rol_id: r.id } });
    await tx.rol_permiso.createMany({
      data: existentes.map((p) => ({ rol_id: r.id, permiso_id: p.id })),
    });
  });
  console.log(
    `✔ Rol ${previo ? 'actualizado' : 'creado'}: ${codigo} con ${existentes.length} permiso(s): ${pedidos.join(', ')}`,
  );
}

main()
  .catch((e: Error) => {
    console.error(`✘ ${e.message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
