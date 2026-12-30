import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './contexts/AuthContext';
import { I18nProvider } from './i18n/I18nContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { ShowcaseHome } from './pages/ShowcaseHome';
import { ShowcaseViewer } from './pages/ShowcaseViewer';
import { StudioPage } from './pages/StudioPage';
import { TemplatePicker } from './pages/TemplatePicker';

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
            <Navbar />
            <div className="flex-1">
              <Routes>
                <Route path="/" element={<ShowcaseHome />} />
                <Route path="/v/:slug" element={<ShowcaseViewer />} />
                <Route path="/templates" element={<TemplatePicker />} />
                <Route path="/studio/:templateSlug" element={<StudioPage />} />
                <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/register" element={<AuthPage mode="register" />} />
                <Route path="/admin" element={<AdminPage />} />
              </Routes>
            </div>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}

export default App;
