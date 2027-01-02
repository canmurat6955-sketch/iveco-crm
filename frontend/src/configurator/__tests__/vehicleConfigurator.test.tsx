import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IVECO_PRICING_CATALOG } from '../../data/ivecoPricingCatalog';
import VehicleConfigurator from '../VehicleConfigurator';
import VehicleSketchStage from '../VehicleSketchStage';
import {
  DEFAULT_CONFIGURATOR_SELECTION,
  EUROCARGO_BODY_OPTIONS,
  MODEL_FAMILY_ORDER,
  SWAY_PACKAGE_OPTIONS,
  VEHICLE_CONFIGURATOR_RULES,
  applyConfiguratorChange,
  computeSketchGeometry,
  getEurocargoBodiesForCab,
  getRearWheelKindForSelection,
  getSelectionSummaryText,
  isConfiguratorSelectionValid,
  normalizeConfiguratorSelection,
  resolveCatalogMatch,
  type ConfiguratorSelection,
  type Daily35Chassis,
  type Daily35Variant,
  type Daily70Chassis,
  type EurocargoCab,
  type GearChoice,
  type RearWheelKind,
  type SWayChassis,
  type SWayTrailerMode,
  type TWayBodyKind,
  type TWayWheels,
  type VanVolume,
} from '../vehicleConfiguratorRules';

describe('Vehicle Configurator Rules & Exhaustive Combination Matrix', () => {
  it('defines all 6 required model families in a single typed configuration', () => {
    expect(MODEL_FAMILY_ORDER).toEqual([
      'daily35_chassis',
      'daily35_van',
      'daily70',
      'eurocargo',
      'sway',
      'tway',
    ]);
    for (const family of MODEL_FAMILY_ORDER) {
      const normalized = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, { family });
      expect(isConfiguratorSelectionValid(normalized)).toBe(true);
      expect(getSelectionSummaryText(normalized).length).toBeGreaterThan(5);
    }

    const fallback = normalizeConfiguratorSelection({
      ...DEFAULT_CONFIGURATOR_SELECTION,
      family: 'unknown_family' as ConfiguratorSelection['family'],
    });
    expect(fallback.family).toBe('daily35_chassis');
    expect(isConfiguratorSelectionValid(fallback)).toBe(true);
  });

  describe('1. 3,5 ton kamyonet (daily35_chassis)', () => {
    const variants: readonly Daily35Variant[] = ['cift_teker', 'tek_teker', 'cift_kabin'];
    const chassisList: readonly Daily35Chassis[] = ['3450', '3750', '4100'];
    const gears: readonly GearChoice[] = ['manuel', 'otomatik'];

    for (const variant of variants) {
      for (const ch of chassisList) {
        for (const gear of gears) {
          const shouldBeValid = !(variant === 'cift_kabin' && gear === 'manuel');
          it(`validates ${variant} / ${ch} / ${gear} -> ${shouldBeValid}`, () => {
            const candidate: ConfiguratorSelection = {
              ...DEFAULT_CONFIGURATOR_SELECTION,
              family: 'daily35_chassis',
              daily35Variant: variant,
              daily35Chassis: ch,
              gear,
            };
            expect(isConfiguratorSelectionValid(candidate)).toBe(shouldBeValid);

            const gearDim = VEHICLE_CONFIGURATOR_RULES.daily35_chassis.dimensions.find(
              (d) => d.key === 'gear'
            )!;
            expect(gearDim.isOptionAllowed(candidate, gear)).toBe(shouldBeValid);

            if (shouldBeValid) {
              const rearWheel = getRearWheelKindForSelection(candidate);
              expect(rearWheel).toBe(variant === 'cift_teker' ? 'twin' : 'single');

              const match = resolveCatalogMatch(candidate, IVECO_PRICING_CATALOG);
              for (const v of match.vehicles) {
                expect(IVECO_PRICING_CATALOG.some((c) => c.id === v.id)).toBe(true);
              }
              if (match.vehicles.length === 0) {
                expect(match.unpricedNotice).not.toBeNull();
              } else {
                expect(match.unpricedNotice).toBeNull();
              }
            }
          });
        }
      }
    }

    it('auto-normalizes gear to otomatik when switching to çift kabin from manuel', () => {
      const start = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'daily35_chassis',
        daily35Variant: 'cift_teker',
        daily35Chassis: '3750',
        gear: 'manuel',
      });
      const switched = applyConfiguratorChange(start, { daily35Variant: 'cift_kabin' });
      expect(switched.gear).toBe('otomatik');
      expect(switched.daily35Chassis).toBe('3750');
      expect(isConfiguratorSelectionValid(switched)).toBe(true);
    });

    it('smoothly stretches chassis & body length across 3450 < 3750 < 4100 for all 3 variants', () => {
      for (const variant of variants) {
        const g3450 = computeSketchGeometry({
          ...DEFAULT_CONFIGURATOR_SELECTION,
          family: 'daily35_chassis',
          daily35Variant: variant,
          daily35Chassis: '3450',
          gear: 'otomatik',
        });
        const g3750 = computeSketchGeometry({
          ...DEFAULT_CONFIGURATOR_SELECTION,
          family: 'daily35_chassis',
          daily35Variant: variant,
          daily35Chassis: '3750',
          gear: 'otomatik',
        });
        const g4100 = computeSketchGeometry({
          ...DEFAULT_CONFIGURATOR_SELECTION,
          family: 'daily35_chassis',
          daily35Variant: variant,
          daily35Chassis: '4100',
          gear: 'otomatik',
        });
        expect(g3450.bodyLengthPx).toBeLessThan(g3750.bodyLengthPx);
        expect(g3750.bodyLengthPx).toBeLessThan(g4100.bodyLengthPx);
        expect(g3450.rearAxleXs[0]).toBeLessThan(g3750.rearAxleXs[0]);
        expect(g3750.rearAxleXs[0]).toBeLessThan(g4100.rearAxleXs[0]);
      }
    });
  });

  describe('2. Kapalı panelvan (daily35_van)', () => {
    const volumes: readonly VanVolume[] = ['12', '16', '18'];
    const wheels: readonly RearWheelKind[] = ['single', 'twin'];
    const gears: readonly GearChoice[] = ['manuel', 'otomatik'];

    for (const vol of volumes) {
      for (const wheel of wheels) {
        for (const gear of gears) {
          const validWheel =
            vol === '12'
              ? wheel === 'single'
              : vol === '18'
                ? wheel === 'twin'
                : true;
          const expectedValid = gear === 'otomatik' && validWheel;

          it(`validates ${vol} m³ / ${wheel} / ${gear} -> ${expectedValid}`, () => {
            const candidate: ConfiguratorSelection = {
              ...DEFAULT_CONFIGURATOR_SELECTION,
              family: 'daily35_van',
              vanVolume: vol,
              vanWheel: wheel,
              gear,
            };
            expect(isConfiguratorSelectionValid(candidate)).toBe(expectedValid);
            if (expectedValid) {
              const match = resolveCatalogMatch(candidate, IVECO_PRICING_CATALOG);
              expect(match.vehicles.length).toBe(1);
              expect(match.unpricedNotice).toBeNull();
            }
          });
        }
      }
    }

    it('enforces twin rear wheels on 18 m³ and raises roof height', () => {
      const s12 = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'daily35_van',
        vanVolume: '12',
      });
      const s18 = applyConfiguratorChange(s12, { vanVolume: '18' });
      expect(s18.vanWheel).toBe('twin');
      expect(getRearWheelKindForSelection(s18)).toBe('twin');

      const g12 = computeSketchGeometry(s12);
      const g16 = computeSketchGeometry(applyConfiguratorChange(s12, { vanVolume: '16' }));
      const g18 = computeSketchGeometry(s18);
      expect(g12.bodyLengthPx).toBeLessThan(g16.bodyLengthPx);
      expect(g18.bodyHeightPx).toBeGreaterThan(g16.bodyHeightPx);
    });
  });

  describe('3. 7 ton Daily 70C (daily70)', () => {
    const chassisOptions: readonly Daily70Chassis[] = ['kisa', 'orta', 'uzun'];
    const gears: readonly GearChoice[] = ['manuel', 'otomatik'];

    for (const ch of chassisOptions) {
      for (const gear of gears) {
        it(`maps ${ch} / ${gear} to an exact Daily 70C catalog vehicle`, () => {
          const s: ConfiguratorSelection = {
            ...DEFAULT_CONFIGURATOR_SELECTION,
            family: 'daily70',
            daily70Chassis: ch,
            gear,
          };
          expect(isConfiguratorSelectionValid(s)).toBe(true);
          expect(getRearWheelKindForSelection(s)).toBe('twin');
          const match = resolveCatalogMatch(s, IVECO_PRICING_CATALOG);
          expect(match.vehicles.length).toBe(1);
          expect(match.vehicles[0].segment).toBe('Daily 70 C');
        });
      }
    }

    it('rejects invalid Daily 70C chassis values', () => {
      const invalid = {
        ...DEFAULT_CONFIGURATOR_SELECTION,
        family: 'daily70' as const,
        daily70Chassis: 'gecersiz' as Daily70Chassis,
      };
      expect(isConfiguratorSelectionValid(invalid)).toBe(false);
    });
  });

  describe('4. Eurocargo (yataklı / yataksız kabin & veriden kasa boyları)', () => {
    const cabs: readonly EurocargoCab[] = ['yataksiz', 'yatakli'];
    const gears: readonly GearChoice[] = ['manuel', 'otomatik'];

    it('derives all Eurocargo body options directly from IVECO_PRICING_CATALOG', () => {
      const catalogEurocargos = IVECO_PRICING_CATALOG.filter((v) => v.segment === 'Eurocargo');
      expect(EUROCARGO_BODY_OPTIONS.length).toBe(catalogEurocargos.length);
      expect(getEurocargoBodiesForCab('yataksiz').length).toBeGreaterThan(0);
      expect(getEurocargoBodiesForCab('yatakli').length).toBeGreaterThan(0);
    });

    for (const cab of cabs) {
      for (const bodyOpt of EUROCARGO_BODY_OPTIONS) {
        for (const gear of gears) {
          const expectedValid = bodyOpt.cab === cab;
          it(`validates cab=${cab}, body=${bodyOpt.id}, gear=${gear} -> ${expectedValid}`, () => {
            const candidate: ConfiguratorSelection = {
              ...DEFAULT_CONFIGURATOR_SELECTION,
              family: 'eurocargo',
              eurocargoCab: cab,
              eurocargoBodyId: bodyOpt.id,
              gear,
            };
            expect(isConfiguratorSelectionValid(candidate)).toBe(expectedValid);
            if (expectedValid) {
              const match = resolveCatalogMatch(candidate, IVECO_PRICING_CATALOG);
              expect(match.vehicles.length).toBe(1);
              expect(match.vehicles[0].id).toBe(bodyOpt.catalogVehicleId);
              expect(match.applyEurocargoAutoOption).toBe(gear === 'otomatik');
              if (gear === 'otomatik') {
                expect(match.eurocargoAutoExtraTl).toBe(220000);
              }
            }
          });
        }
      }
    }

    it('normalizes bodyId when switching between yataksız and yataklı cab', () => {
      const dayCab = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'eurocargo',
        eurocargoCab: 'yataksiz',
      });
      const sleeperCab = applyConfiguratorChange(dayCab, { eurocargoCab: 'yatakli' });
      expect(isConfiguratorSelectionValid(sleeperCab)).toBe(true);
      expect(getEurocargoBodiesForCab('yatakli').some((b) => b.id === sleeperCab.eurocargoBodyId)).toBe(true);
    });
  });

  describe('5. S-Way çekici (yüksek tavan yataklı, otomatik, +15 cm aks kuralı)', () => {
    const chassisChoices: readonly SWayChassis[] = ['kisa', 'uzun'];
    const trailerChoices: readonly SWayTrailerMode[] = ['dorsesiz', 'dorseli'];

    for (const pkg of SWAY_PACKAGE_OPTIONS) {
      for (const ch of chassisChoices) {
        for (const tr of trailerChoices) {
          const expectedValid = pkg.allowShortChassis || ch === 'uzun';
          it(`validates S-Way pkg=${pkg.id} / chassis=${ch} / trailer=${tr} -> ${expectedValid}`, () => {
            const candidate: ConfiguratorSelection = {
              ...DEFAULT_CONFIGURATOR_SELECTION,
              family: 'sway',
              swayCab: 'yatakli_yuksek_tavan',
              swayPackageId: pkg.id,
              swayChassis: ch,
              swayTrailer: tr,
              gear: 'otomatik',
            };
            expect(isConfiguratorSelectionValid(candidate)).toBe(expectedValid);
          });
        }
      }
    }

    it('rejects manuel gear or non-high-roof cab on S-Way', () => {
      const manualSway: ConfiguratorSelection = {
        ...DEFAULT_CONFIGURATOR_SELECTION,
        family: 'sway',
        gear: 'manuel',
      };
      expect(isConfiguratorSelectionValid(manualSway)).toBe(false);

      const wrongCabSway = {
        ...DEFAULT_CONFIGURATOR_SELECTION,
        family: 'sway' as const,
        swayCab: 'alcak_tavan' as ConfiguratorSelection['swayCab'],
        gear: 'otomatik' as const,
      };
      expect(isConfiguratorSelectionValid(wrongCabSway)).toBe(false);
    });

    it('enforces long-chassis-only on extra S-Way packages from catalog (e.g. 580 Diamond)', () => {
      const extraPackages = SWAY_PACKAGE_OPTIONS.filter(
        (p) => !['500_full', '500_full_plus', '580'].includes(p.id)
      );
      expect(extraPackages.length).toBeGreaterThan(0);

      for (const extra of extraPackages) {
        expect(extra.allowShortChassis).toBe(false);
        const fromShort = applyConfiguratorChange(
          {
            ...DEFAULT_CONFIGURATOR_SELECTION,
            family: 'sway',
            swayPackageId: '500_full_plus',
            swayChassis: 'kisa',
            gear: 'otomatik',
          },
          { swayPackageId: extra.id }
        );
        expect(fromShort.swayChassis).toBe('uzun');
        expect(isConfiguratorSelectionValid(fromShort)).toBe(true);
      }
    });

    it('guarantees 500 Full Plus and 580 share identical chassis geometry and are +15 cm longer than 500 Full', () => {
      for (const ch of chassisChoices) {
        const g500Full = computeSketchGeometry({
          ...DEFAULT_CONFIGURATOR_SELECTION,
          family: 'sway',
          swayPackageId: '500_full',
          swayChassis: ch,
          swayTrailer: 'dorsesiz',
          gear: 'otomatik',
        });
        const g500FullPlus = computeSketchGeometry({
          ...DEFAULT_CONFIGURATOR_SELECTION,
          family: 'sway',
          swayPackageId: '500_full_plus',
          swayChassis: ch,
          swayTrailer: 'dorsesiz',
          gear: 'otomatik',
        });
        const g580 = computeSketchGeometry({
          ...DEFAULT_CONFIGURATOR_SELECTION,
          family: 'sway',
          swayPackageId: '580',
          swayChassis: ch,
          swayTrailer: 'dorsesiz',
          gear: 'otomatik',
        });

        // 500 Full Plus ile 580 şasisi birebir aynıdır
        expect(g500FullPlus.chassisLengthPx).toBe(g580.chassisLengthPx);
        expect(g500FullPlus.rearAxleXs).toEqual(g580.rearAxleXs);

        // İkisi de aynı şasi boyundaki 500 Full'den 15 cm uzundur; arka aks geri kayar ve +15 cm görünür
        expect(g500FullPlus.chassisLengthPx).toBeGreaterThan(g500Full.chassisLengthPx);
        expect(g500FullPlus.rearAxleXs[0]).toBeGreaterThan(g500Full.rearAxleXs[0]);
        expect(g500Full.plus15Cm.visible).toBe(false);
        expect(g500FullPlus.plus15Cm.visible).toBe(true);
        expect(g500FullPlus.plus15Cm.deltaCm).toBe(15);
        expect(g500FullPlus.plus15Cm.label).toBe('+15 cm');
        expect(g500FullPlus.plus15Cm.baselineAxleX).toBe(g500Full.rearAxleXs[0]);
        expect(g580.plus15Cm.visible).toBe(true);
        expect(g580.plus15Cm.baselineAxleX).toBe(g500Full.rearAxleXs[0]);
      }
    });
  });

  describe('6. Mikser ve hafriyat (T-Way)', () => {
    const bodies: readonly TWayBodyKind[] = ['mikser', 'damper'];
    const wheelsList: readonly TWayWheels[] = ['10_teker', '12_teker'];
    const gears: readonly GearChoice[] = ['manuel', 'otomatik'];

    for (const body of bodies) {
      for (const wh of wheelsList) {
        for (const gear of gears) {
          const expectedValid = gear === 'otomatik';
          it(`validates T-Way ${body} / ${wh} / ${gear} -> ${expectedValid}`, () => {
            const candidate: ConfiguratorSelection = {
              ...DEFAULT_CONFIGURATOR_SELECTION,
              family: 'tway',
              twayBody: body,
              twayWheels: wh,
              gear,
            };
            expect(isConfiguratorSelectionValid(candidate)).toBe(expectedValid);
            if (expectedValid) {
              const g = computeSketchGeometry(candidate);
              expect(g.frontAxleXs.length).toBe(wh === '12_teker' ? 2 : 1);
              expect(g.rearAxleXs.length).toBe(2);
              expect(g.rearWheelKind).toBe('twin');
            }
          });
        }
      }
    }
  });

  describe('7. SVG Presentation, Model Tag Thumbnails & Animation / Marker Invariants', () => {
    it('keeps VehicleSketchStage pure SVG (zero <img>) while rendering small vehicle thumbnails on the 6 Model tags', () => {
      for (const fam of MODEL_FAMILY_ORDER) {
        const sel = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, { family: fam });
        const stageHtml = renderToStaticMarkup(
          <VehicleSketchStage
            geometry={computeSketchGeometry(sel)}
            summaryText={getSelectionSummaryText(sel)}
          />
        );
        expect(stageHtml).not.toContain('<img');
        expect(stageHtml).toContain('<svg');

        const fullHtml = renderToStaticMarkup(
          <VehicleConfigurator selection={sel} onChange={() => {}} />
        );
        expect(fullHtml).toContain('vc-model-thumb-img');
        expect(fullHtml).toContain('/vehicles/');
      }
    });

    it('renders wind lines and wheel spin classes only when transmission is automatic', () => {
      const manualSel = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'daily35_chassis',
        daily35Variant: 'cift_teker',
        gear: 'manuel',
      });
      const autoSel = applyConfiguratorChange(manualSel, { gear: 'otomatik' });

      const manualHtml = renderToStaticMarkup(
        <VehicleSketchStage
          geometry={computeSketchGeometry(manualSel)}
          summaryText={getSelectionSummaryText(manualSel)}
        />
      );
      const autoHtml = renderToStaticMarkup(
        <VehicleSketchStage
          geometry={computeSketchGeometry(autoSel)}
          summaryText={getSelectionSummaryText(autoSel)}
        />
      );

      expect(manualHtml).not.toContain('data-testid="auto-wind-lines"');
      expect(manualHtml).not.toContain('class="vc-wheel-rotor vc-spinning"');
      expect(autoHtml).toContain('data-testid="auto-wind-lines"');
      expect(autoHtml).toContain('class="vc-wheel-rotor vc-spinning"');
      expect(autoHtml).toContain('prefers-reduced-motion: reduce');
    });

    it('renders single vs twin rear axle diagram and S-Way +15 cm marker accurately', () => {
      const singleHtml = renderToStaticMarkup(
        <VehicleSketchStage
          geometry={computeSketchGeometry(
            applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
              family: 'daily35_chassis',
              daily35Variant: 'tek_teker',
            })
          )}
          summaryText="Tek teker test"
        />
      );
      expect(singleHtml).toContain('Arkadan: tek teker');

      const sway500FullHtml = renderToStaticMarkup(
        <VehicleSketchStage
          geometry={computeSketchGeometry(
            applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
              family: 'sway',
              swayPackageId: '500_full',
            })
          )}
          summaryText="S-Way 500 Full"
        />
      );
      const sway580Html = renderToStaticMarkup(
        <VehicleSketchStage
          geometry={computeSketchGeometry(
            applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
              family: 'sway',
              swayPackageId: '580',
            })
          )}
          summaryText="S-Way 580"
        />
      );

      expect(sway500FullHtml).not.toContain('data-testid="sway-plus15cm-marker"');
      expect(sway580Html).toContain('data-testid="sway-plus15cm-marker"');
      expect(sway580Html).toContain('+15 cm');
      expect(sway580Html).toContain('Arkadan: çift teker');
    });

    it('enforces iOS Safari WebKit (0,0) wheel origin, intrinsic SVG aspect ratio, and >=44px Android/iOS touch targets', () => {
      const html = renderToStaticMarkup(
        <VehicleConfigurator
          selection={applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
            family: 'daily35_van',
            vanVolume: '18',
          })}
          onChange={() => {}}
          onToggleShowAll={() => {}}
        />
      );

      expect(html).toContain('width="418" height="170" viewBox="54 36 418 170"');
      expect(html).toContain('transform-origin: 0px 0px');
      expect(html).not.toContain('transform-box: fill-box');
      expect(html).toContain('touch-action: manipulation');
      expect(html).toContain('min-height: 44px');
    });

    it('renders ZF TraXon transmission on Eurocargo, S-Way, and T-Way and renders S-Way 5th-wheel coupling plate', () => {
      const swayDorsesizSel = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'sway',
        swayPackageId: '500_full_plus',
        swayTrailer: 'dorsesiz',
      });
      const swayDorseliSel = applyConfiguratorChange(swayDorsesizSel, {
        swayTrailer: 'dorseli',
      });
      const eurocargoAutoSel = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'eurocargo',
        gear: 'otomatik',
      });
      const twaySel = applyConfiguratorChange(DEFAULT_CONFIGURATOR_SELECTION, {
        family: 'tway',
      });

      const swayDorsesizHtml = renderToStaticMarkup(
        <VehicleConfigurator selection={swayDorsesizSel} onChange={() => {}} />
      );
      const swayDorseliHtml = renderToStaticMarkup(
        <VehicleConfigurator selection={swayDorseliSel} onChange={() => {}} />
      );
      const eurocargoHtml = renderToStaticMarkup(
        <VehicleConfigurator selection={eurocargoAutoSel} onChange={() => {}} />
      );
      const twayHtml = renderToStaticMarkup(
        <VehicleConfigurator selection={twaySel} onChange={() => {}} />
      );

      expect(swayDorsesizHtml).toContain('ZF TraXon');
      expect(swayDorsesizHtml).toContain('data-testid="sway-fifth-wheel-plate"');
      expect(swayDorsesizHtml).toContain('data-testid="sway-fifth-wheel-callout"');
      expect(swayDorsesizHtml).toContain('5. teker (pleyt)');

      expect(swayDorseliHtml).toContain('data-testid="sway-fifth-wheel-plate"');
      expect(swayDorseliHtml).not.toContain('data-testid="sway-fifth-wheel-callout"');

      expect(eurocargoHtml).toContain('ZF TraXon');
      expect(twayHtml).toContain('ZF TraXon');
    });
  });
});
