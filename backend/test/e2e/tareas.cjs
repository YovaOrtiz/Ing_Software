// Ejecuta UNA tarea programada real (la misma que corre el cron cada hora) tres veces y muestra cuántos
// registros movió cada pasada. La primera debe mover algo; las siguientes deben dar 0 (no repiten avisos).
//   node test/e2e/tareas.cjs creditos|atrasos|pagos|ofertas|sinofertas|escalar|solicitudes|borradores|visitas|todas
//   «todas» corre la pasada completa de cada hora (la misma que dispara el cron).
const R = process.env.SAGI_BACKEND ?? require('path').resolve(__dirname, '../..');
const { NestFactory } = require(`${R}/node_modules/@nestjs/core`);
const { AppModule } = require(`${R}/dist/src/app.module`);
const { CreditosService } = require(`${R}/dist/src/creditos/creditos.service`);
const { RentasService } = require(`${R}/dist/src/rentas/rentas.service`);
const { OfertasService } = require(`${R}/dist/src/ofertas/ofertas.service`);
const { TareasService } = require(`${R}/dist/src/tareas/tareas.service`);
const { AgendaService } = require(`${R}/dist/src/agenda/agenda.service`);
const TAREAS = {
  creditos: (a) => a.get(CreditosService).actualizarPendientes(),
  atrasos: (a) => a.get(RentasService).marcarAtrasos(),
  pagos: (a) => a.get(RentasService).recordarPagos(),
  ofertas: (a) => a.get(OfertasService).recordarOfertas(),
  sinofertas: (a) => a.get(TareasService).avisarSinOfertas(),
  escalar: (a) => a.get(TareasService).escalarSinAsignar(),
  solicitudes: (a) => a.get(TareasService).escalarSolicitudes(),
  borradores: (a) => a.get(TareasService).recordarBorradores(),
  visitas: (a) => a.get(AgendaService).recordarVisitas(),
  todas: async (a) => { await a.get(TareasService).cadaHora(); return 'ok'; },
};
(async () => {
  const modo = process.argv[2];
  if (!TAREAS[modo]) { console.error(`Modo desconocido. Usa: ${Object.keys(TAREAS).join(' | ')}`); process.exit(2); }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: false });
  const salida = [];
  for (let i = 0; i < 3; i++) salida.push(await TAREAS[modo](app));
  console.log(JSON.stringify(salida));
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
