import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { fetchAuthSession, logoutAuth } from "../api/auth";

interface AuthContextValue {
  /** 已登录手机号（脱敏），未登录为空串 */
  phone: string;
  /** 登录成功后写入会话 */
  setPhone: (phone: string) => void;
  /** 退出登录 */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [phone, setPhone] = useState("");

  useEffect(() => {
    let active = true;
    fetchAuthSession()
      .then((session) => {
        if (active) setPhone(session?.phone ?? "");
      })
      // 会话接口失败按未登录处理，避免顶栏一直显示加载态
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const signOut = useCallback(async () => {
    await logoutAuth();
    setPhone("");
  }, []);

  const value = useMemo(() => ({ phone, setPhone, signOut }), [phone, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth 必须在 AuthProvider 内使用");
  return context;
}
