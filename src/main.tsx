import './i18n';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const AMP = String.fromCharCode(38);
const LT = String.fromCharCode(60);
const GT = String.fromCharCode(62);
const DBL_QUOTE = String.fromCharCode(34);
const SGL_QUOTE = String.fromCharCode(39);

const escapeHtml = (value: string): string =>
  value
    .split(AMP).join(`${AMP}amp;`)
    .split(LT).join(`${AMP}lt;`)
    .split(GT).join(`${AMP}gt;`)
    .split(DBL_QUOTE).join(`${AMP}quot;`)
    .split(SGL_QUOTE).join(`${AMP}#39;`);

if (typeof window !== 'undefined') {
  const renderFatalOverlay = (message: string, stack?: string) => {
    const rootEl = document.getElementById('root');
    if (!rootEl) return;

    const safeMessage = escapeHtml(message);
    const safeStack = stack ? escapeHtml(stack) : undefined;

    rootEl.innerHTML = `
      <div style="position:fixed;inset:0;background-color:#04080e;color:#22d3ee;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:monospace;padding:24px;box-sizing:border-box;text-align:center;z-index:9999999;">
        <div style="max-width:560px;width:100%;border:1px solid rgba(0,242,255,0.42);background:linear-gradient(180deg,rgba(7,17,26,0.97) 0%,rgba(4,8,14,0.99) 100%);padding:32px 24px;border-radius:12px;box-shadow:0 0 40px rgba(0,242,255,0.18);">
          <h2 style="font-size:15px;letter-spacing:0.25em;text-transform:uppercase;color:#67e8f9;margin:0 0 16px 0;font-weight:bold;">
            [ ALERTA DE KERNEL — INTERRUPCIÓN CRÍTICA ]
          </h2>
          <p style="font-size:12px;color:#94a3b8;line-height:1.6;margin:0 0 16px 0;">
            Se ha producido un error durante la carga de la interfaz. Si persiste, recarga la aplicación o descarga el instalador oficial.
          </p>
          <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.35);color:#f87171;padding:12px;font-size:10px;text-align:left;overflow-x:auto;margin-bottom:20px;max-height:120px;word-break:break-all;border-radius:8px;">
            <strong>Error:</strong> ${safeMessage}
            ${safeStack ? `<br/><pre style="margin:4px 0 0 0;font-size:9px;opacity:0.85;">${safeStack}</pre>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button onclick="window.location.reload()" style="padding:12px;background:rgba(0,242,255,0.16);border:1px solid #00f2ff;color:#67e8f9;font-family:monospace;font-size:11px;letter-spacing:0.2em;font-weight:bold;cursor:pointer;text-transform:uppercase;border-radius:8px;">
              REINICIAR TERMINAL
            </button>
            <a href="https://github.com/amijares-hub/GalaxyDust-Juego-FrontEnd-/releases/latest" target="_blank" rel="noopener noreferrer" style="padding:12px;background:transparent;border:1px solid rgba(0,242,255,0.3);color:#94a3b8;font-family:monospace;font-size:11px;letter-spacing:0.15em;text-decoration:none;text-transform:uppercase;display:block;border-radius:8px;">
              DESCARGAR VERSIÓN OFICIAL
            </a>
          </div>
        </div>
      </div>
    `;
  };

  window.addEventListener('error', (event) => {
    console.error('[GALAXYDUST_GLOBAL_ERROR]:', event.error || event.message);
    const rootEl = document.getElementById('root');
    if (rootEl && (!rootEl.firstElementChild || rootEl.children.length === 0)) {
      renderFatalOverlay(event.message || 'Error desconocido al inicializar el script.', event.error?.stack);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    console.error('[GALAXYDUST_UNHANDLED_REJECTION]:', event.reason);
    const rootEl = document.getElementById('root');
    if (rootEl && (!rootEl.firstElementChild || rootEl.children.length === 0)) {
      const msg = event.reason instanceof Error ? event.reason.message : String(event.reason);
      const stack = event.reason instanceof Error ? event.reason.stack : undefined;
      renderFatalOverlay(msg || 'Rechazo de promesa asíncrona no controlado.', stack);
    }
  });
}

if (typeof window !== 'undefined') {
  try {
    if (window.screen?.orientation && 'lock' in window.screen.orientation) {
      (window.screen.orientation as any).lock('landscape').catch(() => {});
    }
  } catch {
    // Ignorado en navegadores que no permiten bloqueo de orientación
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}