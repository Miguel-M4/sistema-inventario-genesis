import { useState } from "react";

const videosAyuda = [
  { id: "14mVno2vjkI", titulo: "Módulo de reportes" },
  { id: "i5HqhZ9Ssno", titulo: "Módulo de inventario" },
  { id: "npRZl9ZNYBs", titulo: "Módulo de Dashboard" },
  { id: "q2ELysHQ8vs", titulo: "Módulo de herramientas y mobiliario" },
  { id: "sNhvpQCP5R0", titulo: "Uso del módulo de contraseña" },
  { id: "z3jMBUuewtA", titulo: "Módulo de movimientos / Kardex" },
];

export default function Ayuda() {
  const [videoActual, setVideoActual] = useState(0);
  const video = videosAyuda[videoActual];
  const manualUrl = `${import.meta.env.BASE_URL}manual-usuario-vendedor.pdf`;
  const esAndroid =
    typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

  const cambiarVideo = (direccion: number) => {
    setVideoActual((actual) =>
      (actual + direccion + videosAyuda.length) % videosAyuda.length
    );
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-5xl mx-auto px-3 py-4 sm:p-6">
        <header className="mb-6 sm:mb-8">
          <h1 className="font-display text-xl sm:text-2xl text-[var(--foreground)]">Centro de ayuda</h1>
          <p className="text-sm text-[var(--muted-foreground)] mt-1">
            Videos, guías y otros recursos para usar el sistema.
          </p>
        </header>

        <section className="border-t border-[var(--border)] py-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <h2 className="text-base font-semibold text-[var(--foreground)]">Videos de ayuda</h2>
            <span className="text-xs text-[var(--muted-foreground)]">Tutoriales y demostraciones</span>
          </div>
          <article className="border border-[var(--border)] rounded-md overflow-hidden bg-[var(--card)]">
            <div className="flex items-center justify-between gap-3 px-4 py-4 border-b border-[var(--border)]">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-[var(--foreground)]">
                  {video.titulo}
                </h3>
                <p className="text-xs text-[var(--muted-foreground)] mt-1">
                  Video {videoActual + 1} de {videosAyuda.length}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => cambiarVideo(-1)}
                  className="btn-secondary w-9 h-9 inline-flex items-center justify-center p-0"
                  aria-label="Video anterior"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => cambiarVideo(1)}
                  className="btn-secondary w-9 h-9 inline-flex items-center justify-center p-0"
                  aria-label="Video siguiente"
                >
                  →
                </button>
              </div>
            </div>
            <div className="relative">
              <iframe
                key={video.id}
                src={`https://www.youtube-nocookie.com/embed/${video.id}?rel=0`}
                title={video.titulo}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="block w-full aspect-video min-h-[280px] border-0 bg-black"
              />
            </div>
            <div className="flex items-center justify-center gap-2 px-4 py-3 border-t border-[var(--border)]">
              {videosAyuda.map((item, indice) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setVideoActual(indice)}
                  className={`h-2 rounded-full transition-all ${
                    indice === videoActual
                      ? "w-6 bg-[var(--primary)]"
                      : "w-2 bg-[var(--muted-foreground)]/40 hover:bg-[var(--muted-foreground)]"
                  }`}
                  aria-label={`Ver ${item.titulo}`}
                  aria-current={indice === videoActual ? "true" : undefined}
                />
              ))}
            </div>
          </article>
        </section>

        <section className="border-t border-[var(--border)] py-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <h2 className="text-base font-semibold text-[var(--foreground)]">Manuales de usuario</h2>
            <span className="text-xs text-[var(--muted-foreground)]">Documentación en PDF</span>
          </div>

          <article className="border border-[var(--border)] rounded-md overflow-hidden bg-[var(--card)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-4 border-b border-[var(--border)]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 shrink-0 flex items-center justify-center rounded-md bg-[var(--secondary)] text-red-500">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="w-5 h-5" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                    <path d="M14 2v6h6M8 13h8M8 17h5" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--foreground)] truncate">
                    Manual de Usuario - Vendedor
                  </h3>
                  <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                    Guía completa para operar el sistema
                  </p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <a
                  href={manualUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary inline-flex items-center justify-center px-3 py-2"
                >
                  Abrir
                </a>
                <a
                  href={manualUrl}
                  download="Manual de Usuario - Vendedor.pdf"
                  className="btn-primary inline-flex items-center justify-center px-3 py-2"
                >
                  Descargar
                </a>
              </div>
            </div>

            {esAndroid ? (
              <div className="flex min-h-56 flex-col items-center justify-center gap-2 bg-[var(--secondary)] px-6 text-center">
                <p className="text-sm font-medium text-[var(--foreground)]">
                  La vista previa del PDF no está disponible en algunos teléfonos Android.
                </p>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Usa los botones Abrir o Descargar para consultar el manual.
                </p>
              </div>
            ) : (
              <iframe
                src={manualUrl}
                title="Manual de Usuario - Vendedor"
                className="block w-full h-[70vh] min-h-[520px] bg-white"
              />
            )}
          </article>
        </section>
      </div>
    </div>
  );
}