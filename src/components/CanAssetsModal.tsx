import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Cpu, Layers, Award, Check, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CachedImage } from './CachedImage';
import { FALLBACK_HOLOGRAM_SVG, resolveImageUrl } from '../hooks/useInventory';

export type CanAssetCategory = 'STRUCTURES' | 'TECH' | 'BADGES';

export interface CanAssetItem {
  id: string;
  name: string;
  category: CanAssetCategory | string;
  rarity?: string;
  level?: number;
  effect?: string;
  image_url?: string;
  equipped?: boolean;
  sourceTable?: string;
}

export interface CanAssetsModalProps {
  isOpen: boolean;
  category: CanAssetCategory;
  assets: CanAssetItem[];
  onClose: () => void;
  onEquip?: (asset: CanAssetItem) => Promise<void> | void;
  onUnequip?: (asset: CanAssetItem) => Promise<void> | void;
}

export const CanAssetsModal: React.FC<CanAssetsModalProps> = ({
  isOpen,
  category,
  assets,
  onClose,
  onEquip,
  onUnequip,
}) => {
  const { t } = useTranslation();
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeCount = assets.filter((a) => Boolean(a.equipped)).length;

  const categoryIcon =
    category === 'STRUCTURES' ? (
      <Layers className="w-4 h-4 text-cyan-400" />
    ) : category === 'TECH' ? (
      <Cpu className="w-4 h-4 text-emerald-400" />
    ) : (
      <Award className="w-4 h-4 text-amber-400" />
    );

  const handleToggleEquip = async (asset: CanAssetItem) => {
    if (busyId) return;
    setBusyId(asset.id);
    try {
      if (asset.equipped) {
        if (onUnequip) await onUnequip(asset);
      } else {
        if (onEquip) await onEquip(asset);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[10000] bg-[#04080e]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 font-mono select-none text-white">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="w-full max-w-3xl max-h-[86dvh] hud-panel hud-corners rounded-2xl border border-cyan-500/45 shadow-[0_0_40px_rgba(0,242,255,0.2)] flex flex-col overflow-hidden"
        >
          <div className="p-3.5 sm:p-4 border-b border-cyan-500/25 bg-[#07111a]/95 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {categoryIcon}
              <h2 className="text-xs sm:text-sm font-black tracking-widest uppercase text-white truncate">
                {t('can.assets_modal.manage_title', {
                  category,
                  active: activeCount,
                  total: assets.length,
                })}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-[#04080e] hover:bg-red-950/60 border border-cyan-500/30 hover:border-red-400/60 text-zinc-300 hover:text-red-300 transition-colors cursor-pointer"
              aria-label={t('can.assets_modal.close', 'CERRAR')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 custom-scrollbar">
            {assets.length === 0 ? (
              <div className="col-span-full aaa-empty-state rounded-xl p-10 text-center text-[10px] text-zinc-400 uppercase tracking-widest">
                {t('can.assets_modal.empty', { category })}
              </div>
            ) : (
              assets.map((asset) => {
                const isEquipped = Boolean(asset.equipped);
                const isBusy = busyId === asset.id;
                const imgSrc = asset.image_url
                  ? resolveImageUrl(asset.image_url)
                  : FALLBACK_HOLOGRAM_SVG;

                return (
                  <div
                    key={asset.id}
                    className={`aaa-card rounded-xl p-3 flex items-center justify-between gap-3 border transition-all ${
                      isEquipped
                        ? 'border-emerald-400/65 bg-[#07191f]/95 shadow-[0_0_14px_rgba(16,185,129,0.16)]'
                        : 'border-cyan-500/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-12 h-12 rounded-lg bg-[#04080e] border border-cyan-500/30 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                        <CachedImage
                          src={imgSrc}
                          fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                          alt={asset.name}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 text-left">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black text-white uppercase truncate">
                            {asset.name}
                          </span>
                          {asset.level ? (
                            <span className="text-[7.5px] px-1.5 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 font-bold shrink-0">
                              {t('can.assets_modal.level', 'NIVEL')} {asset.level}
                            </span>
                          ) : null}
                        </div>
                        {asset.effect && (
                          <p className="text-[8px] text-emerald-300/85 uppercase truncate mt-0.5">
                            {t('can.assets_modal.effect', 'EFECTO')}: {asset.effect}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleEquip(asset)}
                      className={`px-3 py-1.5 rounded-lg text-[8.5px] font-black uppercase tracking-wider border transition-all cursor-pointer shrink-0 flex items-center gap-1 disabled:opacity-50 ${
                        isEquipped
                          ? 'bg-amber-950/60 hover:bg-red-950/70 border-amber-400/60 hover:border-red-400/70 text-amber-200 hover:text-red-200'
                          : 'bg-gradient-to-r from-cyan-500 to-emerald-500 hover:brightness-110 border-cyan-300 text-[#04080e]'
                      }`}
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isEquipped ? (
                        <span>{t('can.assets_modal.unequip', 'DESEQUIPAR')}</span>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('can.assets_modal.equip', 'EQUIPAR')}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-3 border-t border-cyan-500/20 bg-[#04080e]/95 flex items-center justify-between gap-2 shrink-0 text-[8.5px]">
            <span className="text-cyan-300/75 uppercase font-bold">
              {t('can.assets_modal.instant_notice', 'LOS CAMBIOS APLICAN AL INSTANTE')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-[#07111a] hover:bg-cyan-950/70 border border-cyan-500/40 text-cyan-200 font-black uppercase tracking-wider cursor-pointer transition-colors"
            >
              {t('can.assets_modal.close', 'CERRAR')}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default CanAssetsModal;