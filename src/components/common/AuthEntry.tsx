import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";

/** 顶栏账号入口：未登录显示登录按钮，已登录显示脱敏手机号 */
export default function AuthEntry() {
  const { phone } = useAuth();

  if (!phone) {
    return (
      <Link to="/login" className="auth-entry">
        登录
      </Link>
    );
  }

  return (
    <Link to="/login" className="auth-entry is-on" aria-label={`已登录 ${phone}`}>
      <span className="auth-dot" aria-hidden="true" />
      {phone}
    </Link>
  );
}
