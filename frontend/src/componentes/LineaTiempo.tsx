import { Check } from "lucide-react";
import { PASOS } from "../estatus";

/** «Seguimiento de paquete»: dónde está mi caso y qué sigue. */
export function LineaTiempo({
  actual,
  pausa,
}: {
  actual: number;
  pausa?: boolean;
}) {
  return (
    <div>
      <ol
        className="grid grid-cols-6 gap-x-2"
        aria-label="Avance de tu propiedad"
      >
        {PASOS.map((p, i) => {
          const hecho = i < actual,
            ahora = i === actual;
          return (
            <li
              key={p.titulo}
              className="flex flex-col items-center text-center"
              aria-current={ahora ? "step" : undefined}
            >
              <span
                className={`grid size-8 place-items-center rounded-full text-sm font-bold ${hecho ? "bg-marca-700 text-white" : ahora ? (pausa ? "bg-amber-500 text-white" : "bg-marca-700 text-white ring-4 ring-marca-100") : "bg-slate-200 text-slate-500"}`}
              >
                {hecho ? <Check className="size-4" aria-hidden /> : i + 1}
              </span>
              <span
                className={`sr-only sm:not-sr-only sm:mt-1.5 sm:text-sm sm:leading-tight ${ahora ? "font-semibold text-texto" : "text-suave"}`}
              >
                {p.titulo}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-base font-semibold sm:hidden" aria-hidden>
        Paso {actual + 1} de {PASOS.length}: {PASOS[actual].titulo}
      </p>
    </div>
  );
}
