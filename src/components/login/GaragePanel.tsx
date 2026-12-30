import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Card, Modal, Notification } from "animal-island-ui";
import AmapPanel from "./AmapPanel";
import {
  controlVehicle,
  fetchVehicleControlResult,
  fetchVehiclePermissions,
  fetchVehicleState,
  fetchVehicles,
} from "../../api/auth";
import type {
  VehicleControlRequest,
  VehicleControlResult,
  VehiclePermissionsPayload,
  VehicleStatePayload,
  VehicleSummary,
} from "../../api/auth";

interface VehicleDetail {
  summary: VehicleSummary;
  state: VehicleStatePayload | null;
  stateError: string;
  permissions: VehiclePermissionsPayload | null;
  permissionError: string;
}

interface StateItem {
  label: string;
  value: string;
}

interface ConfirmState {
  title: string;
  description: string;
  label: string;
  payload: VehicleControlRequest;
}

interface CommandState {
  tone: "pending" | "success" | "error";
  text: string;
}

type IconName =
  | "lock"
  | "unlock"
  | "window"
  | "tailgate"
  | "find"
  | "refresh"
  | "power"
  | "charge"
  | "snow";

const PLATFORM_LABELS: Record<string, string> = {
  "0": "NTSP 车联网",
  "1": "DTSP 车联网",
  "2": "STSP 车联网",
};

const POWER_LABELS: Record<string, string> = { "2": "混动", "3": "燃油" };

/** 车控回执最多轮询 15 次，每次间隔 3 秒 */
const RESULT_ATTEMPTS = 15;
const RESULT_INTERVAL = 3000;

const ICONS: Record<IconName, ReactNode> = {
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="3" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  unlock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="3" />
      <path d="M8 10.5V8a4 4 0 0 1 7.4-2.1" />
    </>
  ),
  window: (
    <>
      <rect x="4" y="5.5" width="16" height="13" rx="3" />
      <path d="M12 5.5v13M4 12h16" />
    </>
  ),
  tailgate: (
    <>
      <rect x="4.5" y="6" width="15" height="12" rx="3" />
      <path d="M12 15V9.5M9.6 11.9 12 9.5l2.4 2.4" />
    </>
  ),
  find: (
    <>
      <path d="M4 10v4h3l5 4V6l-5 4H4z" />
      <path d="M16 9.2a4.2 4.2 0 0 1 0 5.6" />
      <path d="M18.6 6.6a7.6 7.6 0 0 1 0 10.8" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 1 1-2.6-5.9" />
      <path d="M20 4.5V10h-5.5" />
    </>
  ),
  power: (
    <>
      <path d="M12 4v8" />
      <path d="M7.2 6.8a7.5 7.5 0 1 0 9.6 0" />
    </>
  ),
  charge: <path d="M13 3 6.5 13.5H11L10 21l7-11h-4.5L13 3z" />,
  snow: <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />,
};

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "读取失败，请稍后重试";
}

function percentOf(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
}

/** 车辆展示名优先取车系/昵称，取不到时用 VIN 后 6 位区分 */
function vehicleTitle(summary: VehicleSummary): string {
  const name = summary.meta.carName ?? summary.meta.seriesName ?? summary.meta.nickName;
  return typeof name === "string" && name.trim() ? name.trim() : `车辆 ${summary.vinSuffix}`;
}

/** 空调状态码在两种协议里含义不同，未知平台保持原码 */
function airStateText(platform: string, value: unknown): string {
  const code = String(value);
  if (platform === "0") return code === "0" ? "已开启" : code === "1" ? "已关闭" : `原码 ${code}`;
  if (platform === "1") return code === "1" ? "已开启" : code === "0" ? "已关闭" : `原码 ${code}`;
  return `原码 ${code}`;
}

function controlLabel(payload: VehicleControlRequest): string {
  switch (payload.action) {
    case "lock":
      return "锁车";
    case "unlock":
      return "解锁";
    case "window":
      return { open: "打开车窗", close: "关闭车窗", vent: "车窗通风" }[payload.mode ?? "close"];
    case "tailgate":
      return payload.mode === "open" ? "打开尾门" : "关闭尾门";
    case "air":
      return payload.on ? "开启空调" : "关闭空调";
    case "findCar":
      return "鸣笛闪灯";
    case "engine":
      return payload.on ? "启动发动机" : "熄火";
    case "charge":
      return payload.on ? "开始充电" : "停止充电";
  }
}

/** 车况只展示协议明确给出的字段 */
function buildStateItems(fields: Record<string, unknown>, platform: string): StateItem[] {
  const items: StateItem[] = [];
  const add = (label: string, value: unknown, format: (value: unknown) => string) => {
    if (value === undefined || value === null || value === "") return;
    items.push({ label, value: format(value) });
  };

  add("门锁", fields.doorLock, (value) =>
    String(value) === "0" ? "已锁车" : String(value) === "1" ? "已解锁" : `原码 ${value}`,
  );
  add("空调", fields.airState, (value) => airStateText(platform, value));
  add("剩余续航", fields.mileageSurplus, (value) => `${value} km`);
  add("动力电量", fields.electricitySurplus, (value) => `${value}%`);
  add("剩余油量", fields.oilSurplus, (value) => `${value}%`);
  add("累计里程", fields.odometer, (value) => `${value} km`);

  const tyres = ["lFrontTyre", "rFrontTyre", "lRearTyre", "rRearTyre"].map((key) => fields[key]);
  if (tyres.every((value) => value !== undefined && value !== null && value !== "")) {
    const unit = fields.tyreUnit ? ` ${fields.tyreUnit}` : "";
    items.push({ label: "四轮胎压", value: `${tyres.join(" / ")}${unit}` });
  }

  return items;
}

/** 配置能力只展示权限列表能确认的项目 */
function buildCapabilities(permissions: VehiclePermissionsPayload | null): string[] {
  if (!permissions) return [];
  const { profile } = permissions;
  const caps = [POWER_LABELS[profile.powertrainCode] ?? "动力未知"];
  if (profile.tailgateListed === true) caps.push("电动尾门");
  if (profile.tailgateOpen === true) caps.push("尾门开启");
  if (profile.tailgateClose === true) caps.push("尾门关闭");
  if (profile.trunkUnlock === true) caps.push("后备箱解锁");
  if (profile.tripView === true) caps.push("行程查看");
  return caps;
}

export default function GaragePanel({
  phone,
  onSignOut,
}: {
  phone: string;
  onSignOut: () => Promise<void>;
}) {
  const [vehicles, setVehicles] = useState<VehicleDetail[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [temperatures, setTemperatures] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [sheet, setSheet] = useState<"window" | "tailgate" | null>(null);
  const [busy, setBusy] = useState(false);
  const [command, setCommand] = useState<CommandState | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await fetchVehicles();
      setVehicles(
        list.map((summary) => ({
          summary,
          state: null,
          stateError: "",
          permissions: null,
          permissionError: "",
        })),
      );
      setActiveIndex(0);
      setLoading(false);

      await Promise.all(
        list.map(async (summary) => {
          const [state, permissions] = await Promise.allSettled([
            fetchVehicleState(summary.id),
            fetchVehiclePermissions(summary.id),
          ]);
          if (!aliveRef.current) return;
          setVehicles((prev) =>
            prev.map((detail) =>
              detail.summary.id === summary.id
                ? {
                    ...detail,
                    state: state.status === "fulfilled" ? state.value : null,
                    stateError: state.status === "rejected" ? errorText(state.reason) : "",
                    permissions: permissions.status === "fulfilled" ? permissions.value : null,
                    permissionError:
                      permissions.status === "rejected" ? errorText(permissions.reason) : "",
                  }
                : detail,
            ),
          );
        }),
      );
    } catch (caught) {
      if (!aliveRef.current) return;
      setError(errorText(caught));
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const active = vehicles[activeIndex] ?? null;
  const fields = active?.state?.fields ?? {};
  const platform = active?.summary.platform ?? "";
  const temperature = active ? (temperatures[active.summary.id] ?? 24) : 24;

  const updateTemperature = (value: number) => {
    if (!active) return;
    setTemperatures((prev) => ({ ...prev, [active.summary.id]: value }));
  };

  /** 车控成功后重新拉一次车况，确认状态变化 */
  const refreshState = async (id: string) => {
    try {
      const state = await fetchVehicleState(id);
      if (!aliveRef.current) return;
      setVehicles((prev) =>
        prev.map((detail) =>
          detail.summary.id === id ? { ...detail, state, stateError: "" } : detail,
        ),
      );
    } catch (caught) {
      if (!aliveRef.current) return;
      setVehicles((prev) =>
        prev.map((detail) =>
          detail.summary.id === id ? { ...detail, stateError: errorText(caught) } : detail,
        ),
      );
    }
  };

  /** 轮询回执，超时保持 pending 交给用户手动确认 */
  const waitForResult = async (id: string, seq: string): Promise<VehicleControlResult> => {
    for (let attempt = 0; attempt < RESULT_ATTEMPTS; attempt += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, RESULT_INTERVAL));
      if (!aliveRef.current) break;
      try {
        const result = await fetchVehicleControlResult(id, seq);
        if (result.status === "success" || result.status === "failed") return result;
      } catch {
        // 单次回执查询失败不终止，继续等待下一轮
      }
    }
    return { status: "pending", resultCode: "" };
  };

  const runControl = async (payload: VehicleControlRequest) => {
    if (!active || busy) return;
    const vehicleId = active.summary.id;
    const label = controlLabel(payload);

    setBusy(true);
    setConfirm(null);
    setSheet(null);
    setCommand({ tone: "pending", text: `${label}指令已下发，等待车辆响应…` });

    try {
      const ticket = await controlVehicle(vehicleId, payload);
      const result = await waitForResult(vehicleId, ticket.seq);
      if (!aliveRef.current) return;

      if (result.status === "success") {
        setCommand({ tone: "success", text: `${label}已完成` });
        Notification.success(`${label}已完成`);
        await refreshState(vehicleId);
      } else if (result.status === "failed") {
        const text = result.message || `车辆未执行${label}（${result.resultCode}）`;
        setCommand({ tone: "error", text });
        Notification.error(text);
      } else {
        setCommand({ tone: "pending", text: "车辆暂未回执，请稍后手动刷新车况确认" });
      }
    } catch (caught) {
      if (!aliveRef.current) return;
      const text = errorText(caught);
      setCommand({ tone: "error", text });
      Notification.error(text);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  const askConfirm = (payload: VehicleControlRequest, title: string, description: string) => {
    if (busy) return;
    setConfirm({ payload, title, description, label: controlLabel(payload) });
  };

  const doorLock = String(fields.doorLock ?? "");
  const locked = doorLock === "0";
  const lockKnown = locked || doorLock === "1";
  const stateItems = active ? buildStateItems(fields, platform) : [];
  const caps = active ? buildCapabilities(active.permissions) : [];
  const range = fields.mileageSurplus ?? fields.electricitymileage;
  const battery = fields.electricitySurplus ?? fields.oilSurplus;
  const batteryLabel = fields.electricitySurplus !== undefined ? "动力电量" : "剩余油量";

  const lockControl = () => {
    if (locked) {
      askConfirm(
        { action: "unlock" },
        "解锁车辆",
        "确认远程解锁？解锁后车辆可以被打开，请确认周围安全。",
      );
    } else {
      askConfirm({ action: "lock" }, "锁车", "确认远程锁车？请确认车窗与尾门已关闭。");
    }
  };

  return (
    <section className="hmi" data-reveal>
      <div className="hmi-frame">
        <header className="hmi-top">
          <div className="hmi-brand">
            <span className="hmi-logo">奇</span>
            <div>
              <strong>CHERY HMI</strong>
              <small>{phone} · 已登录</small>
            </div>
          </div>

          {vehicles.length > 1 ? (
            <div className="hmi-tabs" role="tablist" aria-label="切换车辆">
              {vehicles.map((detail, index) => (
                <button
                  key={detail.summary.id}
                  type="button"
                  role="tab"
                  aria-selected={index === activeIndex}
                  className={`hmi-tab${index === activeIndex ? " is-active" : ""}`}
                  onClick={() => setActiveIndex(index)}
                >
                  {vehicleTitle(detail.summary)}
                </button>
              ))}
            </div>
          ) : null}

          <div className="hmi-top-actions">
            <span className={`hmi-pill${locked ? " is-on" : ""}`}>
              {locked ? "已锁车" : lockKnown ? "已解锁" : "车门未知"}
            </span>
            <button
              type="button"
              className="hmi-icon-btn"
              onClick={() => void load()}
              disabled={loading || busy}
              aria-label="刷新车况"
            >
              <Icon name="refresh" size={18} />
            </button>
            <button type="button" className="hmi-text-btn" onClick={() => void onSignOut()}>
              退出
            </button>
          </div>
        </header>

        {error ? <Card className="hmi-empty is-error">{error}</Card> : null}

        {!error && loading && vehicles.length === 0 ? (
          <Card className="hmi-empty">正在读取车辆列表…</Card>
        ) : null}

        {!error && !loading && vehicles.length === 0 ? (
          <Card className="hmi-empty">该账号下暂无绑定车辆</Card>
        ) : null}

        {active ? (
          <div className="hmi-body">
            <aside className="hmi-side">
              <article className="hmi-card hmi-vehicle-card">
                <header className="hmi-card-head">
                  <span>车辆概览</span>
                  <em>{PLATFORM_LABELS[platform] ?? platform}</em>
                </header>
                <h2>{vehicleTitle(active.summary)}</h2>
                <p className="hmi-vin">VIN {active.summary.vinSuffix}</p>

                <div className="hmi-range">
                  <b>{range === undefined || range === null ? "—" : String(range)}</b>
                  <span>km</span>
                  <em>剩余续航</em>
                </div>

                <div className="hmi-battery">
                  <span>
                    {battery === undefined || battery === null ? "—" : `${battery}%`}
                    <small>{batteryLabel}</small>
                  </span>
                  <i>
                    <em style={{ width: `${percentOf(battery)}%` }} />
                  </i>
                </div>

                {caps.length > 0 ? (
                  <div className="hmi-caps">
                    {caps.map((cap) => (
                      <span className="hmi-cap" key={cap}>
                        {cap}
                      </span>
                    ))}
                  </div>
                ) : null}
              </article>

              <article className="hmi-card hmi-state-card">
                <header className="hmi-card-head">
                  <span>车况</span>
                  <em>{active.state?.dataTime || "未同步"}</em>
                </header>
                {active.stateError ? <p className="hmi-alert">{active.stateError}</p> : null}
                {stateItems.length > 0 ? (
                  <div className="hmi-state-grid">
                    {stateItems.map((item) => (
                      <div className="hmi-state" key={item.label}>
                        <span>{item.label}</span>
                        <b>{item.value}</b>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="hmi-muted">暂无车况数据</p>
                )}
              </article>

              <div className="hmi-side-controls">
                <article className="hmi-card hmi-control">
                  <header className="hmi-card-head">
                    <span>发动机</span>
                    <em>启动后运行 15 分钟</em>
                  </header>
                  <div className="hmi-control-actions">
                    <button
                      type="button"
                      className="hmi-btn is-primary"
                      disabled={busy}
                      onClick={() =>
                        askConfirm(
                          { action: "engine", on: true },
                          "启动发动机",
                          "确认远程启动发动机？车辆将运行 15 分钟。",
                        )
                      }
                    >
                      <Icon name="power" size={16} />
                      启动
                    </button>
                    <button
                      type="button"
                      className="hmi-btn"
                      disabled={busy}
                      onClick={() =>
                        askConfirm({ action: "engine", on: false }, "熄火", "确认远程熄火？")
                      }
                    >
                      熄火
                    </button>
                  </div>
                </article>

                <article className="hmi-card hmi-control">
                  <header className="hmi-card-head">
                    <span>充电</span>
                    <em>{platform === "1" ? "该车型协议暂不支持" : "远程启停充电"}</em>
                  </header>
                  <div className="hmi-control-actions">
                    <button
                      type="button"
                      className="hmi-btn is-primary"
                      disabled={busy || platform === "1"}
                      onClick={() =>
                        askConfirm(
                          { action: "charge", on: true },
                          "开始充电",
                          "确认远程开始充电？请确认充电枪已连接。",
                        )
                      }
                    >
                      <Icon name="charge" size={16} />
                      开始
                    </button>
                    <button
                      type="button"
                      className="hmi-btn"
                      disabled={busy || platform === "1"}
                      onClick={() =>
                        askConfirm({ action: "charge", on: false }, "停止充电", "确认远程停止充电？")
                      }
                    >
                      停止
                    </button>
                  </div>
                </article>
              </div>
            </aside>

            <div className="hmi-main">
              {command ? (
                <p className={`hmi-toast is-${command.tone}`} role="status">
                  {command.text}
                </p>
              ) : null}

              <article className="hmi-card hmi-map-card">
                <header className="hmi-card-head">
                  <span>地图</span>
                  <em>定位来自浏览器，车辆位置未接入</em>
                </header>

                <div className="hmi-map-wrap">
                  <AmapPanel />

                  <div className="hmi-map-dock">
                    <button
                      type="button"
                      className={`hmi-action${locked ? " is-locked" : ""}`}
                      disabled={busy}
                      onClick={lockControl}
                    >
                      <i>
                        <Icon name={locked ? "lock" : "unlock"} size={20} />
                      </i>
                      <span>{locked ? "解锁车辆" : "锁定车辆"}</span>
                    </button>
                    <button
                      type="button"
                      className="hmi-action"
                      disabled={busy}
                      onClick={() => setSheet("window")}
                    >
                      <i>
                        <Icon name="window" size={20} />
                      </i>
                      <span>车窗</span>
                    </button>
                    <button
                      type="button"
                      className="hmi-action"
                      disabled={busy || active.permissions?.profile.tailgateListed === false}
                      onClick={() => setSheet("tailgate")}
                    >
                      <i>
                        <Icon name="tailgate" size={20} />
                      </i>
                      <span>尾门</span>
                    </button>
                    <button
                      type="button"
                      className="hmi-action"
                      disabled={busy}
                      onClick={() =>
                        askConfirm({ action: "findCar" }, "鸣笛闪灯", "确认让车辆鸣笛并闪灯？")
                      }
                    >
                      <i>
                        <Icon name="find" size={20} />
                      </i>
                      <span>寻车</span>
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </div>
        ) : null}

        {active ? (
          <footer className="hmi-dock">
            <div className="hmi-dock-temp">
              <button
                type="button"
                className="hmi-step"
                aria-label="降低温度"
                disabled={busy || temperature <= 16}
                onClick={() => updateTemperature(temperature - 1)}
              >
                −
              </button>
              <strong>{temperature}°</strong>
              <button
                type="button"
                className="hmi-step"
                aria-label="升高温度"
                disabled={busy || temperature >= 32}
                onClick={() => updateTemperature(temperature + 1)}
              >
                +
              </button>
            </div>

            <div className="hmi-dock-group">
              <button
                type="button"
                className="hmi-dock-btn"
                disabled={busy}
                onClick={() =>
                  askConfirm({ action: "air", on: false }, "关闭空调", "确认关闭空调？")
                }
              >
                <Icon name="snow" size={17} />
                关空调
              </button>
              <button
                type="button"
                className="hmi-dock-btn is-primary"
                disabled={busy}
                onClick={() =>
                  askConfirm(
                    { action: "air", on: true, temperature },
                    "开启空调",
                    `确认以 ${temperature}℃ 远程开启空调？车辆将运行 15 分钟。`,
                  )
                }
              >
                <Icon name="snow" size={17} />
                开空调
              </button>
            </div>

            <span className="hmi-dock-state">
              {fields.airState === undefined ? "空调状态待同步" : `空调${airStateText(platform, fields.airState)}`}
            </span>
          </footer>
        ) : null}
      </div>

      <Modal
        open={sheet !== null}
        title={sheet === "window" ? "车窗控制" : "尾门控制"}
        width={380}
        footer={null}
        typewriter={false}
        onClose={() => setSheet(null)}
      >
        <p className="hmi-sheet-tip">选择后将立即下发至车辆，请确认周围环境安全。</p>
        <div className="hmi-sheet-actions">
          {sheet === "window" ? (
            <>
              <button
                type="button"
                className="hmi-sheet-btn"
                disabled={busy}
                onClick={() => void runControl({ action: "window", mode: "open" })}
              >
                全部打开
              </button>
              <button
                type="button"
                className="hmi-sheet-btn"
                disabled={busy}
                onClick={() => void runControl({ action: "window", mode: "vent" })}
              >
                通风
              </button>
              <button
                type="button"
                className="hmi-sheet-btn is-primary"
                disabled={busy}
                onClick={() => void runControl({ action: "window", mode: "close" })}
              >
                全部关闭
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="hmi-sheet-btn"
                disabled={busy}
                onClick={() => void runControl({ action: "tailgate", mode: "close" })}
              >
                关闭尾门
              </button>
              <button
                type="button"
                className="hmi-sheet-btn is-primary"
                disabled={busy}
                onClick={() => void runControl({ action: "tailgate", mode: "open" })}
              >
                打开尾门
              </button>
            </>
          )}
        </div>
      </Modal>

      <Modal
        open={confirm !== null}
        title={confirm?.title ?? ""}
        width={380}
        footer={null}
        typewriter={false}
        onClose={() => setConfirm(null)}
      >
        <p className="hmi-sheet-tip">{confirm?.description}</p>
        <div className="hmi-sheet-actions">
          <button type="button" className="hmi-sheet-btn" onClick={() => setConfirm(null)}>
            取消
          </button>
          <button
            type="button"
            className="hmi-sheet-btn is-primary"
            disabled={busy}
            onClick={() => confirm && void runControl(confirm.payload)}
          >
            {confirm?.label ?? "确认"}
          </button>
        </div>
      </Modal>
    </section>
  );
}
