# SAGI — Sistema de Administración y Gestión Inmobiliaria
| Documento | Para qué |
|---|---|
| [PROYECTO.md](PROYECTO.md) | Plan por fases, requisitos, decisiones y temas abiertos |
| [docs/MANUAL_USUARIO.md](docs/MANUAL_USUARIO.md) | Cómo usar SAGI, por perfil |
| [docs/MANUAL_PRUEBAS.md](docs/MANUAL_PRUEBAS.md) | Cómo probar a mano toda la aplicación, flujo por flujo |
| [docs/GUIA_TECNICA.md](docs/GUIA_TECNICA.md) | Instalar, desplegar, respaldar y operar |
| [docs/SEGURIDAD.md](docs/SEGURIDAD.md) | Revisión de seguridad (OWASP) y lista previa a publicar |
| [backend/test/e2e/README.md](backend/test/e2e/README.md) | Pruebas de punta a punta, de seguridad y de carga |

## Arranque rápido (desarrollo)

```bash
# 1. Base de datos (requiere Docker Desktop abierto)
cd db && docker compose up -d

# 2. Backend  → http://localhost:3000/api
cd backend && npm install && npx prisma generate && npx prisma db seed && npm run start:dev

# 3. Frontend → http://localhost:5173
cd frontend && npm install && npm run dev
```

Primera vez: copia `db/.env.example` a `db/.env` y `backend/.env.example` a `backend/.env`, y pon las contraseñas
(la de `DATABASE_URL` debe coincidir con `DB_PASSWORD`). El backend no arranca sin `JWT_SECRET`, `DATABASE_URL` y `APP_URL`.

Cuentas de prueba (**solo desarrollo**, cada una con su propia contraseña, en `backend/prisma/cuentas-desarrollo.json`): `cliente@`, `asesor1@`, `gerente.culiacan@`,
`secretaria@`, `legal@`, `comercial@`, `admin.propiedades@`, `direccion@` + `sagi.test`.
El seed se niega a correr en producción.

Los **roles y sus permisos** son datos de la base (`rol`, `permiso`, `rol_permiso`): se crean roles nuevos con SQL o con
`npm run rol:crear` sin programar. Guía: [`docs/ROLES_Y_PERMISOS.md`](docs/ROLES_Y_PERMISOS.md).

## Despliegue

```bash
cp .env.produccion.example .env.produccion        # completa los secretos
docker compose -f docker-compose.prod.yml --env-file .env.produccion up -d --build
```
Detalles, cuentas internas, respaldos y solución de problemas: [docs/GUIA_TECNICA.md](docs/GUIA_TECNICA.md).
