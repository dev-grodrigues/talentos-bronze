"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui";

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * Revelação gradual da imagem do ambiente orientada diretamente ao scroll:
 * começa oculta (opacity 0, desfoque suave e recorte) e vai aparecendo
 * gradativamente conforme o usuário rola a página para baixo.
 */
export function EnvironmentScrollShowcase() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let rafId = 0;

    const computeProgress = () => {
      rafId = 0;
      const el = sectionRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight || 800;

      // 0 quando o topo da seção entra pela borda inferior da janela
      // 1 quando o topo da seção chega próximo ao topo da janela (ou o rodapé da página termina)
      const startY = vh * 0.98;
      const endY = vh * 0.12;
      const raw = (startY - rect.top) / Math.max(1, startY - endY);

      // Se o usuário chegou ao fim real da página, garante 100% revelado
      const scrollBottom = window.scrollY + vh;
      const docHeight = document.documentElement.scrollHeight;
      const atPageBottom = docHeight - scrollBottom <= 8;

      setProgress(atPageBottom ? 1 : clamp01(raw));
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(computeProgress);
      }
    };

    computeProgress();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    document.addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener("scroll", scheduleUpdate);
      document.removeEventListener("scroll", scheduleUpdate, { capture: true });
      window.removeEventListener("resize", scheduleUpdate);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // Curva gradual suave para cada camada visual
  const imageOpacity = clamp01(progress * 1.15); // 0 -> 1 gradativamente
  const imageBlurPx = (1 - progress) * 12; // 12px -> 0px (ganha nitidez conforme rola)
  const imageScale = 1.16 - progress * 0.14; // 1.16 -> 1.02
  const imageShiftY = (1 - progress) * 36; // sobe suavemente revelando o ambiente
  const veilOpacity = 0.85 - progress * 0.45; // véu terracota vai abrindo conforme a imagem aparece
  const contentOpacity = clamp01((progress - 0.25) / 0.55); // texto entra logo após a imagem começar a surgir
  const contentShiftY = (1 - contentOpacity) * 32;

  return (
    <section
      ref={sectionRef}
      id="nosso-espaco"
      className="relative min-h-[85vh] sm:min-h-[92vh] w-full overflow-hidden bg-terra border-t border-gold/40 flex items-end"
    >
      {/* Imagem do ambiente surgindo gradativamente conforme o scroll */}
      <div
        className="absolute inset-0"
        style={{
          opacity: imageOpacity,
          filter: imageBlurPx > 0.2 ? `blur(${imageBlurPx.toFixed(1)}px)` : "none",
          transform: `translate3d(0, ${imageShiftY.toFixed(1)}px, 0) scale(${imageScale.toFixed(3)})`,
          willChange: "opacity, transform, filter",
        }}
      >
        <Image
          src="/images/ambiente-estudio.jpg"
          alt="Ambiente ensolarado do estúdio Talentos Bronze em Salvador com espreguiçadeiras creme, paredes terracota e plantas tropicais"
          fill
          sizes="100vw"
          className="object-cover"
        />
      </div>

      {/* Véu terracota/vinho que clareia gradualmente ao revelar o ambiente */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          opacity: veilOpacity,
          background:
            "linear-gradient(180deg, rgba(142,53,30,0.75) 0%, rgba(109,36,23,0.35) 45%, rgba(36,20,15,0.88) 100%)",
          willChange: "opacity",
        }}
      />

      {/* Conteúdo editorial sobre o ambiente */}
      <div className="relative z-10 w-full mx-auto max-w-5xl px-5 py-16 sm:py-24">
        <div
          className="max-w-2xl flex flex-col gap-4"
          style={{
            opacity: contentOpacity,
            transform: `translate3d(0, ${contentShiftY.toFixed(1)}px, 0)`,
            willChange: "transform, opacity",
          }}
        >
          <span className="eyebrow text-gold">Nosso espaço em Salvador</span>
          <h2 className="font-display text-4xl sm:text-5xl font-semibold text-text-on-dark leading-[1.1] drop-shadow-sm">
            Um ambiente pensado para o seu momento de cuidado
          </h2>
          <p className="text-sm sm:text-base text-text-on-dark/90 max-w-xl leading-relaxed">
            Do sol da manhã no nosso terraço às sessões com horário marcado na máquina UV, cada detalhe foi preparado para acolher você com tranquilidade e conforto.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/agendar">
              <Button variant="primary" size="lg">
                Agendar horário
              </Button>
            </Link>
            <Link href="/agendar/minha-reserva">
              <Button variant="outline-light" size="lg">
                Acessar minha reserva
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
