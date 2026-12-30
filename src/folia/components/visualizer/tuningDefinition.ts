// 从 Folia tuningDefinition 抽出的数值钳位工具
export const numberWithin = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
