// 本站不接入 lucide 图标按需加载：返回空列表，Hanabi 会退回内置花朵贴纸，绘光跳过主题图标线稿
export type IconNode = Array<[string, Record<string, unknown>, unknown?]>;

export const resolveLucideIconNames = (_icons: readonly string[] | undefined): string[] => [];

export const resolveLucideIconNode = (_name: string): IconNode | null => null;
