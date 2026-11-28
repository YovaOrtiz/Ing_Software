import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth'
import { Layout } from './componentes/Layout'
import { Cargando } from './componentes/ui'
import { Agenda } from './pantallas/Agenda'
import { Legal } from './pantallas/Legal'
import { FichaPropiedad } from './pantallas/Valoracion'
import { Actividad } from './pantallas/Actividad'
import { Catalogo } from './pantallas/Catalogo'
import { FichaCatalogoPantalla } from './pantallas/FichaCatalogo'
import { Interesados } from './pantallas/Interesados'
import { SolicitudesGerente } from './pantallas/SolicitudesGerente'
import { Reportes } from './pantallas/Reportes'
import { Cuenta } from './pantallas/Cuenta'
import { Contratos } from './pantallas/Contratos'
import { Comisiones } from './pantallas/Comisiones'
import { Ofertas } from './pantallas/Ofertas'
import { Operacion } from './pantallas/Operacion'
import { Avisos } from './pantallas/Avisos'
import { Casos } from './pantallas/Casos'
import { Entrar, Registrarse } from './pantallas/Acceso'
import { Gerente } from './pantallas/Gerente'
import { GerenteAsesor } from './pantallas/GerenteAsesor'
import { GerentePropiedad } from './pantallas/GerentePropiedad'
import { MisPropiedades } from './pantallas/MisPropiedades'
import { NuevaPropiedad } from './pantallas/NuevaPropiedad'
import { Panel } from './pantallas/Panel'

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
