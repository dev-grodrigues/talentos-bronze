import type { BookingMode, PublicService } from "./types";

type ServiceLike = Pick<
  PublicService,
  "id" | "type" | "isAddon" | "allowStandalone" | "sunMinutes" | "machineMinutes" | "extraMinutes" | "name"
>;

export interface ResolvedSelection<S extends ServiceLike = ServiceLike> {
  main: S | null; // serviço principal (sol, máquina ou combinado)
  addons: S[]; // adicionais somados
  standalone: S | null; // adicional agendado sozinho (banho de lua avulso)
  mode: BookingMode;
  sunMinutes: number;
  machineMinutes: number;
  extraMinutes: number;
  /** Duração total do atendimento */
  totalMinutes: number;
}

/**
 * Regras de composição (regra de negócio 5):
 *  - no máximo 1 serviço principal;
 *  - adicionais podem ser somados ao principal;
 *  - sem principal, exatamente 1 adicional que permita agendamento avulso.
 */
export function resolveSelection<S extends ServiceLike>(
  services: S[]
): ResolvedSelection<S> | { error: string } {
  if (services.length === 0) return { error: "Escolha um serviço." };
  const ids = new Set(services.map((s) => s.id));
  if (ids.size !== services.length) return { error: "Serviço repetido na seleção." };

  const mains = services.filter((s) => s.type !== "ADDON" && !s.isAddon);
  const addons = services.filter((s) => s.type === "ADDON" || s.isAddon);

  if (mains.length > 1) return { error: "Escolha apenas um tipo de bronzeamento por agendamento." };

  if (mains.length === 0) {
    if (addons.length !== 1) return { error: "Escolha um serviço principal ou um adicional avulso." };
    const only = addons[0];
    if (!only.allowStandalone) return { error: `${only.name} só pode ser somado a outro serviço.` };
    return {
      main: null,
      addons: [],
      standalone: only,
      mode: "FREE",
      sunMinutes: 0,
      machineMinutes: 0,
      extraMinutes: only.extraMinutes,
      totalMinutes: Math.max(only.extraMinutes, 15),
    };
  }

  const main = mains[0];
  const sunMinutes = main.sunMinutes;
  const machineMinutes = main.machineMinutes;
  const extraMinutes = main.extraMinutes + addons.reduce((sum, a) => sum + a.extraMinutes, 0);

  let mode: BookingMode;
  if (sunMinutes > 0 && machineMinutes > 0) mode = "COMBO";
  else if (sunMinutes > 0) mode = "SUN";
  else mode = "MACHINE";

  return {
    main,
    addons,
    standalone: null,
    mode,
    sunMinutes,
    machineMinutes,
    extraMinutes,
    totalMinutes: sunMinutes + machineMinutes + extraMinutes,
  };
}
