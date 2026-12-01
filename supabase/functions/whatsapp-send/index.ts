import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type WhatsAppConfig = {
  activo: boolean;
  tipoDestinatario: "individual" | "grupo";
  destinatario: string;
  notificarStockMinimo: boolean;
};

const configPredeterminada: WhatsAppConfig = {
  activo: false,
  tipoDestinatario: "individual",
  destinatario: "",
  notificarStockMinimo: false,
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function esObjeto(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validarDestinatario(destinatario: string, tipo: "individual" | "grupo"): boolean {
  return tipo === "individual"
    ? /^\d{8,15}$/.test(destinatario)
    : /^\d{5,30}(?:-\d{1,20})?@g\.us$/.test(destinatario);
}

async function leerConfig(client: SupabaseClient): Promise<
  { config: WhatsAppConfig; configurada: boolean; error?: never } |
  { config?: never; error: string }
> {
  const { data, error } = await client
    .from("whatsapp_config")
    .select("activo, tipo_destinatario, destinatario, notificar_stock_minimo")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    console.error("No se pudo leer la configuración central de WhatsApp:", error);
    return { error: "No se pudo leer la configuración compartida de WhatsApp." };
  }
  if (!data) return { config: configPredeterminada, configurada: false };

  return {
    configurada: true,
    config: {
      activo: data.activo === true,
      tipoDestinatario: data.tipo_destinatario === "grupo" ? "grupo" : "individual",
      destinatario: typeof data.destinatario === "string" ? data.destinatario : "",
      notificarStockMinimo: data.notificar_stock_minimo === true,
    },
  };
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Método no permitido." }, 405);
  }

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!authorization?.startsWith("Bearer ") || !supabaseUrl || !supabaseAnonKey) {
    return jsonResponse({ ok: false, error: "Sesión no autorizada." }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) {
    return jsonResponse({ ok: false, error: "La sesión expiró. Inicia sesión nuevamente." }, 401);
  }

  const { data: profile, error: profileError } = await userClient
    .from("usuarios")
    .select("activo, rol")
    .eq("auth_id", authData.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("No se pudo comprobar el perfil para WhatsApp:", profileError);
    return jsonResponse({ ok: false, error: "No se pudo validar el permiso de envío." }, 403);
  }
  if (!profile?.activo) {
    return jsonResponse({ ok: false, error: "La cuenta no está activa." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!esObjeto(parsed)) return jsonResponse({ ok: false, error: "Solicitud inválida." }, 400);
    body = parsed;
  } catch {
    return jsonResponse({ ok: false, error: "Solicitud inválida." }, 400);
  }

  const tipo = body.tipo;
  if (
    tipo !== "prueba" &&
    tipo !== "alerta" &&
    tipo !== "config-leer" &&
    tipo !== "config-guardar"
  ) {
    return jsonResponse({ ok: false, error: "Tipo de solicitud no válido." }, 400);
  }

  if (tipo === "prueba" && profile.rol !== "gerente") {
    return jsonResponse({ ok: false, error: "Solo un gerente puede probar la conexión." }, 403);
  }
  if (tipo === "config-guardar" && profile.rol !== "gerente") {
    return jsonResponse({ ok: false, error: "Solo un gerente puede cambiar la configuración." }, 403);
  }

  if (tipo === "config-leer" || tipo === "config-guardar" || tipo === "alerta") {
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!serviceRoleKey) {
      return jsonResponse({ ok: false, error: "Falta configurar el acceso seguro a la base de datos." }, 503);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (tipo === "config-leer") {
      const resultado = await leerConfig(adminClient);
      if (resultado.error) return jsonResponse({ ok: false, error: resultado.error }, 500);
      const config = profile.rol === "gerente"
        ? resultado.config
        : { ...resultado.config, destinatario: "" };
      return jsonResponse({ ok: true, config, configurada: resultado.configurada });
    }

    if (tipo === "config-guardar") {
      if (!esObjeto(body.config)) {
        return jsonResponse({ ok: false, error: "La configuración enviada no es válida." }, 400);
      }

      const configBody = body.config;
      const activo = configBody.activo;
      const tipoDestinatario = configBody.tipoDestinatario;
      const destinatarioOriginal = configBody.destinatario;
      const notificarStockMinimo = configBody.notificarStockMinimo;
      if (
        typeof activo !== "boolean" ||
        (tipoDestinatario !== "individual" && tipoDestinatario !== "grupo") ||
        typeof destinatarioOriginal !== "string" ||
        typeof notificarStockMinimo !== "boolean"
      ) {
        return jsonResponse({ ok: false, error: "La configuración enviada no es válida." }, 400);
      }

      const destinatario = destinatarioOriginal.trim() === ""
        ? ""
        : tipoDestinatario === "grupo"
          ? (destinatarioOriginal.includes("@")
            ? destinatarioOriginal.trim()
            : `${destinatarioOriginal.replace(/[^0-9-]/g, "")}@g.us`)
          : destinatarioOriginal.replace(/[^0-9]/g, "");

      if (
        (activo && !validarDestinatario(destinatario, tipoDestinatario)) ||
        (destinatario.length > 0 && !validarDestinatario(destinatario, tipoDestinatario))
      ) {
        return jsonResponse({ ok: false, error: "El destinatario no tiene un formato válido." }, 400);
      }

      const config = { activo, tipoDestinatario, destinatario, notificarStockMinimo };
      const { error } = await adminClient.from("whatsapp_config").upsert({
        id: 1,
        activo,
        tipo_destinatario: tipoDestinatario,
        destinatario,
        notificar_stock_minimo: notificarStockMinimo,
        updated_at: new Date().toISOString(),
      }, { onConflict: "id" });

      if (error) {
        console.error("No se pudo guardar la configuración central de WhatsApp:", error);
        return jsonResponse({ ok: false, error: "No se pudo guardar la configuración compartida." }, 500);
      }
      return jsonResponse({ ok: true, config });
    }

    if (tipo === "alerta") {
      const tipoAlerta = body.tipoAlerta;
      if (
        (tipoAlerta !== "agotado" && tipoAlerta !== "stock_minimo") ||
        typeof body.mensaje !== "string" ||
        body.mensaje.length === 0 ||
        body.mensaje.length > 4000
      ) {
        return jsonResponse({ ok: false, error: "Los datos de la alerta no son válidos." }, 400);
      }

      const resultado = await leerConfig(adminClient);
      if (resultado.error) return jsonResponse({ ok: false, error: resultado.error }, 500);
      if (!resultado.config.activo) {
        return jsonResponse({ ok: false, error: "Las alertas de WhatsApp están desactivadas." });
      }
      if (tipoAlerta === "stock_minimo" && !resultado.config.notificarStockMinimo) {
        return jsonResponse({ ok: true, omitida: true });
      }
      if (!validarDestinatario(resultado.config.destinatario, resultado.config.tipoDestinatario)) {
        return jsonResponse({ ok: false, error: "El destinatario configurado no es válido." }, 503);
      }

      body.destinatario = resultado.config.destinatario;
    }
  }

  if (
    typeof body.mensaje !== "string" ||
    body.mensaje.length === 0 ||
    body.mensaje.length > 4000
  ) {
    return jsonResponse({ ok: false, error: "Los datos del mensaje no son válidos." }, 400);
  }

  const destinatario = body.destinatario;
  const mensaje = body.mensaje;
  const tipoDestinatario: "individual" | "grupo" =
    typeof destinatario === "string" && destinatario.endsWith("@g.us") ? "grupo" : "individual";
  if (typeof destinatario !== "string" || !validarDestinatario(destinatario, tipoDestinatario)) {
    return jsonResponse({ ok: false, error: "El destinatario no tiene un formato válido." }, 400);
  }

  const instanceId = Deno.env.get("ULTRAMSG_INSTANCE_ID");
  const token = Deno.env.get("ULTRAMSG_TOKEN");
  if (!instanceId || !token) {
    return jsonResponse({ ok: false, error: "UltraMsg no está configurado en el servidor." }, 503);
  }

  const form = new URLSearchParams({
    token,
    to: destinatario,
    body: mensaje,
    priority: "10",
  });

  try {
    const response = await fetch(
      `https://api.ultramsg.com/${encodeURIComponent(instanceId)}/messages/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: form.toString(),
        signal: AbortSignal.timeout(15000),
      },
    );
    const responseText = await response.text();
    let result: { sent?: unknown; error?: unknown; message?: unknown; id?: unknown } | null = null;
    try {
      result = JSON.parse(responseText);
    } catch {
      result = null;
    }

    if (!response.ok) {
      console.error("UltraMsg rechazó el envío:", response.status);
      return jsonResponse({
        ok: false,
        error: `UltraMsg respondió con HTTP ${response.status}. Verifica el estado de la instancia y sus credenciales.`,
      }, 502);
    }

    if (
      !result ||
      result.error ||
      (result.sent !== true && result.sent !== "true")
    ) {
      console.error("UltraMsg no confirmó el envío:", response.status, responseText.slice(0, 300));
      return jsonResponse({
        ok: false,
        error: typeof result?.message === "string"
          ? `UltraMsg: ${result.message}`
          : "UltraMsg no confirmó el envío. Verifica que la instancia esté autenticada y que los secretos sean correctos.",
      }, 502);
    }

    return jsonResponse({
      ok: true,
      messageId: typeof result.id === "string" ? result.id : undefined,
    });
  } catch (error) {
    console.error("Fallo al contactar UltraMsg:", error);
    return jsonResponse({ ok: false, error: "No se pudo contactar UltraMsg." }, 502);
  }
});
