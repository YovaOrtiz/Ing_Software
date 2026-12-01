import { lazy, type ComponentType } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './useAuth'
import { Layout } from './componentes/Layout'
import { Cargando } from './componentes/ui'
// Lo primero que se ve (entrar y el panel inicial) va en el paquete principal; el resto de las
// pantallas se descarga al abrirlas, para que la primera carga sea ligera en el celular.
import { Entrar, Registrarse } from './pantallas/Acceso'
import { Panel } from './pantallas/Panel'

/** React.lazy con exportaciones con nombre: `perezosa(() => import('./x'), 'X')`. */
function perezosa<M extends Record<string, unknown>>(cargar: () => Promise<M>, nombre: keyof M) {
  return lazy(() => cargar().then((m) => ({ default: m[nombre] as ComponentType })))
}

const Agenda = perezosa(() => import('./pantallas/Agenda'), 'Agenda')
const Legal = perezosa(() => import('./pantallas/Legal'), 'Legal')
const FichaPropiedad = perezosa(() => import('./pantallas/Valoracion'), 'FichaPropiedad')
const Actividad = perezosa(() => import('./pantallas/Actividad'), 'Actividad')
const Catalogo = perezosa(() => import('./pantallas/Catalogo'), 'Catalogo')
const FichaCatalogoPantalla = perezosa(() => import('./pantallas/FichaCatalogo'), 'FichaCatalogoPantalla')
const Interesados = perezosa(() => import('./pantallas/Interesados'), 'Interesados')
const SolicitudesGerente = perezosa(() => import('./pantallas/SolicitudesGerente'), 'SolicitudesGerente')
const Reportes = perezosa(() => import('./pantallas/Reportes'), 'Reportes')
const Cuenta = perezosa(() => import('./pantallas/Cuenta'), 'Cuenta')
const Contratos = perezosa(() => import('./pantallas/Contratos'), 'Contratos')
const Comisiones = perezosa(() => import('./pantallas/Comisiones'), 'Comisiones')
const Ofertas = perezosa(() => import('./pantallas/Ofertas'), 'Ofertas')
const Operacion = perezosa(() => import('./pantallas/Operacion'), 'Operacion')
const Avisos = perezosa(() => import('./pantallas/Avisos'), 'Avisos')
const Casos = perezosa(() => import('./pantallas/Casos'), 'Casos')
const SinPlaza = perezosa(() => import('./pantallas/SinPlaza'), 'SinPlaza')
const Gerente = perezosa(() => import('./pantallas/Gerente'), 'Gerente')
const GerenteAsesor = perezosa(() => import('./pantallas/GerenteAsesor'), 'GerenteAsesor')
const GerentePropiedad = perezosa(() => import('./pantallas/GerentePropiedad'), 'GerentePropiedad')
const MisPropiedades = perezosa(() => import('./pantallas/MisPropiedades'), 'MisPropiedades')
const NuevaPropiedad = perezosa(() => import('./pantallas/NuevaPropiedad'), 'NuevaPropiedad')

function Protegida() {
  const { usuario, cargando } = useAuth()
  const loc = useLocation()
  if (cargando) return <Cargando />
  if (!usuario) return <Navigate to="/entrar" state={{ desde: loc.pathname }} replace />
  return <Layout />
}

/** La pantalla solo se abre si el rol de la persona tiene el permiso (el servidor también lo valida). */
function ConPermiso({ permiso }: { permiso: string }) {
  const { tiene } = useAuth()
  return tiene(permiso) ? <Outlet /> : <Navigate to="/" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="/registro" element={<Registrarse />} />
        <Route element={<Protegida />}>
          <Route path="/" element={<Panel />} />
          <Route path="/notificaciones" element={<Avisos />} />
          <Route path="/cuenta" element={<Cuenta />} />
          <Route element={<ConPermiso permiso="propiedades.registrar" />}>
            <Route path="/propiedades" element={<MisPropiedades />} />
            <Route path="/propiedades/nueva" element={<NuevaPropiedad />} />
          </Route>
          <Route element={<ConPermiso permiso="catalogo.consultar" />}>
            <Route path="/buscar" element={<Catalogo />} />
            <Route path="/buscar/:id" element={<FichaCatalogoPantalla />} />
            <Route path="/actividad" element={<Actividad />} />
          </Route>
          <Route element={<ConPermiso permiso="plaza.administrar" />}>
            <Route path="/gerente" element={<Gerente />} />
            <Route path="/gerente/propiedades/:id" element={<GerentePropiedad />} />
            <Route path="/gerente/asesores/:id" element={<GerenteAsesor />} />
          </Route>
          <Route element={<ConPermiso permiso="plazas.resolver" />}><Route path="/sin-plaza" element={<SinPlaza />} /></Route>
          <Route element={<ConPermiso permiso="solicitudes.confirmar" />}><Route path="/solicitudes" element={<SolicitudesGerente />} /></Route>
          <Route element={<ConPermiso permiso="casos.atender" />}><Route path="/casos" element={<Casos />} /></Route>
          <Route element={<ConPermiso permiso="valoracion.gestionar" />}><Route path="/casos/:id" element={<FichaPropiedad />} /></Route>
          <Route element={<ConPermiso permiso="interesados.atender" />}><Route path="/interesados" element={<Interesados />} /></Route>
          <Route element={<ConPermiso permiso="ofertas.gestionar" />}><Route path="/ofertas" element={<Ofertas />} /></Route>
          <Route element={<ConPermiso permiso="operaciones.gestionar" />}><Route path="/operaciones/:id" element={<Operacion />} /></Route>
          <Route element={<ConPermiso permiso="agenda.gestionar" />}><Route path="/agenda" element={<Agenda />} /></Route>
          <Route element={<ConPermiso permiso="legal.revisar" />}><Route path="/legal" element={<Legal />} /></Route>
          <Route element={<ConPermiso permiso="contratos.administrar" />}><Route path="/contratos" element={<Contratos />} /></Route>
          <Route element={<ConPermiso permiso="comisiones.consultar" />}>
            <Route path="/comisiones" element={<Comisiones />} />
            <Route path="/comisiones/consulta" element={<Comisiones />} />
          </Route>
          <Route element={<ConPermiso permiso="reportes.ver" />}>
            <Route path="/reportes" element={<Reportes />} />
            <Route path="/reportes/direccion" element={<Reportes />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
