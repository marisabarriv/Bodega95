import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import NewSalePage from "./pages/NewSalePage";
import ProductsPage from "./pages/ProductsPage";
import MainLayout from "./components/MainLayout";
import AdminPage from "./pages/AdminPage";
import InventoryPage from "./pages/InventoryPage";
import SalesPage from "./pages/SalesPage";
import PurchasesPage from "./pages/PurchasesPage";
import ProfilePage from "./pages/ProfilePage";
import CashClosingPage from "./pages/CashClosingPage";
import InventoryCountPage from "./pages/InventoryCountPage";
import RequireAdmin from "./components/RequireAdmin";
import RequireAuth from "./components/RequireAuth";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Públicas */}
        <Route path="/" element={<LoginPage />} />

        <Route path="/register" element={<RegisterPage />} />

        {/* Privadas: requieren sesión válida */}
        <Route
          element={
            <RequireAuth>
              <MainLayout />
            </RequireAuth>
          }
        >
          <Route path="/sale" element={<NewSalePage />} />

          {/* Caja: vendedor y administrador (historial solo ADMIN) */}
          <Route path="/cash" element={<CashClosingPage />} />

          {/* Bodega 95 no usa Producción ni Personalizadas (se reutiliza en
              la fase 2 para pedidos de almuerzo). Los enlaces viejos van a
              vender. */}
          <Route path="/custom-orders" element={<Navigate to="/sale" replace />} />

          <Route path="/products" element={<ProductsPage />} />

          <Route path="/inventory" element={<InventoryPage />} />

          {/* Contar inventario escaneando: todos los roles (como los ajustes) */}
          <Route path="/inventory/count" element={<InventoryCountPage />} />

          <Route path="/production" element={<Navigate to="/sale" replace />} />

          <Route path="/profile" element={<ProfilePage />} />

          {/* Solo ADMIN: montos de ventas y compras, y usuarios */}
          <Route
            path="/sales"
            element={
              <RequireAdmin>
                <SalesPage />
              </RequireAdmin>
            }
          />

          <Route
            path="/purchases"
            element={
              <RequireAdmin>
                <PurchasesPage />
              </RequireAdmin>
            }
          />

          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <AdminPage />
              </RequireAdmin>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
