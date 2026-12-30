import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { AuthProvider } from './contexts/AuthContext';
import { I18nProvider } from './i18n/I18nContext';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { EmbedStoryPage } from './pages/EmbedStoryPage';
import { EmbedVizPage } from './pages/EmbedVizPage';
import { LibraryPage } from './pages/LibraryPage';
import { ShowcaseHome } from './pages/ShowcaseHome';
import { ShowcaseViewer } from './pages/ShowcaseViewer';
import { StoryEditorPage } from './pages/StoryEditorPage';
import { StoryViewerPage } from './pages/StoryViewerPage';
import { StudioPage } from './pages/StudioPage';
import { TemplatePicker } from './pages/TemplatePicker';

function AppShell() {
  const location = useLocation();
  const isEmbed = location.pathname.startsWith('/embed/');

  const routes = (
    <Routes>
      <Route path="/" element={<ShowcaseHome />} />
      <Route path="/v/:slug" element={<ShowcaseViewer />} />
      <Route path="/templates" element={<TemplatePicker />} />
      <Route path="/studio/:templateSlug" element={<StudioPage />} />
      <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/library" element={<LibraryPage />} />
      <Route path="/stories/:slug/edit" element={<StoryEditorPage />} />
      <Route path="/stories/:slug" element={<StoryViewerPage />} />
      <Route path="/admin" element={<AdminPage />} />
      <Route path="/embed/story/:slug" element={<EmbedStoryPage />} />
      <Route path="/embed/:slug" element={<EmbedVizPage />} />
    </Routes>
  );

  if (isEmbed) {
    return routes;
  }

  return (
    <div className="flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
      <Navbar />
      <div className="flex-1">{routes}</div>
      <Footer />
    </div>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppShell />
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}

export default App;
