import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '../../../../hooks/useTheme';
import { themeService } from '../../../../services/ThemeService';
import type { PrimaryColorOption } from '../../../../types/theme';

export interface ExecutiveChartPalette {
  primary: string;
  primaryLight: string;
  primaryGradStart: string;
  primaryGradEnd: string;
  teal: string;
  tealGradStart: string;
  tealGradEnd: string;
  emerald: string;
  emeraldGradStart: string;
  emeraldGradEnd: string;
  amber: string;
  rose: string;
  violet: string;
  slateMuted: string;
  gridLine: string;
}

export function useExecutiveChartPalette(): ExecutiveChartPalette {
  const { currentColor } = useTheme();
  const [themeColor, setThemeColor] = useState<PrimaryColorOption>(() =>
    themeService.getPrimaryColor(),
  );

  useEffect(() => {
    setThemeColor(themeService.getPrimaryColor());
    return themeService.subscribe((updated) => setThemeColor(updated));
  }, []);

  const activeHex = (currentColor || themeColor)?.hex || '#263183';
  const activeHover = (currentColor || themeColor)?.hover || '#1D2667';

  return useMemo(() => {
    const hex = activeHex.toLowerCase();

    if (hex.includes('ec1b27') || hex.includes('d40f1b') || hex.includes('b60a14')) {
      return {
        primary: '#DC2626',
        primaryLight: '#FEF2F2',
        primaryGradStart: '#EF4444',
        primaryGradEnd: '#B91C1C',
        teal: '#0D9488',
        tealGradStart: '#14B8A6',
        tealGradEnd: '#0F766E',
        emerald: '#059669',
        emeraldGradStart: '#10B981',
        emeraldGradEnd: '#047857',
        amber: '#D97706',
        rose: '#E11D48',
        violet: '#7C3AED',
        slateMuted: '#94A3B8',
        gridLine: '#EEF2F6',
      };
    }

    if (hex.includes('161511') || hex.includes('282723') || hex.includes('0d0c0a')) {
      return {
        primary: '#1E293B',
        primaryLight: '#F1F5F9',
        primaryGradStart: '#475569',
        primaryGradEnd: '#0F172A',
        teal: '#0D9488',
        tealGradStart: '#14B8A6',
        tealGradEnd: '#0F766E',
        emerald: '#059669',
        emeraldGradStart: '#10B981',
        emeraldGradEnd: '#047857',
        amber: '#D97706',
        rose: '#E11D48',
        violet: '#7C3AED',
        slateMuted: '#94A3B8',
        gridLine: '#EEF2F6',
      };
    }

    return {
      primary: activeHex,
      primaryLight: '#EEF1F9',
      primaryGradStart: '#3B52C4',
      primaryGradEnd: activeHover,
      teal: '#0D9488',
      tealGradStart: '#14B8A6',
      tealGradEnd: '#0F766E',
      emerald: '#059669',
      emeraldGradStart: '#10B981',
      emeraldGradEnd: '#047857',
      amber: '#D97706',
      rose: '#E11D48',
      violet: '#7C3AED',
      slateMuted: '#94A3B8',
      gridLine: '#EEF2F6',
    };
  }, [activeHex, activeHover]);
}

export function formatCompactLkr(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}LKR ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(0)}k`;
  return `${sign}LKR ${abs.toLocaleString()}`;
}
