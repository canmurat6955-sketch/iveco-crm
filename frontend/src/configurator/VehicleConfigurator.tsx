import VehicleSketchStage from './VehicleSketchStage';
import {
  MODEL_FAMILY_ORDER,
  VEHICLE_CONFIGURATOR_RULES,
  applyConfiguratorChange,
  computeSketchGeometry,
  getSelectionSummaryText,
  normalizeConfiguratorSelection,
  type ConfiguratorSelection,
  type ControlDimensionKey,
  type ModelFamilyId,
} from './vehicleConfiguratorRules';

export interface VehicleConfiguratorProps {
  readonly selection: ConfiguratorSelection;
  readonly onChange: (next: ConfiguratorSelection, actionLabel?: string) => void;
  readonly allowedFamilies?: readonly ModelFamilyId[];
  readonly showAllActive?: boolean;
  readonly onToggleShowAll?: () => void;
  readonly matchCountBadge?: string;
  readonly yearEndNotice?: string | null;
}

const MODEL_FAMILY_THUMBS: Record<ModelFamilyId, string> = {
  daily35_chassis: '/vehicles/daily-35s-sasi.jpg',
  daily35_van: '/vehicles/daily-panelvan.jpg',
  daily70: '/vehicles/daily-35c-72c.jpg',
  eurocargo: '/vehicles/eurocargo-100-120.jpg',
  sway: '/vehicles/sway-cekici.jpg?v=2',
  tway: '/vehicles/tway-damper.jpg',
};

const CONFIGURATOR_CSS = `
.vc-shell {
  background: #f1f5f9;
  border: 1.5px solid #cbd5e1;
  border-radius: 16px;
  padding: 14px;
  margin-bottom: 14px;
  box-sizing: border-box;
  max-width: 100%;
  color: #0f172a;
}

html:not([data-theme="light"]) .vc-shell {
  background: #0f1c32;
  border-color: rgba(56, 189, 248, 0.38);
  color: #f8fafc;
}

.vc-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 10px;
}

.vc-title {
  font-size: 1.08rem;
  font-weight: 900;
  letter-spacing: -0.01em;
  color: #0f172a;
  margin: 0;
}

html:not([data-theme="light"]) .vc-title {
  color: #f8fafc;
}

.vc-yearend {
  font-size: 11.5px;
  font-weight: 800;
  color: #b45309;
  margin-bottom: 10px;
}

html:not([data-theme="light"]) .vc-yearend {
  color: #fbbf24;
}

.vc-list-all-btn {
  appearance: none;
  -webkit-appearance: none;
  background: #ffffff;
  color: #1e293b;
  border: 1.5px solid #cbd5e1;
  border-radius: 9px;
  padding: 8px 12px;
  min-height: 44px;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  -webkit-user-select: none;
  user-select: none;
  transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 100ms ease;
}

.vc-list-all-btn:active {
  transform: scale(0.98);
}

.vc-list-all-btn.is-active {
  background: #1d4ed8;
  color: #ffffff;
  border-color: #1d4ed8;
}

html:not([data-theme="light"]) .vc-list-all-btn {
  background: #1e293b;
  color: #e2e8f0;
  border-color: rgba(148, 163, 184, 0.35);
}

html:not([data-theme="light"]) .vc-list-all-btn.is-active {
  background: #0284c7;
  color: #ffffff;
  border-color: #38bdf8;
}

.vc-controls-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.vc-dim-label {
  font-size: 12px;
  font-weight: 800;
  color: #475569;
  margin-bottom: 5px;
}

html:not([data-theme="light"]) .vc-dim-label {
  color: #93c5fd;
}

.vc-model-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
}

.vc-option-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 6px;
}

.vc-pill-btn {
  appearance: none;
  -webkit-appearance: none;
  background: #ffffff;
  color: #0f172a;
  border: 1.5px solid #cbd5e1;
  border-radius: 10px;
  padding: 9px 10px;
  min-height: 44px;
  font-size: 12.5px;
  font-weight: 800;
  line-height: 1.2;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  -webkit-user-select: none;
  user-select: none;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 0;
  box-sizing: border-box;
  word-break: break-word;
  transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 100ms ease;
}

.vc-pill-btn:active:not(:disabled) {
  transform: scale(0.98);
}

.vc-pill-btn:hover:not(:disabled) {
  border-color: #2563eb;
}

.vc-pill-btn.is-selected {
  background: #185abc;
  color: #ffffff;
  border-color: #185abc;
  box-shadow: 0 3px 10px rgba(24, 90, 188, 0.25);
}

.vc-pill-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  background: #e2e8f0;
  color: #64748b;
}

html:not([data-theme="light"]) .vc-pill-btn {
  background: #172844;
  color: #f1f5f9;
  border-color: rgba(148, 163, 184, 0.32);
}

html:not([data-theme="light"]) .vc-pill-btn.is-selected {
  background: #0284c7;
  color: #ffffff;
  border-color: #fde047;
}

html:not([data-theme="light"]) .vc-pill-btn:disabled {
  background: rgba(15, 23, 42, 0.45);
  color: #64748b;
}

.vc-pill-sub {
  font-size: 10.5px;
  font-weight: 600;
  opacity: 0.85;
  line-height: 1.15;
}

.vc-model-btn {
  padding: 8px 8px;
  gap: 6px;
}

.vc-model-thumb-wrap {
  width: 82px;
  height: 48px;
  background: #ffffff;
  border-radius: 7px;
  padding: 2px 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  box-sizing: border-box;
  border: 1px solid rgba(203, 213, 225, 0.75);
}

.vc-pill-btn.is-selected .vc-model-thumb-wrap {
  border-color: rgba(255, 255, 255, 0.85);
}

.vc-model-thumb-img {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  display: block;
}

@media (max-width: 860px) {
  .vc-model-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .vc-shell {
    padding: 10px 8px;
  }
  .vc-model-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .vc-option-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .vc-option-grid > .vc-pill-btn:only-child,
  .vc-option-grid > .vc-pill-btn:nth-child(3):last-child {
    grid-column: 1 / -1;
  }
  .vc-pill-btn {
    padding: 8px 6px;
    font-size: 12px;
    min-height: 44px;
  }
  .vc-model-btn {
    flex-direction: column;
    justify-content: center;
    text-align: center;
    padding: 8px 6px;
    gap: 5px;
    min-height: 78px;
  }
  .vc-model-thumb-wrap {
    width: 78px;
    height: 46px;
  }
}

@media (max-width: 350px) {
  .vc-shell {
    padding: 8px;
  }
  .vc-pill-btn {
    padding: 7px 4px;
    font-size: 11.5px;
  }
  .vc-pill-sub {
    font-size: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .vc-pill-btn,
  .vc-list-all-btn {
    transition: none !important;
  }
}
`;

export default function VehicleConfigurator({
  selection,
  onChange,
  allowedFamilies,
  showAllActive = false,
  onToggleShowAll,
  matchCountBadge,
  yearEndNotice,
}: VehicleConfiguratorProps) {
  const normalized = normalizeConfiguratorSelection(selection);
  const visibleFamilies =
    allowedFamilies && allowedFamilies.length > 0
      ? MODEL_FAMILY_ORDER.filter((f) => allowedFamilies.includes(f))
      : MODEL_FAMILY_ORDER;

  const activeRule = VEHICLE_CONFIGURATOR_RULES[normalized.family];
  const geometry = computeSketchGeometry(normalized);
  const summaryText = getSelectionSummaryText(normalized);

  const handleFamilyClick = (fam: ModelFamilyId) => {
    const next = applyConfiguratorChange(normalized, { family: fam });
    onChange(next, `Model: ${VEHICLE_CONFIGURATOR_RULES[fam].title}`);
  };

  const handleDimensionOptionClick = (dimKey: ControlDimensionKey, val: string) => {
    const patch: Partial<ConfiguratorSelection> = { [dimKey]: val } as Partial<ConfiguratorSelection>;
    const next = applyConfiguratorChange(normalized, patch);
    onChange(next, `${dimKey}: ${val}`);
  };

  return (
    <section
      className="vc-shell"
      data-no-theme="true"
      data-testid="vehicle-configurator"
      aria-label="Görsel araç konfigüratörü"
    >
      <style>{CONFIGURATOR_CSS}</style>

      <div className="vc-header-row">
        <h2 className="vc-title">Aracını kur</h2>
        {onToggleShowAll && visibleFamilies.length > 1 && (
          <button
            type="button"
            className={`vc-list-all-btn ${showAllActive ? 'is-active' : ''}`}
            onClick={onToggleShowAll}
          >
            {showAllActive ? 'Konfigüratöre dön' : 'Tüm modelleri listele'}
          </button>
        )}
      </div>

      {yearEndNotice && <div className="vc-yearend">{yearEndNotice}</div>}

      {!showAllActive && (
        <>
          <VehicleSketchStage
            geometry={geometry}
            summaryText={summaryText}
            badgeText={matchCountBadge}
          />

          <div className="vc-controls-stack">
            {visibleFamilies.length > 1 && (
              <div>
                <div className="vc-dim-label">Model</div>
                <div className="vc-model-grid" role="group" aria-label="Model ailesi seçimi">
                  {visibleFamilies.map((famId) => {
                    const famRule = VEHICLE_CONFIGURATOR_RULES[famId];
                    const selected = normalized.family === famId;
                    return (
                      <button
                        key={famId}
                        type="button"
                        data-testid={`model-btn-${famId}`}
                        aria-pressed={selected}
                        className={`vc-pill-btn vc-model-btn ${selected ? 'is-selected' : ''}`}
                        onClick={() => handleFamilyClick(famId)}
                      >
                        <span className="vc-model-thumb-wrap" aria-hidden="true">
                          <img
                            src={MODEL_FAMILY_THUMBS[famId]}
                            alt=""
                            loading="lazy"
                            className="vc-model-thumb-img"
                          />
                        </span>
                        <span>{famRule.title}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeRule.dimensions
              .filter((dim) => dim.isVisible(normalized))
              .map((dim) => {
                const options = dim.getOptions(normalized);
                const currentValue = String(normalized[dim.key]);
                return (
                  <div key={dim.key}>
                    <div className="vc-dim-label">{dim.label}</div>
                    <div
                      className="vc-option-grid"
                      role="group"
                      aria-label={dim.label}
                    >
                      {options.map((opt) => {
                        const allowed = dim.isOptionAllowed(normalized, opt.value);
                        const selected = currentValue === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            data-testid={`opt-${dim.key}-${opt.value}`}
                            disabled={!allowed}
                            aria-pressed={selected}
                            className={`vc-pill-btn ${selected ? 'is-selected' : ''}`}
                            onClick={() => {
                              if (allowed) {
                                handleDimensionOptionClick(dim.key, opt.value);
                              }
                            }}
                          >
                            <span>{opt.label}</span>
                            {opt.subLabel && <span className="vc-pill-sub">{opt.subLabel}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
          </div>
        </>
      )}
    </section>
  );
}
