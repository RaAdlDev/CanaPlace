import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import NegociosAdmin from './components/admin/NegociosAdmin'
import TagsAdmin from './components/admin/TagsAdmin'
import UsuariosAdmin from './components/admin/UsuariosAdmin'
import { Spinner } from './components/common/States'
import Layout from './components/layout/Layout'
import ProtectedRoute from './components/layout/ProtectedRoute'
import AdminView, { AdminIndex } from './views/AdminView'
import { LoginView, RegistroView } from './views/AuthViews'
import BusinessDetailView from './views/BusinessDetailView'
import CategoriesView from './views/CategoriesView'
import DashboardView from './views/DashboardView'
import ExploreView from './views/ExploreView'
import InicioView from './views/InicioView'
import NotFoundView from './views/NotFoundView'

// Las gráficas (recharts) solo las usa el super admin: se cargan bajo demanda.
const SuperAdminView = lazy(() => import('./views/SuperAdminView'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<InicioView />} />
        <Route path="explorar" element={<ExploreView />} />
        <Route path="categorias" element={<CategoriesView />} />
        {/* La URL que codifica el QR de cada negocio: /negocio/{id} */}
        <Route path="negocio/:id" element={<BusinessDetailView />} />
        <Route path="login" element={<LoginView />} />
        <Route path="registro" element={<RegistroView />} />
        <Route path="mi-negocio" element={<ProtectedRoute><DashboardView /></ProtectedRoute>} />
        <Route path="admin" element={<ProtectedRoute rol="admin"><AdminView /></ProtectedRoute>}>
          <Route index element={<AdminIndex />} />
          <Route path="negocios" element={<NegociosAdmin />} />
          <Route path="usuarios" element={<UsuariosAdmin />} />
          <Route path="etiquetas" element={<TagsAdmin />} />
          <Route
            path="metricas"
            element={
              <ProtectedRoute rol="super_admin">
                <Suspense fallback={<Spinner />}><SuperAdminView /></Suspense>
              </ProtectedRoute>
            }
          />
        </Route>
        <Route path="*" element={<NotFoundView />} />
      </Route>
    </Routes>
  )
}
