import type {
  WhatsAppConfig,
  WhatsAppNotificationPayload,
  WhatsAppSendResult,
} from "../types";
import { supabase } from "./supabase";

const STORAGE_KEY = "GENESIS_WHATSAPP_CONFIG";

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppConfig = {
  activo: false,
  tipoDestinatario: "individual",
  destinatario: "",
  notificarStockMinimo: false,
};

function limpiarConfig(config: Partial<WhatsAppConfig>): WhatsAppConfig {
  return {
    activo: Boolean(config.activo),
    tipoDestinatario: config.tipoDestinatario === "grupo" ? "grupo" : "individual",
    destinatario: typeof config.destinatario === "string" ? config.destinatario : "",
    notificarStockMinimo: Boolean(config.notificarStockMinimo),
  };
}

function esConfigWhatsApp(value: unknown): value is Partial<WhatsAppConfig> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getWhatsAppConfig(): WhatsAppConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WHATSAPP_CONFIG;
    const config = limpiarConfig(JSON.parse(raw));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    return config;
  } catch (error) {
    console.error("Error al leer la configuración de WhatsApp:", error);
    return DEFAULT_WHATSAPP_CONFIG;
  }
}

export function saveWhatsAppConfig(config: WhatsAppConfig): void {
  try {
    const safeConfig = limpiarConfig(config);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(safeConfig));
    window.dispatchEvent(
      new CustomEvent("genesis_whatsapp_config_changed", { detail: safeConfig })
    );
  } catch (error) {
    console.error("Error al guardar la configuración de WhatsApp:", error);
  }
}

export function sanitizarDestinatario(
  destinatario: string,
  tipo: "individual" | "grupo"
): string {
  const limpio = destinatario.trim();
  if (tipo === "grupo") {
    if (!limpio.includes("@")) {
      return `${limpio.replace(/[^0-9-]/g, "")}@g.us`;
    }
    return limpio;
  }

  return limpio.replace(/[^0-9]/g, "");
}

function normalizarConfig(config: WhatsAppConfig): WhatsAppConfig {
  const safeConfig = limpiarConfig(config);
  return {
    ...safeConfig,
    destinatario: safeConfig.destinatario
      ? sanitizarDestinatario(safeConfig.destinatario, safeConfig.tipoDestinatario)
      : "",
  };
}

async function invocarFuncionWhatsApp(
  body: Record<string, unknown>
): Promise<{ data: Record<string, unknown> | null; error?: string }> {
  if (!supabase) {
    return { data: null, error: "Supabase no está configurado." };
  }

  const { data, error } = await supabase.functions.invoke("whatsapp-send", { body });

  if (error) {
    console.error("Error al invocar la función segura de WhatsApp:", error);
    const response =
      typeof error === "object" &&
      error !== null &&
      "context" in error &&
      error.context instanceof Response
        ? error.context
        : null;

    if (response) {
      let detalle = "";
      try {
        const body: unknown = await response.clone().json();
        if (
          typeof body === "object" &&
          body !== null &&
          "error" in body &&
          typeof body.error === "string"
        ) {
          detalle = body.error;
        }
      } catch {
        detalle = "";
      }

      if (response.status === 404) {
        return { data: null, error: "No se encontró la función whatsapp-send. Despliégala en este proyecto de Supabase." };
      }
      return { data: null, error: detalle || `La función de WhatsApp respondió con HTTP ${response.status}.` };
    }

    return { data: null, error: `No se pudo conectar con la función de WhatsApp: ${error.message}` };
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { data: null, error: "La función de WhatsApp devolvió una respuesta inválida." };
  }

  return { data };
}

export async function cargarWhatsAppConfigCompartida(): Promise<{
  config: WhatsAppConfig;
  configurada: boolean;
}> {
  const { data, error } = await invocarFuncionWhatsApp({ tipo: "config-leer" });
  if (error) throw new Error(error);
  if (data?.ok !== true || !esConfigWhatsApp(data.config)) {
    throw new Error(
      typeof data?.error === "string"
        ? data.error
        : "No se pudo cargar la configuración compartida de WhatsApp."
    );
  }
  return {
    config: limpiarConfig(data.config),
    configurada: data.configurada === true,
  };
}

export async function guardarWhatsAppConfigCompartida(
  config: WhatsAppConfig
): Promise<WhatsAppSendResult & { config?: WhatsAppConfig }> {
  const safeConfig = normalizarConfig(config);
  const { data, error } = await invocarFuncionWhatsApp({
    tipo: "config-guardar",
    config: safeConfig,
  });
  if (error) return { ok: false, error };
  if (data?.ok !== true) {
    return {
      ok: false,
      error: typeof data?.error === "string" ? data.error : "No se pudo guardar la configuración compartida.",
    };
  }
  return { ok: true, config: safeConfig };
}

async function enviarPorFuncion(
  tipo: "prueba" | "alerta",
  mensaje: string,
  destinatario?: string,
  tipoDestinatario?: "individual" | "grupo",
  tipoAlerta?: WhatsAppNotificationPayload["tipoAlerta"]
): Promise<WhatsAppSendResult> {
  if (destinatario && tipoDestinatario) {
    const to = sanitizarDestinatario(destinatario, tipoDestinatario);
    if (!to) {
      return { ok: false, error: "Destinatario no especificado o formato inválido." };
    }
    destinatario = to;
  }

  const { data, error } = await invocarFuncionWhatsApp({
    tipo,
    ...(destinatario ? { destinatario } : {}),
    mensaje,
    ...(tipoAlerta ? { tipoAlerta } : {}),
  });
  if (error) return { ok: false, error };
  if (data?.ok !== true) {
    return {
      ok: false,
      error: typeof data?.error === "string" ? data.error : "No se pudo enviar el mensaje.",
    };
  }
  return { ok: true, messageId: data.messageId ? String(data.messageId) : undefined };
}

export async function enviarAlertaStock(
  payload: WhatsAppNotificationPayload
): Promise<WhatsAppSendResult> {
  const sucursalTexto =
    payload.sucursal === "sucursal1"
      ? "Sucursal Santiago Nonualco"
      : "Sucursal San Rafael Obrajuelo";
  const agotado = payload.stockResultante <= 0;
  const mensaje = [
    agotado ? "🚨 *¡ALERTA DE PRODUCTO AGOTADO!* 🚨" : "⚠️ *¡ALERTA DE STOCK BAJO!*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    `📦 *Producto:* ${payload.repuestoNombre}`,
    `🏷️ *Código:* ${payload.repuestoCodigo}`,
    `🏢 *Sucursal:* ${sucursalTexto}`,
    `📉 *Stock actual:* ${payload.stockResultante} unidades`,
    ...(!agotado ? [`📊 *Stock mínimo:* ${payload.stockMinimo} unidades`] : []),
    `📉 *Cantidad descontada:* ${payload.cantidadSalida}`,
    `👤 *Operador:* ${payload.usuarioNombre}`,
    `📝 *Motivo:* ${payload.motivo}${payload.folioReferencia ? ` (Folio: ${payload.folioReferencia})` : ""}`,
    `⏰ *Fecha:* ${payload.fecha}`,
    "━━━━━━━━━━━━━━━━━━━━━━",
    agotado
      ? "⚠️ *Acción:* El producto está agotado. Se requiere gestionar reabastecimiento."
      : "⚠️ *Acción:* El producto alcanzó su stock mínimo. Se recomienda gestionar reabastecimiento.",
  ].join("\n");

  return enviarPorFuncion("alerta", mensaje, undefined, undefined, payload.tipoAlerta);
}

export async function probarConexionWhatsApp(
  configOverride?: Partial<WhatsAppConfig>
): Promise<WhatsAppSendResult> {
  const config = { ...getWhatsAppConfig(), ...configOverride };
  const fechaHora = new Date().toLocaleString("es-GT", {
    dateStyle: "short",
    timeStyle: "medium",
  });
  const mensaje = [
    "✅ *PRUEBA DE CONEXIÓN - SISTEMA GÉNESIS*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    "¡Tu número o grupo de WhatsApp ha sido vinculado exitosamente!",
    `⏰ *Hora de prueba:* ${fechaHora}`,
    "━━━━━━━━━━━━━━━━━━━━━━",
    "Sistema de Inventario Repuestos y Herramientas",
  ].join("\n");

  return enviarPorFuncion("prueba", mensaje, config.destinatario, config.tipoDestinatario);
}
