import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ShowcaseHome } from './pages/ShowcaseHome';
import { ShowcaseViewer } from './pages/ShowcaseViewer';
import { StudioPage } from './pages/StudioPage';
import { TemplatePicker } from './pages/TemplatePicker';

export function App() {
  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col text-slate-900">
        <Navbar />
        <div className="flex-1">
          <Routes>
            <Route path="/" element={<ShowcaseHome />} />
            <Route path="/v/:slug" element={<ShowcaseViewer />} />
            <Route path="/templates" element={<TemplatePicker />} />
            <Route path="/studio/:templateSlug" element={<StudioPage />} />
            <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
          </Routes>
        </div>
        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
