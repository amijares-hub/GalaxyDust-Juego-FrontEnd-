import React, { useEffect, useMemo, useState } from 'react';

export interface FleetAssetSlot {
  id: string;
  name: string;
  type: 'ship' | 'astro' | 'tool' | 'cons';
  rarity?: 'c' | 'p' | 'g';
  level: number;
  power: number;
  speed: number;
  cargo: number;
  isMining?: boolean;
  imageUrl?: string | null;
}

export interface FleetCardRecord {
  id: string;
  name: string;
  totalPowerScore?: number;
  favorite?: boolean;
  slotsCapacity?: number;
  assets: FleetAssetSlot[];
  activeExpedition?: {
    id: string;
    returnsAt?: string | null;
    sectorName?: string | null;
  } | null;
}

interface FleetCardsBoardProps {
  fleets: FleetCardRecord[];
  hasFleetLicense: boolean;
  licenseCount: number;
  onCreateFleet: () => void;
  onObtainLicense: () => void;
  onToggleFavorite: (fleetId: string, nextFav: boolean) => Promise<void> | void;
  onEditFleet: (fleetId: string) => void;
  onDispatchExpedition: (fleetId: string, mode: 'EXPLORATION' | 'MINING') => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

type FilterKey = 'ALL' | 'READY' | 'INCOMPLETE' | 'IN_FLIGHT';

function formatRemaining(returnsAt?: string | null, nowMs = Date.now()): string {
  if (!returnsAt) return 'EN RUTA';
  const diffSec = Math.max(0, Math.floor((new Date(returnsAt).getTime() - nowMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const FleetCardsBoard: React.FC<FleetCardsBoardProps> = ({
  fleets,
  hasFleetLicense,
  licenseCount,
  onCreateFleet,
  onObtainLicense,
  onToggleFavorite,
  onEditFleet,
  onDispatchExpedition,
  onNotify,
}) => {
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectFleet, setInspectFleet] = useState<FleetCardRecord | null>(null);
  const [dispatchFleet, setDispatchFleet] = useState<FleetCardRecord | null>(null);
  const [dispatchMode, setDispatchMode] = useState<'EXPLORATION' | 'MINING'>('EXPLORATION');
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasFlyingFleet = useMemo(
    () => fleets.some((f) => Boolean(f.activeExpedition)),
    [fleets]
  );

  useEffect(() => {
    if (!hasFlyingFleet) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasFlyingFleet]);

  const getStatus = (f: FleetCardRecord): 'fly' | 'rdy' | 'bad' => {
    if (f.activeExpedition) return 'fly';
    const ships = f.assets.filter((a) => a.type === 'ship').length;
    const hasMining = f.assets.some((a) => a.isMining);
    return ships >= 1 && hasMining ? 'rdy' : 'bad';
  };

  const counts = useMemo(() => {
    let rdy = 0;
    let bad = 0;
    let fly = 0;
    for (const f of fleets) {
      const s = getStatus(f);
      if (s === 'rdy') rdy += 1;
      else if (s === 'bad') bad += 1;
      else fly += 1;
    }
    return { ALL: fleets.length, READY: rdy, INCOMPLETE: bad, IN_FLIGHT: fly };
  }, [fleets]);

  const filteredFleets = useMemo(() => {
    if (filter === 'ALL') return fleets;
    const target = filter === 'READY' ? 'rdy' : filter === 'INCOMPLETE' ? 'bad' : 'fly';
    return fleets.filter((f) => getStatus(f) === target);
  }, [fleets, filter]);

  const renderSlot = (a: FleetAssetSlot) => {
    const rkClass = a.rarity === 'g' ? 'g' : a.rarity === 'p' ? 'p' : '';
    const typeLabel =
      a.type === 'ship' ? 'NAVE' : a.type === 'astro' ? 'ASTRO' : a.type === 'tool' ? 'TOOL' : 'CONSUM.';
    return (
      <div
        key={a.id}
        className={`gd-as ${rkClass} ${a.isMining ? 'mine' : ''}`}
        title={`${a.name} · Nv.${a.level}`}
      >
        <span className="tp">{typeLabel}</span>
        <span className="lv">Nv.{a.level}</span>
        <div className="im">
          {a.imageUrl ? (
            <img
              src={a.imageUrl}
              alt={a.name}
              loading="lazy"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <span className="fb">{typeLabel}</span>
          )}
        </div>
        <b>{a.name}</b>
      </div>
    );
  };

  return (
    <section className="gd-fleet-board">
      <style>{`
        .gd-fleet-board{--c:#19f0d0;--g:#ffb938;--r:#ff3d5a;--b:#2aa8ff;--ink:#e6fffb;--mut:#6fa7a3;--line:#17393d;display:grid;gap:14px;color:var(--ink);font-family:'Chakra Petch',sans-serif}
        .gd-fleet-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
        .gd-fleet-top h2{font:900 clamp(16px,2.4vw,22px) Orbitron,sans-serif;letter-spacing:.1em;text-transform:uppercase;margin:0;text-shadow:0 0 16px rgba(25,240,208,.45)}
        .gd-fleet-ct{font:800 10px 'JetBrains Mono',monospace;letter-spacing:.14em;border:1px solid var(--c);color:var(--c);padding:4px 10px}
        .gd-fleet-sp{flex:1}
        .gd-lic-banner{display:flex;align-items:center;gap:10px;border:1px solid var(--g);background:rgba(255,185,56,.08);padding:10px 14px;flex-wrap:wrap}
        .gd-lic-banner p{flex:1;min-width:220px;margin:0;font:700 10px/1.5 'JetBrains Mono',monospace;letter-spacing:.08em;color:var(--g);text-transform:uppercase}
        .gd-btn{border:1px solid var(--c);background:rgba(25,240,208,.1);color:var(--c);font:800 10px Orbitron,sans-serif;letter-spacing:.12em;padding:10px 16px;cursor:pointer;text-transform:uppercase;transition:.2s}
        .gd-btn:hover:not(:disabled){background:var(--c);color:#02121a;box-shadow:0 0 20px rgba(25,240,208,.45)}
        .gd-btn.g{border-color:var(--g);color:var(--g);background:rgba(255,185,56,.1)}.gd-btn.g:hover:not(:disabled){background:var(--g);color:#1a0f00}
        .gd-btn.go{border:0;background:linear-gradient(90deg,var(--c),var(--b));color:#02121a;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);padding:11px 20px}
        .gd-btn:disabled{opacity:.35;cursor:not-allowed;filter:saturate(0)}
        .gd-flt{display:flex;gap:6px;flex-wrap:wrap}
        .gd-flt button{border:1px solid var(--line);background:#071a20;color:var(--mut);font:700 10px 'JetBrains Mono',monospace;letter-spacing:.12em;padding:8px 13px;cursor:pointer;text-transform:uppercase}
        .gd-flt button.on{border-color:var(--c);color:var(--c);background:rgba(25,240,208,.12);box-shadow:0 0 14px rgba(25,240,208,.25)}
        .gd-flt em{font-style:normal;color:var(--g);margin-left:6px}
        .gd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(350px,1fr));gap:16px}
        .gd-fc{--k:#19f0d0;position:relative;overflow:hidden;border:1px solid color-mix(in srgb,var(--k) 45%,#17393d);background:radial-gradient(circle at 100% 0%,color-mix(in srgb,var(--k) 14%,transparent),transparent 50%),linear-gradient(170deg,#05181f,#030e14);display:flex;flex-direction:column;clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,18px 100%,0 calc(100% - 18px))}
        .gd-fc.bad{--k:#ffb938}.gd-fc.fly{--k:#2aa8ff}
        .gd-fc.sel{border-color:var(--k);box-shadow:0 0 0 1px var(--k),0 0 28px color-mix(in srgb,var(--k) 35%,transparent)}
        .gd-fc::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--k);box-shadow:0 0 12px var(--k)}
        .gd-fh{display:flex;align-items:center;gap:8px;padding:14px 16px 8px 20px}
        .gd-fh h3{flex:1;margin:0;font:900 14px Orbitron,sans-serif;letter-spacing:.06em;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .gd-bdg{font:800 8px 'JetBrains Mono',monospace;letter-spacing:.14em;padding:4px 8px;border:1px solid var(--k);color:var(--k);background:color-mix(in srgb,var(--k) 14%,transparent);display:flex;align-items:center;gap:6px;white-space:nowrap}
        .gd-bdg i{width:6px;height:6px;border-radius:50%;background:var(--k)}
        .gd-fav{width:28px;height:28px;border:1px solid var(--line);background:none;color:var(--mut);cursor:pointer}
        .gd-fav.on{color:var(--g);border-color:var(--g)}
        .gd-ch{display:flex;gap:6px;padding:0 16px 10px 20px;flex-wrap:wrap}
        .gd-ch span{display:flex;align-items:center;gap:5px;font:700 9px 'JetBrains Mono',monospace;color:var(--mut);border:1px solid #17393d;background:rgba(3,14,20,.7);padding:4px 8px;text-transform:uppercase}
        .gd-ch b{font:900 11px Orbitron,sans-serif;color:var(--ink)}
        .gd-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:2px 16px 12px 20px}
        .gd-as{--rk:#19f0d0;position:relative;border:1px solid color-mix(in srgb,var(--rk) 55%,#17393d);background:#05161c;overflow:hidden}
        .gd-as.p{--rk:#b99bff}.gd-as.g{--rk:#ffb938}
        .gd-as .im{height:54px;display:grid;place-items:center;background:radial-gradient(circle at 50% 75%,color-mix(in srgb,var(--rk) 28%,transparent),transparent 72%)}
        .gd-as .im img{width:100%;height:100%;object-fit:contain;padding:4px}
        .gd-as .fb{font:800 8px 'JetBrains Mono',monospace;color:var(--rk)}
        .gd-as .tp{position:absolute;left:0;top:0;font:800 6.5px 'JetBrains Mono',monospace;background:var(--rk);color:#02121a;padding:2px 5px}
        .gd-as .lv{position:absolute;right:4px;top:2px;font:800 8px 'JetBrains Mono',monospace;color:var(--rk)}
        .gd-as b{display:grid;place-items:center;min-height:30px;padding:4px;text-align:center;font:800 8.5px/1.2 Orbitron,sans-serif;border-top:1px solid color-mix(in srgb,var(--rk) 40%,#17393d)}
        .gd-as.mine::after{content:"MINERÍA";position:absolute;right:0;bottom:30px;font:800 6px 'JetBrains Mono',monospace;background:var(--g);color:#1a0f00;padding:1px 4px}
        .gd-as.empty{border:1px dashed #1e4a4d;background:transparent;min-height:90px;display:grid;place-items:center;color:#2f6c6a;font:800 8px 'JetBrains Mono',monospace;cursor:pointer}
        .gd-more{display:grid;place-items:center;border:1px solid var(--line);background:rgba(3,14,20,.8);font:900 16px Orbitron,sans-serif;color:var(--k);cursor:pointer}
        .gd-more small{display:block;font:700 7px 'JetBrains Mono',monospace;color:var(--mut)}
        .gd-stt{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 16px 10px 20px}
        .gd-stt div{border:1px solid #17393d;background:rgba(3,14,20,.7);padding:6px 9px}
        .gd-stt small{display:block;font:700 7px 'JetBrains Mono',monospace;letter-spacing:.18em;color:var(--mut)}
        .gd-stt b{display:block;font:900 13px Orbitron,sans-serif;margin-top:2px}
        .gd-stt div:nth-child(1) b{color:var(--r)}.gd-stt div:nth-child(2) b{color:var(--c)}.gd-stt div:nth-child(3) b{color:var(--g)}
        .gd-rq{margin:0 16px 10px 20px;display:grid;gap:4px;font:700 9px 'JetBrains Mono',monospace;text-transform:uppercase}
        .gd-rq .ok{color:var(--c)}.gd-rq .no{color:var(--g)}
        .gd-fa{display:flex;gap:8px;padding:10px 16px 16px 20px;margin-top:auto;border-top:1px solid #12363a;align-items:center}
        .gd-fa .gd-btn.go{flex:2}
        .gd-ico{width:38px;height:38px;border:1px solid var(--line);background:none;color:var(--mut);cursor:pointer}
        .gd-ico:hover{border-color:var(--c);color:var(--c)}
        .gd-eta{flex:1;font:700 9px 'JetBrains Mono',monospace;color:var(--k);text-transform:uppercase}
        .gd-eta b{font:900 13px Orbitron,sans-serif;margin-left:6px}
        .gd-nw{border:1px dashed #1e4a4d;display:grid;place-items:center;min-height:280px;text-align:center;cursor:pointer;background:transparent;color:#3a7f7c;font:800 11px Orbitron,sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:20px}
        .gd-nw.lk{cursor:not-allowed;opacity:.75}
        .gd-ov{position:fixed;inset:0;z-index:60;background:rgba(1,6,10,.84);display:grid;place-items:center;padding:14px}
        .gd-md{width:min(560px,100%);max-height:90vh;overflow:auto;border:2px solid var(--c);background:#050f15;padding:20px;display:grid;gap:14px}
        .gd-md h3{margin:0;display:flex;justify-content:space-between;align-items:center;font:900 15px Orbitron,sans-serif;color:var(--c)}
        .gd-dest{display:grid;gap:8px}
        .gd-dest button{display:flex;justify-content:space-between;border:1px solid var(--line);background:#071a20;color:var(--ink);padding:12px 14px;cursor:pointer;font:700 11px 'JetBrains Mono',monospace;text-transform:uppercase}
        .gd-dest button.on{border-color:var(--c);background:rgba(25,240,208,.12)}
        .gd-mf{display:flex;justify-content:flex-end;gap:8px}
      `}</style>

      <div className="gd-fleet-top">
        <h2>Flotas prearmadas</h2>
        <span className="gd-fleet-ct">{counts.ALL} FLOTAS</span>
        <span className="gd-fleet-sp" />
        {hasFleetLicense ? (
          <button type="button" className="gd-btn go" onClick={onCreateFleet}>
            + Crear flota ({licenseCount} lic.)
          </button>
        ) : (
          <button type="button" className="gd-btn g" onClick={onObtainLicense}>
            Obtener licencia de flota (ID #7)
          </button>
        )}
      </div>

      {!hasFleetLicense && (
        <div className="gd-lic-banner">
          <p>
            Creación bloqueada: necesitas una Licencia de Flota (ID #7, no comerciable) en tu inventario.
          </p>
          <button type="button" className="gd-btn g" onClick={onObtainLicense}>
            Ver licencia
          </button>
        </div>
      )}

      <div className="gd-flt">
        {(
          [
            ['ALL', 'Todas', counts.ALL],
            ['READY', 'Listas', counts.READY],
            ['INCOMPLETE', 'Incompletas', counts.INCOMPLETE],
            ['IN_FLIGHT', 'En vuelo', counts.IN_FLIGHT],
          ] as const
        ).map(([key, label, total]) => (
          <button
            key={key}
            type="button"
            className={filter === key ? 'on' : ''}
            onClick={() => setFilter(key)}
          >
            {label}
            <em>{total}</em>
          </button>
        ))}
      </div>

      <div className="gd-grid">
        {filteredFleets.map((f) => {
          const status = getStatus(f);
          const statusLabel =
            status === 'fly' ? 'EN VUELO' : status === 'rdy' ? 'LISTA' : 'INCOMPLETA';
          const shipCount = f.assets.filter((a) => a.type === 'ship').length;
          const astroCount = f.assets.filter((a) => a.type === 'astro').length;
          const toolCount = f.assets.filter((a) => a.type === 'tool').length;
          const consCount = f.assets.filter((a) => a.type === 'cons').length;
          const hasMining = f.assets.some((a) => a.isMining);

          const computedPower = f.assets.reduce((acc, a) => acc + (a.power || 0), 0);
          const power = f.totalPowerScore && f.totalPowerScore > 0 ? f.totalPowerScore : computedPower;
          const speed =
            shipCount > 0
              ? Math.round(
                  f.assets
                    .filter((a) => a.type === 'ship')
                    .reduce((acc, a) => acc + (a.speed || 0), 0) / shipCount
                )
              : 0;
          const cargo = f.assets.reduce((acc, a) => acc + (a.cargo || 0), 0);

          const capacity = Math.max(8, f.slotsCapacity ?? 8);
          const overflow = f.assets.length - 7;
          const freeSlots = Math.max(0, Math.min(8 - f.assets.length, capacity - f.assets.length));

          return (
            <article
              key={f.id}
              className={`gd-fc ${status} ${selectedId === f.id ? 'sel' : ''}`}
              onClick={() => setSelectedId(f.id)}
            >
              <div className="gd-fh">
                <h3>{f.name}</h3>
                <span className="gd-bdg">
                  <i />
                  {statusLabel}
                </span>
                <button
                  type="button"
                  className={`gd-fav ${f.favorite ? 'on' : ''}`}
                  aria-label="Marcar flota favorita"
                  onClick={(e) => {
                    e.stopPropagation();
                    void onToggleFavorite(f.id, !f.favorite);
                  }}
                >
                  ★
                </button>
              </div>

              <div className="gd-ch">
                <span>NAVES <b>{shipCount}</b></span>
                <span>ASTRONAUTAS <b>{astroCount}</b></span>
                <span>TOOLS <b>{toolCount}</b></span>
                <span>CONSUMIBLES <b>{consCount}</b></span>
              </div>

              <div className="gd-slots">
                {overflow > 0 ? (
                  <>
                    {f.assets.slice(0, 7).map(renderSlot)}
                    <button
                      type="button"
                      className="gd-more"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectFleet(f);
                      }}
                    >
                      +{overflow}
                      <small>VER TODOS</small>
                    </button>
                  </>
                ) : (
                  <>
                    {f.assets.map(renderSlot)}
                    {Array.from({ length: freeSlots }).map((_, idx) => (
                      <button
                        key={`free-${idx}`}
                        type="button"
                        className="gd-as empty"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditFleet(f.id);
                        }}
                      >
                        + LIBRE
                      </button>
                    ))}
                  </>
                )}
              </div>

              <div className="gd-stt">
                <div><small>POTENCIA</small><b>{power}</b></div>
                <div><small>VELOCIDAD</small><b>{speed}</b></div>
                <div><small>CARGA</small><b>{cargo}</b></div>
              </div>

              <div className="gd-rq">
                <div className={shipCount >= 1 ? 'ok' : 'no'}>
                  {shipCount >= 1 ? '✓' : '✕'} Mínimo 1 nave
                </div>
                <div className={hasMining ? 'ok' : 'no'}>
                  {hasMining ? '✓' : '✕'} Tool de minería equipada
                </div>
              </div>

              <div className="gd-fa">
                {status === 'fly' ? (
                  <>
                    <span className="gd-eta">
                      Regresa en
                      <b>{formatRemaining(f.activeExpedition?.returnsAt, nowMs)}</b>
                    </span>
                    <button
                      type="button"
                      className="gd-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectFleet(f);
                      }}
                    >
                      Ver assets
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="gd-btn go"
                      disabled={status !== 'rdy'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setDispatchMode('EXPLORATION');
                        setDispatchFleet(f);
                      }}
                    >
                      Enviar a expedición
                    </button>
                    <button
                      type="button"
                      className="gd-ico"
                      title="Ver assets"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectFleet(f);
                      }}
                    >
                      ⊞
                    </button>
                    <button
                      type="button"
                      className="gd-ico"
                      title="Editar flota"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditFleet(f.id);
                      }}
                    >
                      ✎
                    </button>
                  </>
                )}
              </div>
            </article>
          );
        })}

        <button
          type="button"
          className={`gd-nw ${hasFleetLicense ? '' : 'lk'}`}
          onClick={() => {
            if (hasFleetLicense) onCreateFleet();
            else {
              onObtainLicense();
              onNotify?.('Necesitas una Licencia de Flota (ID #7) para crear una flota.');
            }
          }}
        >
          <div>
            + Crear nueva flota
            <small>
              {hasFleetLicense
                ? `Quemará 1 Licencia de Flota (ID #7) · Disponibles: ${licenseCount}`
                : 'Requiere Licencia de Flota (ID #7)'}
            </small>
          </div>
        </button>
      </div>

      {inspectFleet && (
        <div className="gd-ov" onClick={() => setInspectFleet(null)}>
          <div className="gd-md" onClick={(e) => e.stopPropagation()}>
            <h3>
              {inspectFleet.name}
              <button type="button" className="gd-ico" onClick={() => setInspectFleet(null)}>
                ✕
              </button>
            </h3>
            <div className="gd-slots" style={{ padding: 0 }}>
              {inspectFleet.assets.map(renderSlot)}
            </div>
          </div>
        </div>
      )}

      {dispatchFleet && (
        <div className="gd-ov" onClick={() => setDispatchFleet(null)}>
          <div className="gd-md" onClick={(e) => e.stopPropagation()}>
            <h3>
              Enviar {dispatchFleet.name}
              <button type="button" className="gd-ico" onClick={() => setDispatchFleet(null)}>
                ✕
              </button>
            </h3>
            <div className="gd-dest">
              <button
                type="button"
                className={dispatchMode === 'EXPLORATION' ? 'on' : ''}
                onClick={() => setDispatchMode('EXPLORATION')}
              >
                <span>Exploración</span>
                <small>Ruta sectorial</small>
              </button>
              <button
                type="button"
                className={dispatchMode === 'MINING' ? 'on' : ''}
                onClick={() => setDispatchMode('MINING')}
              >
                <span>Minería</span>
                <small>Extracción de recursos</small>
              </button>
            </div>
            <div className="gd-mf">
              <button type="button" className="gd-btn" onClick={() => setDispatchFleet(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="gd-btn go"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onDispatchExpedition(dispatchFleet.id, dispatchMode);
                    setDispatchFleet(null);
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                Lanzar flota
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
