import { automaticDispatchAllowed } from "./institutional-auto-dispatch.js";

export function channelState(org, channel, env = process.env) {
  const ids = (env.CHATBOT_INBOUND_ADMISSION_ALLOWED_PHONE_IDS || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (env.CHATBOT_INBOUND_QUEUE_ADMISSION_ENABLED !== "true")
    return "admission_disabled";
  if (!ids.includes(channel) || !ids.every((x) => /^\d{5,30}$/.test(x)))
    return "channel_disabled";
  if (env.CHATBOT_PRODUCTION_AUTO_ENABLED === undefined)
    return automaticDispatchAllowed(
      env,
      [{ organization_id: org, phone_number_id: channel }],
      1,
    )
      ? "ready"
      : "production_disabled";
  return env.CHATBOT_PRODUCTION_AUTO_ENABLED === "true" &&
    env.CHATBOT_PRODUCTION_FINANCIAL_MUTATIONS_APPROVED === "true" &&
    env.CHATBOT_PRODUCTION_META_SENDS_APPROVED === "true"
    ? "ready"
    : "production_disabled";
}
