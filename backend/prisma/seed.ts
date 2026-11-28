/* Datos de DESARROLLO. No usar en producción. Idempotente: se puede correr varias veces. */
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ahoraLocal } from '../src/reglas';

const prisma = new PrismaClient();
// Cada cuenta de desarrollo tiene su propia contraseña (prisma/cuentas-desarrollo.json). SEED_PASSWORD, si se
// define, sustituye la de TODAS (es lo que exige un entorno real).
const CLAVES: Record<string, string> = JSON.parse(readFileSync(join(__dirname, 'cuentas-desarrollo.json'), 'utf8'));

/** Los roles y sus permisos los crea la migración 008; el seed solo asigna cada cuenta a su rol (por código). */
async function usuario(correo: string, rol: string) {
  const clave = process.env.SEED_PASSWORD ?? CLAVES[correo.split('@')[0]];
  if (!clave) throw new Error(`Sin contraseña definida para ${correo}`);
  const hash_contrasena = await argon2.hash(clave);
  const r = await prisma.rol.findUniqueOrThrow({ where: { codigo: rol } });
  // update NO toca el rol: si alguien cambió el rol de una cuenta en la base, volver a sembrar no lo deshace.
  return prisma.usuario.upsert({ where: { correo }, update: { hash_contrasena }, create: { correo, rol_id: r.id, hash_contrasena } });
}

async function main() {
  // Estas cuentas existen solo para desarrollo y su contraseña es pública (README): jamás en producción
  // con la contraseña por defecto. Para sembrar un entorno real hay que autorizarlo y poner una propia.
  if (process.env.NODE_ENV === 'production') {
    if (process.env.SEED_PERMITIR_PRODUCCION !== 'si' || !process.env.SEED_PASSWORD || Object.values(CLAVES).includes(process.env.SEED_PASSWORD))
      throw new Error('El seed de desarrollo no corre en producción. Si de verdad lo necesitas: SEED_PERMITIR_PRODUCCION=si y una SEED_PASSWORD propia y larga.');
  }
  const tel = '6671000000';

  // Gerentes y plazas
  const gCuliacan = await usuario('gerente.culiacan@sagi.test', 'GERENTE_PLAZA');
  const gMazatlan = await usuario('gerente.mazatlan@sagi.test', 'GERENTE_PLAZA');
  const gc = await prisma.gerente_plaza.upsert({ where: { usuario_id: gCuliacan.id }, update: {},
    create: { usuario_id: gCuliacan.id, nombre: 'Roberto Salazar', telefono: tel, correo: gCuliacan.correo } });
  const gm = await prisma.gerente_plaza.upsert({ where: { usuario_id: gMazatlan.id }, update: {},
    create: { usuario_id: gMazatlan.id, nombre: 'Lucía Ibarra', telefono: tel, correo: gMazatlan.correo } });
  const plazaC = await prisma.plaza.upsert({ where: { ciudad: 'Culiacán' }, update: {}, create: { nombre: 'Plaza Culiacán', ciudad: 'Culiacán', gerente_id: gc.id } });
  const plazaM = await prisma.plaza.upsert({ where: { ciudad: 'Mazatlán' }, update: {}, create: { nombre: 'Plaza Mazatlán', ciudad: 'Mazatlán', gerente_id: gm.id } });

  // Asesores
  const asesores = [
    { correo: 'asesor1@sagi.test', nombre: 'Laura Pérez', plaza: plazaC.id, gerente: gc.id },
    { correo: 'asesor2@sagi.test', nombre: 'Miguel Ángel Soto', plaza: plazaC.id, gerente: gc.id },
    { correo: 'asesor3@sagi.test', nombre: 'Daniela Ruiz', plaza: plazaM.id, gerente: gm.id },
  ];
  for (const a of asesores) {
    const u = await usuario(a.correo, 'ASESOR');
    await prisma.asesor.upsert({ where: { usuario_id: u.id }, update: {},
      create: { usuario_id: u.id, plaza_id: a.plaza, gerente_id: a.gerente, nombre: a.nombre, telefono: tel, correo: a.correo, carga_maxima: 10 } });
  }

  // Secretaria y roles sin datos propios
  const us = await usuario('secretaria@sagi.test', 'SECRETARIA');
  await prisma.secretaria.upsert({ where: { usuario_id: us.id }, update: {}, create: { usuario_id: us.id, nombre: 'Patricia Montoya', telefono: tel, correo: us.correo } });
  await usuario('legal@sagi.test', 'AREA_LEGAL');
  await usuario('comercial@sagi.test', 'GERENCIA_COMERCIAL');
  await usuario('admin.propiedades@sagi.test', 'GERENCIA_ADMIN_PROPIEDADES');
  await usuario('direccion@sagi.test', 'DIRECCION_GENERAL');

  // Dueño / Cliente de prueba
  const uc = await usuario('cliente@sagi.test', 'DUENO_CLIENTE');
  await prisma.cliente.upsert({ where: { usuario_id: uc.id }, update: {}, create: { usuario_id: uc.id, nombre: 'Carlos Medina', telefono: tel, correo: uc.correo } });

  // Catálogos
  if ((await prisma.notario.count()) === 0)
    await prisma.notario.createMany({ data: [
      { nombre: 'Lic. Fernando Quintero (Notaría 12)', tipo: 'CREDIX', telefono: tel },
      { nombre: 'Lic. Andrea Beltrán (Notaría 5)', tipo: 'CREDIX', telefono: tel },
    ] });
  if ((await prisma.institucion_financiera.count()) === 0)
    await prisma.institucion_financiera.createMany({ data: [
      { nombre: 'CredixSofom', tipo: 'PROPIA' },
      { nombre: 'Banco Ejemplo (externa)', tipo: 'EXTERNA' },
    ] });
  // Porcentajes PROVISIONALES: la ERS no los define (tema abierto con Credix).
  if ((await prisma.configuracion_comision.count()) === 0)
    await prisma.configuracion_comision.create({ data: { porcentaje_asesor: 2.0, porcentaje_credix: 3.0, vigente_desde: new Date(`${ahoraLocal().fecha}T00:00:00.000Z`) } }); // fecha local, como la lee la app

  console.log('Seed listo.', process.env.NODE_ENV === 'production' ? 'Cuentas creadas con la SEED_PASSWORD indicada.' : 'Cada cuenta de desarrollo tiene su contraseña en prisma/cuentas-desarrollo.json.');
}

main().finally(() => prisma.$disconnect());
