import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { CLIENT_VERSION } from '../hooks/useVersionCheck';

interface ForceUpdateModalProps {
  /** Versión objetivo obtenida dinámicamente desde app_system_config.current_latest_version */
  latestVersion: string;
  /** true = actualización obligatoria (bloquea el acceso); false = opcional con botón "Más tarde" */
  isMandatory?: boolean;
  /** Callback al pulsar "Más tarde" cuando la actualización es opcional */
  onDismiss?: () => void;
}

// ─── Helpers de entorno ───────────────────────────────────────────────────────

const isTauriEnv = (): boolean =>
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || '__TAURI__' in window);

const isAndroidEnv = (): boolean =>
  isTauriEnv() &&
  typeof navigator !== 'undefined' &&
  /android/i.test(navigator.userAgent);

// ─── Construcción dinámica de URLs ────────────────────────────────────────────

function buildApkUrl(version: string): string {
  const v = (version || CLIENT_VERSION).replace(/^v/i, '').trim();
  return `https://github.com/amijares-hub/GalaxyDust-Juego-FrontEnd-/releases/download/v${v}/GalaxyDust_${v}.apk`;
}

function buildExeUrl(version: string): string {
  const v = (version || CLIENT_VERSION).replace(/^v/i, '').trim();
  return `https://github.com/amijares-hub/GalaxyDust-Juego-FrontEnd-/releases/download/v${v}/GalaxyDust_${v}_x64-setup.exe`;
}

type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'installing'
  | 'relaunching'
  | 'redirecting'
  | 'error';

const DEFAULT_CHANGELOG: Array<{ kind: 'nw' | 'ba' | 'fx'; tag: string; text: string }> = [
  { kind: 'nw', tag: 'NUEVO', text: 'Mercado P2P con subastas y filtros avanzados.' },
  { kind: 'nw', tag: 'NUEVO', text: 'Flotas prearmadas con Licencia de Flota para expediciones.' },
  { kind: 'ba', tag: 'BALANCE', text: 'Ajuste de recompensas en minería orbital y expediciones.' },
  { kind: 'fx', tag: 'FIX', text: 'Mejoras de rendimiento, caché R2 y estabilidad general.' },
];

export const ForceUpdateModal: React.FC<ForceUpdateModalProps> = ({
  latestVersion,
  isMandatory = true,
  onDismiss,
}) => {
  const cleanTargetVersion = (latestVersion || CLIENT_VERSION).replace(/^v/i, '').trim();
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [downloadedMb, setDownloadedMb] = useState<number>(0);
  const [totalMb, setTotalMb] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const frameSvgRef = useRef<SVGSVGElement | null>(null);

  const isAndroid = isAndroidEnv();
  const isTauri = isTauriEnv();
  const isBusy = status !== 'idle' && status !== 'error';

  // ─── Fondo animado de estrellas en canvas ─────────────────────────────────
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let stars: Array<{ x: number; y: number; z: number }> = [];

    const resize = () => {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
      stars = Array.from({ length: 150 }, () => ({
        x: Math.random() * cv.width,
        y: Math.random() * cv.height,
        z: Math.random() * 1.6 + 0.2,
      }));
    };

    resize();
    window.addEventListener('resize', resize);

    const tick = () => {
      ctx.fillStyle = '#020a10';
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = '#bff';
      for (const s of stars) {
        s.x -= s.z * 0.15;
        if (s.x < 0) s.x = cv.width;
        ctx.globalAlpha = 0.3 + s.z / 3;
        ctx.fillRect(s.x, s.y, s.z, s.z);
      }
      ctx.globalAlpha = 1;
      animId = window.requestAnimationFrame(tick);
    };

    animId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // ─── Marco SVG octogonal dinámico ─────────────────────────────────────────
  useEffect(() => {
    const popEl = popRef.current;
    const svgEl = frameSvgRef.current;
    if (!popEl || !svgEl) return;

    const drawFrame = () => {
      const w = popEl.offsetWidth;
      const h = popEl.offsetHeight;
      if (w <= 0 || h <= 0) return;
      const c = 28;
      svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);
      svgEl.innerHTML = `<path d="M${c} 1.5H${w - c}L${w - 1.5} ${c}V${h - c}L${w - c} ${h - 1.5}H${c}L1.5 ${h - c}V${c}Z" fill="none" stroke="var(--a)" stroke-width="2" style="filter:drop-shadow(0 0 6px var(--a))"/><path d="M${c + 14} 8H${w - c - 14}M${c + 14} ${h - 8}H${w - c - 14}" stroke="var(--a)" stroke-width="3" opacity=".7"/>`;
    };

    drawFrame();
    const ro = new ResizeObserver(drawFrame);
    ro.observe(popEl);
    return () => ro.disconnect();
  }, [status, errorMsg, isMandatory]);

  // ─── Apertura externa segura (Tauri Desktop + Web + Android) ─────────────
  const openExternalDownloadUrl = async (url: string): Promise<void> => {
    setErrorMsg('');
    try {
      if (isTauri && !isAndroid) {
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('open_external_url', { url });
        return;
      }

      const opened = window.open(url, '_blank', 'noopener,noreferrer');
      if (!opened) {
        window.location.assign(url);
      }
    } catch (err: unknown) {
      try {
        const opened = window.open(url, '_blank', 'noopener,noreferrer');
        if (opened) return;
        window.location.assign(url);
      } catch (fallbackErr: unknown) {
        const msg =
          fallbackErr instanceof Error
            ? fallbackErr.message
            : err instanceof Error
            ? err.message
            : String(err);
        setStatus('error');
        setErrorMsg(`No se pudo abrir la descarga (${url}): ${msg}`);
      }
    }
  };

  // ─── Handler Android ──────────────────────────────────────────────────────
  const handleAndroidUpdate = (): void => {
    const apkUrl = buildApkUrl(cleanTargetVersion);
    setStatus('redirecting');
    setProgress(45);
    setErrorMsg('');
    void openExternalDownloadUrl(apkUrl).finally(() => {
      window.setTimeout(() => setStatus('idle'), 3000);
    });
  };

  // ─── Handler Windows (OTA nativo Tauri) ───────────────────────────────────
  const handleWindowsUpdate = async (): Promise<void> => {
    setStatus('checking');
    setProgress(0);
    setDownloadedMb(0);
    setTotalMb(0);
    setErrorMsg('');

    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const { relaunch } = await import('@tauri-apps/plugin-process');

      const update = await check();

      if (update?.available) {
        setStatus('downloading');
        let downloaded = 0;
        let total = 0;

        await update.downloadAndInstall((event) => {
          switch (event.event) {
            case 'Started':
              total = event.data.contentLength ?? 0;
              if (total > 0) {
                setTotalMb(Math.max(1, Math.round(total / (1024 * 1024))));
              }
              break;
            case 'Progress':
              downloaded += event.data.chunkLength ?? 0;
              setDownloadedMb(Math.round(downloaded / (1024 * 1024)));
              if (total > 0) {
                setProgress(Math.min(100, Math.round((downloaded / total) * 100)));
              }
              break;
            case 'Finished':
              setProgress(100);
              setStatus('installing');
              break;
          }
        });

        setStatus('relaunching');
        await relaunch();
      } else {
        setStatus('error');
        setErrorMsg(
          'No se detectó un paquete OTA firmado para esta compilación. Descarga el instalador oficial manualmente.'
        );
      }
    } catch (e: unknown) {
      console.error('[ForceUpdateModal/Windows] Error en update:', e);
      setStatus('error');
      setErrorMsg(e instanceof Error ? e.message : String(e));
    }
  };

  // ─── Handler Web (navegador estándar) ────────────────────────────────────
  const handleWebUpdate = async (): Promise<void> => {
    setStatus('downloading');
    setProgress(55);
    setErrorMsg('');
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch {}
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) await r.unregister();
      }
    } catch {}
    try {
      localStorage.removeItem('app_cached_version');
    } catch {}
    setProgress(100);
    setStatus('relaunching');
    window.location.replace(window.location.origin + '/?update=' + Date.now());
  };

  const handleUpdate = (): void => {
    if (isBusy) return;
    if (isAndroid) {
      handleAndroidUpdate();
    } else if (isTauri) {
      void handleWindowsUpdate();
    } else {
      void handleWebUpdate();
    }
  };

  const buttonLabel = (): string => {
    switch (status) {
      case 'checking':
        return 'Verificando paquete...';
      case 'downloading':
        return `Descargando ${progress}%`;
      case 'installing':
        return 'Instalando parche...';
      case 'relaunching':
        return 'Reiniciando terminal...';
      case 'redirecting':
        return 'Iniciando descarga...';
      default:
        return 'Actualizar ahora';
    }
  };

  const progressStageText = (): string => {
    switch (status) {
      case 'checking':
        return 'Verificando firma OTA';
      case 'downloading':
        return 'Descargando archivos';
      case 'installing':
        return 'Verificando e instalando';
      case 'relaunching':
        return 'Instalación completa';
      case 'redirecting':
        return 'Redirigiendo descarga';
      default:
        return 'Preparando';
    }
  };

  const platformLabel = isAndroid ? 'Android APK' : isTauri ? 'Windows OTA' : 'Web Bundle';
  const footerNote = isMandatory
    ? '<b>Sin actualizar no podrás acceder al juego.</b> La versión anterior ya no es compatible con los servidores.'
    : isAndroid
    ? 'Puedes actualizar más tarde o descargar el APK directo desde el enlace inferior.'
    : isTauri
    ? 'Puedes actualizar más tarde; el sistema aplicará el parche OTA automáticamente.'
    : 'Puedes actualizar más tarde o limpiar caché recargando el navegador.';

  return (
    <div className="gd-upd-root">
      <style>{`
        .gd-upd-root{--c:#19f0d0;--g:#ffb938;--r:#ff3d5a;--bg:#020a10;--ink:#e6fffb;--mut:#6fa7a3;--line:#17393d;position:fixed;inset:0;z-index:9999;background:var(--bg);color:var(--ink);font-family:'Chakra Petch',sans-serif;overflow:hidden;text-align:center}
        .gd-upd-root *{box-sizing:border-box}
        .gd-upd-sky{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
        .gd-upd-dim{position:fixed;inset:0;background:radial-gradient(circle at 50% 50%,rgba(2,10,16,.55),rgba(1,5,8,.92));z-index:1;pointer-events:none}
        .gd-upd-stage{position:fixed;inset:0;z-index:2;display:grid;place-items:center;padding:24px 12px;overflow:auto}
        .gd-upd-pop{--a:var(--c);position:relative;width:min(620px,100%);background:linear-gradient(180deg,rgba(4,22,28,.96),rgba(2,10,15,.98));clip-path:polygon(28px 0,calc(100% - 28px) 0,100% 28px,100% calc(100% - 28px),calc(100% - 28px) 100%,28px 100%,0 calc(100% - 28px),0 28px);animation:gdUpdIn .6s cubic-bezier(.2,.9,.2,1)}
        .gd-upd-pop.crit{--a:var(--g)}
        @keyframes gdUpdIn{from{opacity:0;transform:scale(.92) translateY(20px)}}
        .gd-upd-pop::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.03) 0 1px,transparent 1px 3px);pointer-events:none;z-index:3}
        .gd-upd-scan{position:absolute;left:0;right:0;height:80px;background:linear-gradient(180deg,transparent,color-mix(in srgb,var(--a) 20%,transparent),transparent);animation:gdUpdSc 4s linear infinite;pointer-events:none;z-index:2}
        @keyframes gdUpdSc{from{top:-80px}to{top:100%}}
        .gd-upd-fr{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4}
        .gd-upd-in{position:relative;z-index:1;padding:30px 32px 24px;text-align:center}
        .gd-upd-hero{position:relative;height:132px;display:grid;place-items:center;margin:-6px 0 4px}
        .gd-upd-hero i{position:absolute;left:50%;top:50%;border:2px solid var(--a);border-radius:50%;transform:translate(-50%,-50%);animation:gdUpdRg 3s infinite;opacity:0}
        .gd-upd-hero i:nth-child(2){animation-delay:1s}.gd-upd-hero i:nth-child(3){animation-delay:2s}
        @keyframes gdUpdRg{0%{width:50px;height:50px;opacity:.9}100%{width:320px;height:320px;opacity:0}}
        .gd-upd-hex{position:relative;width:88px;height:98px;display:grid;place-items:center;background:color-mix(in srgb,var(--a) 16%,#02090d);clip-path:polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%);box-shadow:0 0 0 2px var(--a);animation:gdUpdFl 3s ease-in-out infinite}
        @keyframes gdUpdFl{50%{transform:translateY(-6px)}}
        .gd-upd-hex svg{width:44px;height:44px;stroke:var(--a);fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 8px var(--a))}
        .gd-upd-ar{animation:gdUpdUp 1.6s ease-in-out infinite}
        @keyframes gdUpdUp{0%{transform:translateY(5px);opacity:.3}50%{opacity:1}100%{transform:translateY(-5px);opacity:.3}}
        .gd-upd-tag{font:700 10px 'JetBrains Mono',monospace;letter-spacing:.28em;color:var(--a);text-transform:uppercase}
        .gd-upd-in h1{margin:8px 0 6px;font:900 clamp(22px,5vw,36px)/1.05 Orbitron,sans-serif;letter-spacing:.04em;text-transform:uppercase;text-shadow:0 0 22px var(--a);animation:gdUpdGl 5s infinite;color:var(--ink)}
        @keyframes gdUpdGl{0%,93%,100%{transform:none}94%{transform:translateX(-3px);text-shadow:3px 0 var(--r),-3px 0 var(--c)}96%{transform:translateX(3px)}}
        .gd-upd-sub{color:var(--mut);font-size:13px;line-height:1.5;max-width:46ch;margin:0 auto}
        .gd-upd-ver{display:flex;justify-content:center;align-items:center;gap:14px;margin:16px 0 12px;flex-wrap:wrap}
        .gd-upd-ver div{border:1px solid var(--line);background:rgba(10,30,36,.6);padding:8px 18px;min-width:120px}
        .gd-upd-ver small{display:block;font:500 9px 'JetBrains Mono',monospace;letter-spacing:.2em;color:var(--mut)}
        .gd-upd-ver b{font:900 20px Orbitron,sans-serif;display:block;margin-top:2px}
        .gd-upd-ver .o b{color:var(--mut);text-decoration:line-through;text-decoration-color:var(--r)}
        .gd-upd-ver .n{border-color:var(--a);box-shadow:0 0 22px color-mix(in srgb,var(--a) 40%,transparent)}
        .gd-upd-ver .n b{color:var(--a);text-shadow:0 0 12px var(--a)}
        .gd-upd-ver svg{width:22px;height:22px;stroke:var(--a);fill:none;stroke-width:2.4;stroke-linecap:round}
        .gd-upd-meta{display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}
        .gd-upd-meta span{font:700 10px 'JetBrains Mono',monospace;letter-spacing:.12em;border:1px solid var(--line);padding:4px 10px;color:var(--mut);text-transform:uppercase}
        .gd-upd-meta b{color:var(--ink)}
        .gd-upd-meta .rq{border-color:var(--a);color:var(--a);background:color-mix(in srgb,var(--a) 10%,transparent)}
        .gd-upd-log{text-align:left;border:1px solid var(--line);background:rgba(3,14,20,.7);padding:11px 14px;max-height:150px;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--a) transparent}
        .gd-upd-log h2{font:700 10px 'JetBrains Mono',monospace;letter-spacing:.24em;color:var(--a);text-transform:uppercase;margin:0 0 8px}
        .gd-upd-log ul{padding:0;margin:0}
        .gd-upd-log li{list-style:none;display:flex;gap:10px;align-items:baseline;font-size:12.5px;padding:5px 0;border-top:1px solid #0f2a2e;color:var(--ink)}
        .gd-upd-log li:first-of-type{border-top:0}
        .gd-upd-log em{font:800 8px 'JetBrains Mono',monospace;letter-spacing:.14em;padding:2px 6px;border:1px solid;font-style:normal;flex:none;width:62px;text-align:center}
        .gd-upd-log .nw em{color:var(--c)}.gd-upd-log .ba em{color:var(--g)}.gd-upd-log .fx em{color:#b99bff}
        .gd-upd-prog{margin-top:14px;text-align:left;animation:gdUpdIn .3s}
        .gd-upd-prog .t{display:flex;justify-content:space-between;font:700 10px 'JetBrains Mono',monospace;letter-spacing:.12em;margin-bottom:6px;text-transform:uppercase}
        .gd-upd-prog .t b{font:900 13px Orbitron,sans-serif;color:var(--a)}
        .gd-upd-pb{height:15px;background:#0a1a20;border:1px solid var(--line);transform:skewX(-20deg);overflow:hidden;position:relative}
        .gd-upd-pb i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#0aa,var(--a));box-shadow:0 0 16px var(--a);transition:width .2s ease}
        .gd-upd-pb i::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 10px,rgba(255,255,255,.22) 10px 14px);animation:gdUpdMv 1s linear infinite}
        @keyframes gdUpdMv{to{background-position:28px 0}}
        .gd-upd-prog .s{display:flex;justify-content:space-between;margin-top:6px;font:400 10px 'JetBrains Mono',monospace;color:var(--mut)}
        .gd-upd-err{margin-top:12px;text-align:left;border:1px solid rgba(255,61,90,.55);background:rgba(255,61,90,.1);padding:10px 12px;font:600 10px/1.5 'JetBrains Mono',monospace;color:#ffb4c0}
        .gd-upd-act{display:flex;gap:10px;margin-top:18px;justify-content:center;flex-wrap:wrap}
        .gd-upd-go{flex:1 1 250px;border:0;cursor:pointer;padding:15px 18px;font:800 13px Orbitron,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#02121a;background:linear-gradient(90deg,var(--a),color-mix(in srgb,var(--a) 50%,#2aa8ff));clip-path:polygon(14px 0,100% 0,calc(100% - 14px) 100%,0 100%);box-shadow:0 0 30px color-mix(in srgb,var(--a) 65%,transparent);animation:gdUpdPu 2s infinite}
        @keyframes gdUpdPu{50%{filter:brightness(1.18)}}
        .gd-upd-go:disabled{animation:none;opacity:.55;cursor:default}
        .gd-upd-lt{border:1px solid var(--line);background:none;color:var(--mut);padding:13px 20px;font:700 11px 'JetBrains Mono',monospace;letter-spacing:.14em;cursor:pointer;text-transform:uppercase}
        .gd-upd-lt:hover{color:var(--ink);border-color:var(--mut)}
        .gd-upd-dl{margin-top:12px;padding-top:10px;border-top:1px solid rgba(23,57,61,.75);display:flex;justify-content:center}
        .gd-upd-dl a{display:inline-flex;align-items:center;gap:6px;font:700 10px 'JetBrains Mono',monospace;letter-spacing:.08em;color:var(--a);text-decoration:underline;text-underline-offset:3px;text-transform:uppercase}
        .gd-upd-foot{margin-top:10px;font:400 10px/1.6 'JetBrains Mono',monospace;color:var(--mut);letter-spacing:.06em}
        .gd-upd-foot b{color:var(--g)}
        @media(max-width:480px){.gd-upd-in{padding:24px 16px 18px}.gd-upd-ver div{min-width:100px;padding:8px 12px}.gd-upd-ver b{font-size:17px}}
      `}</style>

      <canvas ref={canvasRef} className="gd-upd-sky" />
      <div className="gd-upd-dim" />

      <div className="gd-upd-stage">
        <div
          ref={popRef}
          className={`gd-upd-pop ${isMandatory ? 'crit' : ''}`}
        >
          <svg ref={frameSvgRef} className="gd-upd-fr" preserveAspectRatio="none" />
          <div className="gd-upd-scan" />

          <div className="gd-upd-in">
            <div className="gd-upd-hero">
              <i />
              <i />
              <i />
              <div className="gd-upd-hex">
                <svg viewBox="0 0 24 24">
                  <g className={isBusy ? '' : 'gd-upd-ar'}>
                    <path d="M12 16V4M7 9l5-5 5 5" />
                  </g>
                  <path d="M5 20h14" />
                </svg>
              </div>
            </div>

            <div className="gd-upd-tag">
              {isMandatory
                ? 'Actualización obligatoria // Security Definer'
                : 'Actualización disponible // Security Definer'}
            </div>

            <h1>Nueva versión disponible</h1>

            <p className="gd-upd-sub">
              {isMandatory
                ? 'Para entrar a jugar necesitas instalar la última versión. Tu progreso y tus activos están a salvo.'
                : 'Hay mejoras nuevas listas para ti. Puedes actualizar ahora o seguir jugando y hacerlo más tarde.'}
            </p>

            <div className="gd-upd-ver">
              <div className="o">
                <small>TU VERSIÓN</small>
                <b>v{CLIENT_VERSION}</b>
              </div>
              <svg viewBox="0 0 24 24">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
              <div className="n">
                <small>NUEVA VERSIÓN</small>
                <b>v{cleanTargetVersion}</b>
              </div>
            </div>

            <div className="gd-upd-meta">
              <span>
                Canal <b>{platformLabel}</b>
              </span>
              <span className="rq">{isMandatory ? 'Obligatoria' : 'Opcional'}</span>
            </div>

            <div className="gd-upd-log">
              <h2>Novedades de la versión</h2>
              <ul>
                {DEFAULT_CHANGELOG.map((entry, idx) => (
                  <li key={idx} className={entry.kind}>
                    <em>{entry.tag}</em>
                    <span>{entry.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            {isBusy && (
              <div className="gd-upd-prog">
                <div className="t">
                  <span>{progressStageText()}</span>
                  <b>{progress}%</b>
                </div>
                <div className="gd-upd-pb">
                  <i style={{ width: `${progress}%` }} />
                </div>
                <div className="s">
                  <span>
                    {totalMb > 0 ? `${downloadedMb} / ${totalMb} MB` : 'Sincronizando...'}
                  </span>
                  <span>{progress < 100 ? 'en progreso…' : 'listo'}</span>
                </div>
              </div>
            )}

            {status === 'error' && (
              <div className="gd-upd-err">
                <div>
                  ⚠ {errorMsg || 'No se pudo completar la actualización automática.'}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  <button
                    type="button"
                    className="gd-upd-lt"
                    style={{ padding: '7px 12px', fontSize: '9px' }}
                    onClick={() =>
                      void openExternalDownloadUrl(
                        isAndroid
                          ? buildApkUrl(cleanTargetVersion)
                          : buildExeUrl(cleanTargetVersion)
                      )
                    }
                  >
                    {isAndroid ? 'Descargar APK directo' : 'Descargar instalador (.exe)'}
                  </button>
                  <button
                    type="button"
                    className="gd-upd-lt"
                    style={{ padding: '7px 12px', fontSize: '9px' }}
                    onClick={() => void handleWebUpdate()}
                  >
                    Limpiar caché y recargar
                  </button>
                </div>
              </div>
            )}

            <div className="gd-upd-act">
              <button
                type="button"
                className="gd-upd-go"
                disabled={isBusy}
                onClick={handleUpdate}
              >
                {buttonLabel()}
              </button>

              {!isMandatory && onDismiss && !isBusy && (
                <button type="button" className="gd-upd-lt" onClick={onDismiss}>
                  Más tarde
                </button>
              )}
            </div>

            <div className="gd-upd-dl">
              {isAndroid ? (
                <a
                  href={buildApkUrl(cleanTargetVersion)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    void openExternalDownloadUrl(buildApkUrl(cleanTargetVersion));
                  }}
                >
                  <ExternalLink className="w-3 h-3" />
                  DESCARGAR GalaxyDust_{cleanTargetVersion}.apk
                </a>
              ) : (
                <a
                  href={buildExeUrl(cleanTargetVersion)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    void openExternalDownloadUrl(buildExeUrl(cleanTargetVersion));
                  }}
                >
                  <ExternalLink className="w-3 h-3" />
                  DESCARGAR INSTALADOR WINDOWS (v{cleanTargetVersion})
                </a>
              )}
            </div>

            <div
              className="gd-upd-foot"
              dangerouslySetInnerHTML={{ __html: footerNote }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
