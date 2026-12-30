import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    AMap?: any;
    _AMapSecurityConfig?: { securityJsCode?: string };
  }
}

const AMAP_KEY = String(import.meta.env.VITE_AMAP_KEY ?? "").trim();
const AMAP_SECURITY = String(import.meta.env.VITE_AMAP_SECURITY_CODE ?? "").trim();
const AMAP_PLUGINS = "AMap.Scale,AMap.ToolBar,AMap.Geolocation";
const DEFAULT_CENTER = [117.2272, 31.8206];

let loading: Promise<void> | null = null;

/** 只加载一次高德 JS API，安全密钥必须在脚本执行前挂到 window 上 */
function loadAmap() {
  if (window.AMap) return Promise.resolve();
  if (loading) return loading;

  loading = new Promise<void>((resolve, reject) => {
    if (AMAP_SECURITY) window._AMapSecurityConfig = { securityJsCode: AMAP_SECURITY };
    const script = document.createElement("script");
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${encodeURIComponent(AMAP_KEY)}&plugin=${AMAP_PLUGINS}`;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("高德地图脚本加载失败"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

export default function AmapPanel() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!AMAP_KEY || !container) return;

    let disposed = false;
    let observer: ResizeObserver | null = null;

    void loadAmap()
      .then(() => {
        if (disposed || !containerRef.current || !window.AMap) return;

        const map = new window.AMap.Map(containerRef.current, {
          center: DEFAULT_CENTER,
          zoom: 12,
          viewMode: "2D",
          mapStyle: "amap://styles/fresh",
          resizeEnable: true,
        });
        mapRef.current = map;
        map.addControl(new window.AMap.Scale());
        map.addControl(new window.AMap.ToolBar({ position: "RB" }));

        // 浏览器定位只用于展示周边地图，不代表车辆真实位置
        const geolocation = new window.AMap.Geolocation({
          enableHighAccuracy: true,
          timeout: 8000,
          showButton: false,
          showMarker: true,
          showCircle: false,
          panToLocation: true,
          zoomToAccuracy: false,
        });
        map.addControl(geolocation);
        geolocation.getCurrentPosition();

        // 卡片高度随窗口变化时同步地图尺寸
        observer = new ResizeObserver(() => map.resize());
        observer.observe(containerRef.current);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });

    return () => {
      disposed = true;
      observer?.disconnect();
      if (mapRef.current) {
        mapRef.current.destroy();
        mapRef.current = null;
      }
    };
  }, []);

  if (!AMAP_KEY) {
    return (
      <div className="hmi-map-empty">
        <strong>高德地图待配置</strong>
        <span>创建 Web端(JS API) Key 后填入 VITE_AMAP_KEY</span>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="hmi-map-empty is-error">
        <strong>地图加载失败</strong>
        <span>请检查 Key、安全密钥和域名白名单</span>
      </div>
    );
  }

  return <div className="hmi-map" ref={containerRef} />;
}
