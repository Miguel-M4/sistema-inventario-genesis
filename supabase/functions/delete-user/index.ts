import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (
    !authorization?.startsWith("Bearer ") ||
    !supabaseUrl ||
    !anonKey ||
    !serviceRoleKey
  ) {
    return jsonResponse({ ok: false, error: "Sesión o configuración del servidor no válida." }, 401);
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) {
    return jsonResponse({ ok: false, error: "La sesión expiró. Inicia sesión nuevamente." }, 401);
  }

  const { data: requester, error: requesterError } = await userClient
    .from("usuarios")
    .select("id, rol, activo")
    .eq("auth_id", authData.user.id)
    .maybeSingle();
  if (requesterError || !requester?.activo || requester.rol !== "gerente") {
    return jsonResponse({ ok: false, error: "Solo un gerente activo puede eliminar usuarios." }, 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Solicitud inválida." }, 400);
  }
  if (
    typeof body !== "object" ||
    body === null ||
    !("userId" in body) ||
    typeof body.userId !== "string" ||
    !/^\d+$/.test(body.userId)
  ) {
    return jsonResponse({ ok: false, error: "El identificador del usuario no es válido." }, 400);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: target, error: targetError } = await adminClient
    .from("usuarios")
    .select("id, auth_id, nombre, rol, activo")
    .eq("id", Number(body.userId))
    .maybeSingle();

  if (targetError) {
    console.error("No se pudo consultar el usuario que se desea eliminar:", targetError);
    return jsonResponse({ ok: false, error: "No se pudo consultar el usuario." }, 500);
  }
  if (!target) {
    return jsonResponse({ ok: false, error: "No se encontró el usuario que intentas eliminar." }, 404);
  }
  if (String(target.id) === String(requester.id) || target.auth_id === authData.user.id) {
    return jsonResponse({ ok: false, error: "No puedes eliminar tu propia cuenta." }, 400);
  }
  if (target.activo) {
    return jsonResponse({
      ok: false,
      error: "Desactiva al usuario antes de eliminarlo.",
    }, 409);
  }

  if (target.rol === "gerente") {
    const { count, error: managersError } = await adminClient
      .from("usuarios")
      .select("id", { count: "exact", head: true })
      .eq("rol", "gerente")
      .eq("activo", true)
      .neq("id", target.id);
    if (managersError) {
      console.error("No se pudo comprobar si queda otro gerente activo:", managersError);
      return jsonResponse({ ok: false, error: "No se pudo validar la seguridad de las cuentas gerente." }, 500);
    }
    if (!count) {
      return jsonResponse({
        ok: false,
        error: "No puedes eliminar al último gerente activo del sistema.",
      }, 409);
    }
  }

  const { error: historyError } = await adminClient
    .from("movimientos_kardex")
    .update({ usuario_id: null, usuario_nombre: target.nombre })
    .eq("usuario_id", target.id);
  if (historyError) {
    console.error("No se pudo conservar el nombre en el Kardex antes de eliminar el usuario:", historyError);
    return jsonResponse({
      ok: false,
      error: `No se pudo proteger el historial de ventas: ${historyError.message}`,
    }, 500);
  }

  const { data: deletedProfile, error: profileDeleteError } = await adminClient
    .from("usuarios")
    .delete()
    .eq("id", target.id)
    .select("id")
    .maybeSingle();
  if (profileDeleteError || !deletedProfile) {
    console.error("No se pudo eliminar el perfil del usuario:", profileDeleteError);
    return jsonResponse({
      ok: false,
      error: profileDeleteError?.message ?? "No se pudo eliminar el perfil del usuario.",
    }, 409);
  }

  if (typeof target.auth_id === "string" && target.auth_id) {
    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(target.auth_id);
    if (authDeleteError) {
      console.error("El perfil fue eliminado, pero no se pudo eliminar su cuenta de autenticación:", authDeleteError);
      return jsonResponse({
        ok: false,
        removed: true,
        error: "El perfil fue eliminado y las ventas conservaron el nombre, pero no se pudo eliminar la cuenta de autenticación. Contacta al administrador.",
      }, 500);
    }
  }

  return jsonResponse({ ok: true });
});
