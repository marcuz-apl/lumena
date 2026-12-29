import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ShowcaseHome } from './pages/ShowcaseHome';
import { ShowcaseViewer } from './pages/ShowcaseViewer';
import { StudioPage } from './pages/StudioPage';
import { TemplatePicker } from './pages/TemplatePicker';

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-stone-50 text-slate-900">
        <Navbar />
        <Routes>
          <Route path="/" element={<ShowcaseHome />} />
          <Route path="/v/:slug" element={<ShowcaseViewer />} />
          <Route path="/templates" element={<TemplatePicker />} />
          <Route path="/studio/:templateSlug" element={<StudioPage />} />
          <Route path="/studio/remix/:vizSlug" element={<StudioPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
