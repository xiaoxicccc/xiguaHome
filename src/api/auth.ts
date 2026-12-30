/** 滑块验证通过后交给服务端的凭证 */
export interface SliderProof {
  ticket: string;
  randstr: string;
}

/** 已登录账号信息 */
export interface AuthSession {
  phone: string;
}

/** 账号接口错误，code 用于识别滑块失效等具体场景 */
export class AuthApiError extends Error {
  code: string;

  constructor(message: string, code = "") {
    super(message);
    this.code = code;
  }
}

/** 车辆列表项，VIN 只保留后 6 位 */
export interface VehicleSummary {
  id: string;
  vinSuffix: string;
  platform: string;
  powerType: string | number | null;
  meta: Record<string, unknown>;
}

/** 车况字段，键名保持奇瑞原厂口径 */
export interface VehicleStatePayload {
  dataTime: string;
  fields: Record<string, unknown>;
}

/** 由权限列表推断出的能力，null 表示无法确认 */
export interface VehicleProfile {
  powertrain: string;
  powertrainCode: string;
  tailgateListed: boolean | null;
  tailgateOpen: boolean | null;
  tailgateClose: boolean | null;
  trunkUnlock: boolean | null;
  tripView: boolean | null;
  tripManage: boolean | null;
  tripSettings: boolean | null;
}

export interface VehiclePermissionsPayload {
  items: unknown[];
  profile: VehicleProfile;
}

/** 车控动作与最小参数，服务端只接受这几个字段 */
export type VehicleControlAction =
  | "lock"
  | "unlock"
  | "window"
  | "tailgate"
  | "air"
  | "findCar"
  | "engine"
  | "charge";

export interface VehicleControlRequest {
  action: VehicleControlAction;
  mode?: "open" | "close" | "vent";
  on?: boolean;
  temperature?: number;
}

/** 车控受理结果，seq 用于轮询回执 */
export interface VehicleControlTicket {
  seq: string;
  platform: string;
  action: VehicleControlAction;
}

/** 车控回执状态，pending / intermediate 需要继续轮询 */
export interface VehicleControlResult {
  status: "pending" | "intermediate" | "success" | "failed";
  resultCode: string;
  message?: string;
  time?: string;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    throw new AuthApiError(payload?.error || "服务暂时不可用", payload?.code);
  }
  return payload as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  return requestJson<T>(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** 读取当前会话，未登录返回 null */
export async function fetchAuthSession(): Promise<AuthSession | null> {
  const res = await fetch("/api/auth/me");
  if (res.status === 401) return null;
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.phone) {
    throw new AuthApiError(payload?.error || "登录状态获取失败");
  }
  return payload as AuthSession;
}

/** 发送短信验证码，需要滑块验证结果 */
export async function sendSmsCode(phone: string, proof: SliderProof): Promise<void> {
  await postJson("/api/auth/sms/send", { phone, proof });
}

/** 用短信验证码登录 */
export function loginWithSmsCode(phone: string, code: string): Promise<AuthSession> {
  return postJson<AuthSession>("/api/auth/sms/login", { phone, code });
}

/** 退出登录 */
export async function logoutAuth(): Promise<void> {
  await postJson("/api/auth/logout", {});
}

/** 当前账号下的车辆 */
export async function fetchVehicles(): Promise<VehicleSummary[]> {
  const payload = await requestJson<{ vehicles: VehicleSummary[] }>("/api/vehicles");
  return payload.vehicles;
}

/** 单辆车况 */
export function fetchVehicleState(id: string): Promise<VehicleStatePayload> {
  return requestJson<VehicleStatePayload>(`/api/vehicles/${id}/state`);
}

/** 单车权限与能力 */
export function fetchVehiclePermissions(id: string): Promise<VehiclePermissionsPayload> {
  return requestJson<VehiclePermissionsPayload>(`/api/vehicles/${id}/permissions`);
}

/** 下发车控，返回受理序号；不要在失败后自动重发 */
export function controlVehicle(
  id: string,
  payload: VehicleControlRequest,
): Promise<VehicleControlTicket> {
  return postJson<VehicleControlTicket>(`/api/vehicles/${id}/control`, payload);
}

/** 查询一次车控回执 */
export function fetchVehicleControlResult(id: string, seq: string): Promise<VehicleControlResult> {
  return requestJson<VehicleControlResult>(
    `/api/vehicles/${id}/result?seq=${encodeURIComponent(seq)}`,
  );
}
