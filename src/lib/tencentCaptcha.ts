import type { SliderProof } from "../api/auth";

interface TencentCaptchaResult {
  ret: number;
  ticket?: string;
  randstr?: string;
}

interface TencentCaptchaInstance {
  show: () => void;
  destroy: () => void;
}

type TencentCaptchaConstructor = new (
  appId: string,
  callback: (res: TencentCaptchaResult) => void,
  options?: { needFeedBack?: boolean },
) => TencentCaptchaInstance;

declare global {
  interface Window {
    TencentCaptcha?: TencentCaptchaConstructor;
  }
}

const SCRIPT_SRC = "https://turing.captcha.qcloud.com/TJCaptcha.js";
// 奇瑞 App 内嵌验证页使用的腾讯验证码应用，与 chery-cloud-sdk 的公开上下文一致
const CAPTCHA_APP_ID = "191544327";

let loader: Promise<void> | null = null;

/** 按需加载腾讯验证码脚本，重复调用复用同一次加载 */
function loadCaptchaScript(): Promise<void> {
  if (window.TencentCaptcha) return Promise.resolve();
  if (loader) return loader;

  loader = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loader = null;
      reject(new Error("滑块验证组件加载失败，请检查网络后重试"));
    };
    document.head.appendChild(script);
  });
  return loader;
}

/** 弹出腾讯滑块，返回一次性验证结果；用户主动关闭时返回 null */
export async function requestSliderProof(): Promise<SliderProof | null> {
  await loadCaptchaScript();
  const Captcha = window.TencentCaptcha;
  if (!Captcha) throw new Error("滑块验证组件未就绪，请刷新页面重试");

  return new Promise((resolve, reject) => {
    const captcha = new Captcha(
      CAPTCHA_APP_ID,
      (res) => {
        captcha.destroy();
        if (res.ret === 2) {
          resolve(null);
          return;
        }
        const valid =
          res.ret === 0 &&
          typeof res.ticket === "string" &&
          res.ticket.length > 0 &&
          !/^(?:t|tr)error_/.test(res.ticket) &&
          typeof res.randstr === "string" &&
          res.randstr.length > 0;
        if (valid) {
          resolve({ ticket: res.ticket as string, randstr: res.randstr as string });
        } else {
          reject(new Error("滑块验证未通过，请重试"));
        }
      },
      { needFeedBack: false },
    );
    captcha.show();
  });
}
