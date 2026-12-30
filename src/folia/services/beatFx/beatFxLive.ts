// 本站没有节拍分析数据：智能动感模式的节拍驱动效果保持关闭
import type { BeatFxEvent } from './clock';

export const getBeatEffectStrength = (_id: string): number => 0;

export const getBeatFxEvents = (): readonly BeatFxEvent[] => [];

export const getBeatFxIntensities = (): Readonly<{ beat: number; downbeat: number }> => ({
  beat: 0,
  downbeat: 0,
});

export const getBeatFxRotationSign = (): number => 1;

export const getBeatFxTrackScale = (): number => 1;

export const isBeatFxReady = (): boolean => false;
