import { useEffect, useRef, useState } from "react";
import { Button, Card, Input, Modal, Notification } from "animal-island-ui";
import { loginWithSmsCode, sendSmsCode } from "../api/auth";
import { useAuth } from "../auth/AuthContext";
import { useReveal } from "../animations/gsap";
import GaragePanel from "../components/login/GaragePanel";
import { requestSliderProof } from "../lib/tencentCaptcha";

const PHONE_RE = /^1[3-9]\d{9}$/;

export default function LoginPage() {
  const { phone: sessionPhone, setPhone, signOut } = useAuth();
  const scopeRef = useRef<HTMLDivElement>(null);
  useReveal(scopeRef);

  const [phone, setPhoneInput] = useState("");
  const [code, setCode] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [error, setError] = useState("");
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsType, setTermsType] = useState<"user" | "privacy">("user");

  // 发送成功后按秒递减，归零才允许再次获取
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  const ensureReady = () => {
    if (!PHONE_RE.test(phone)) {
      setError("请输入正确的 11 位手机号");
      return false;
    }
    if (!agreed) {
      setError("请先阅读并同意《用户协议》与《隐私政策》");
      return false;
    }
    return true;
  };

  const handleSend = async () => {
    setError("");
    if (!ensureReady() || sending || countdown > 0) return;

    setSending(true);
    try {
      // 短信接口必须带有效的滑块结果，用户关闭滑块则直接结束
      const proof = await requestSliderProof();
      if (!proof) return;
      await sendSmsCode(phone, proof);
      setCountdown(60);
      Notification.success("验证码已发送，请留意短信");
    } catch (err) {
      setError(err instanceof Error ? err.message : "验证码发送失败，请稍后重试");
    } finally {
      setSending(false);
    }
  };

  const handleLogin = async () => {
    setError("");
    if (!ensureReady()) return;
    if (code.trim().length < 4) {
      setError("请输入收到的短信验证码");
      return;
    }

    setSubmitting(true);
    try {
      const session = await loginWithSmsCode(phone, code.trim());
      setPhone(session.phone);
      Notification.success("登录成功");
    } catch (err) {
      setError(err instanceof Error ? err.message : "登录失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const openTerms = (type: "user" | "privacy") => {
    setTermsType(type);
    setTermsOpen(true);
  };

  if (sessionPhone) {
    return (
      <div className="login-page" ref={scopeRef}>
        <GaragePanel phone={sessionPhone} onSignOut={signOut} />
      </div>
    );
  }

  return (
    <div className="login-page" ref={scopeRef}>
      <Card className="login-card" data-reveal>
        <aside className="login-intro">
          <span className="login-badge">CHERY CLOUD · SMS</span>
          <h1>登录奇瑞云端</h1>
          <p>使用手机号接收短信验证码，完成奇瑞账号登录。</p>
          <ul className="login-points">
            <li>
              <span aria-hidden="true">①</span>
              验证码由奇瑞短信服务下发
            </li>
            <li>
              <span aria-hidden="true">②</span>
              不保存密码与验证码
            </li>
            <li>
              <span aria-hidden="true">③</span>
              非奇瑞官方页面，仅个人使用
            </li>
          </ul>
        </aside>

        <form
          className="login-body"
          onSubmit={(event) => {
            event.preventDefault();
            void handleLogin();
          }}
        >
          <div className="login-field">
            <span className="login-label">手机号</span>
            <Input
              className="login-input"
              size="large"
              value={phone}
              onChange={(event) =>
                setPhoneInput(event.target.value.replace(/\D/g, "").slice(0, 11))
              }
              onClear={() => setPhoneInput("")}
              allowClear
              placeholder="请输入 11 位手机号"
              aria-label="手机号"
              inputMode="numeric"
              autoComplete="tel"
            />
          </div>

          <div className="login-field">
            <span className="login-label">短信验证码</span>
            <div className="login-code-row">
              <Input
                className="login-input"
                size="large"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 8))}
                placeholder="请输入验证码"
                aria-label="短信验证码"
                inputMode="numeric"
                autoComplete="one-time-code"
              />
              <Button
                className="login-code-btn"
                size="large"
                disabled={sending || countdown > 0}
                onClick={() => void handleSend()}
              >
                {countdown > 0 ? `${countdown}s 后重发` : sending ? "验证中…" : "获取验证码"}
              </Button>
            </div>
          </div>

          <div className="login-agree">
            <label>
              <input
                type="checkbox"
                checked={agreed}
                onChange={(event) => setAgreed(event.target.checked)}
              />
              我已阅读并同意
            </label>
            <button type="button" className="login-link" onClick={() => openTerms("user")}>
              《用户协议》
            </button>
            <span>与</span>
            <button type="button" className="login-link" onClick={() => openTerms("privacy")}>
              《隐私政策》
            </button>
          </div>

          {error ? (
            <p className="login-error" role="alert">
              {error}
            </p>
          ) : null}

          <Button
            className="login-submit"
            type="primary"
            size="large"
            block
            htmlType="submit"
            loading={submitting}
          >
            登录
          </Button>

          <p className="login-tip">
            短信接口由奇瑞云端提供，发送可能产生运营商费用；同一手机号 60 秒内只能获取一次。
          </p>
        </form>
      </Card>

      <p className="login-foot">
        登录能力基于开源项目 chery-cloud-sdk 的公开协议实现，与奇瑞官方无隶属关系。
      </p>

      <Modal
        open={termsOpen}
        title={termsType === "user" ? "用户协议" : "隐私政策"}
        width={460}
        footer={null}
        typewriter={false}
        onClose={() => setTermsOpen(false)}
      >
        <div className="login-terms">
          {termsType === "user" ? (
            <>
              <p>本站是个人非商业性质的粉丝项目，登录功能仅用于验证奇瑞云端账号的短信接入流程。</p>
              <p>请只登录你本人拥有或已获得授权的账号。短信验证码由奇瑞账号服务下发并校验，本站不保存验证码。</p>
            </>
          ) : (
            <>
              <p>登录时提交的手机号只用于向奇瑞账号服务申请短信验证码，不会写入日志或本地存储。</p>
              <p>登录凭证会压缩加密后保存在浏览器的 HttpOnly Cookie 中，仅用于恢复登录状态，不保存密码与验证码。</p>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
}
