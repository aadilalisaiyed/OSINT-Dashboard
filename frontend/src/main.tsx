import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Link } from 'react-router';
import { Landing } from './pages/Landing';
import { Layout } from './components/Layout';
import { Dashboard, Investigations } from './pages/Dashboard';
import { NewInvestigation } from './pages/NewInvestigation';
import { InvestigationPage } from './pages/Investigation';
import { CursorEffects } from './components/CursorEffects';
import './styles.css';
import './effects.css';
import './landing-background.css';
import './cursor-effects.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
function App() {
  return (
    <BrowserRouter>
      <CursorEffects />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/investigations" element={<Investigations />} />
          <Route path="/investigations/new" element={<NewInvestigation />} />
          <Route path="/investigations/:id" element={<InvestigationPage />} />
        </Route>
        <Route
          path="*"
          element={
            <main className="not-found">
              <div className="eyebrow">404 · OUT OF SCOPE</div>
              <h1>This trail ends here.</h1>
              <p>The page you’re looking for could not be found.</p>
              <Link className="button" to="/dashboard">
                Return to workspace
              </Link>
            </main>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
