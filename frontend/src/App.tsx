import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth, type Rol } from './auth'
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

/** La pantalla solo se abre con el rol correcto (el servidor también lo valida). */
function SoloRol({ rol }: { rol: Rol }) {
  const { usuario } = useAuth()
  return usuario?.rol === rol ? <Outlet /> : <Navigate to="/" replace />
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
          <Route element={<SoloRol rol="DUENO_CLIENTE" />}>
            <Route path="/propiedades" element={<MisPropiedades />} />
            <Route path="/propiedades/nueva" element={<NuevaPropiedad />} />
            <Route path="/buscar" element={<Catalogo />} />
            <Route path="/buscar/:id" element={<FichaCatalogoPantalla />} />
            <Route path="/actividad" element={<Actividad />} />
          </Route>
          <Route element={<SoloRol rol="GERENTE_PLAZA" />}>
            <Route path="/gerente" element={<Gerente />} />
            <Route path="/solicitudes" element={<SolicitudesGerente />} />
          </Route>
          <Route element={<SoloRol rol="ASESOR" />}>
            <Route path="/casos" element={<Casos />} />
            <Route path="/casos/:id" element={<FichaPropiedad />} />
            <Route path="/interesados" element={<Interesados />} />
            <Route path="/ofertas" element={<Ofertas />} />
            <Route path="/operaciones/:id" element={<Operacion />} />
          </Route>
          <Route element={<SoloRol rol="SECRETARIA" />}><Route path="/agenda" element={<Agenda />} /></Route>
          <Route element={<SoloRol rol="AREA_LEGAL" />}><Route path="/legal" element={<Legal />} /></Route>
          <Route element={<SoloRol rol="GERENCIA_ADMIN_PROPIEDADES" />}><Route path="/contratos" element={<Contratos />} /></Route>
          <Route element={<SoloRol rol="GERENCIA_COMERCIAL" />}><Route path="/comisiones" element={<Comisiones />} /><Route path="/reportes" element={<Reportes />} /></Route>
          <Route element={<SoloRol rol="DIRECCION_GENERAL" />}><Route path="/comisiones/consulta" element={<Comisiones />} /><Route path="/reportes/direccion" element={<Reportes />} /></Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
