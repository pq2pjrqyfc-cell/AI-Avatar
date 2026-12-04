import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';

const App = lazy(() => import('./App'));
const FaceLab = lazy(() => import('./dev/FaceLab').then((m) => ({ default: m.FaceLab })));

const lab = new URLSearchParams(location.search).get('lab');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<div className="boot">AI Woman</div>}>{lab ? <FaceLab /> : <App />}</Suspense>
  </StrictMode>,
);
