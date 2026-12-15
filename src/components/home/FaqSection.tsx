"use client";

import { useState } from "react";
import { cn } from "@/lib/formatters";

const FAQ_ITEMS = [
  {
    question: "Qual a diferença entre bronze natural, máquina, turbo e intense?",
    answer:
      "O bronze natural é feito ao ar livre no sol; o bronze na máquina usa lâmpadas UV em cabine privativa. Já o bronze turbo combina sol completo com 20 minutos de máquina, e o bronze intense combina máquina completa com 20 minutos de sol. Você também pode incluir ou agendar avulso o banho de lua.",
  },
  {
    question: "Preciso criar conta ou senha para agendar?",
    answer:
      "Não. Você escolhe o serviço, o dia e o horário que preferir e informa apenas seu nome e WhatsApp. Ao finalizar, recebe um código da sua reserva para consultar quando precisar.",
  },
  {
    question: "O que devo levar no dia da sessão?",
    answer:
      "Traga roupas leves e confortáveis para vestir após o procedimento e venha com a pele limpa, sem hidratantes pesados ou perfumes. Se quiser, você pode usar seu biquíni preferido ou solicitar montagem com fita no estúdio.",
  },
  {
    question: "E se chover ou ficar nublado no dia do meu bronze natural?",
    answer:
      "Fique tranquila: nos procedimentos que dependem de sol, se o tempo virar em Salvador, nossa equipe avisa pelo WhatsApp e libera a remarcação sem nenhum custo ou penalidade.",
  },
  {
    question: "Por que existe intervalo mínimo entre sessões e ficha de cuidados?",
    answer:
      "Para proteger a saúde da sua pele, respeitamos um intervalo mínimo de 48 horas entre sessões de bronzeamento. Na primeira visita, você preenche uma ficha rápida de cuidados (fototipo, alergias e medicamentos) para adaptarmos tudo com segurança.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="duvidas"
      className="bg-cream text-ink px-5 py-16 sm:py-24 border-t border-gold/35"
    >
      <div className="mx-auto max-w-5xl grid gap-10 lg:grid-cols-[0.85fr_1.15fr] items-start">
        <div className="flex flex-col gap-3">
          <span className="eyebrow text-rust">Dúvidas rápidas</span>
          <h2 className="font-display text-3xl sm:text-5xl font-semibold text-wine leading-[1.1]">
            Tudo o que você precisa saber antes de vir
          </h2>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Respostas diretas para deixar seu agendamento e sua sessão ainda mais tranquilos.
          </p>
        </div>

        <div className="divide-y divide-sand border-y border-sand">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;

            return (
              <div key={item.question}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rust"
                >
                  <span className="font-display text-xl sm:text-2xl font-semibold text-wine group-hover:text-rust transition-colors leading-snug">
                    {item.question}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-sand text-lg font-medium text-wine transition-colors",
                      isOpen && "border-wine bg-wine text-gold"
                    )}
                  >
                    {isOpen ? "−" : "+"}
                  </span>
                </button>

                {isOpen && (
                  <div id={panelId} className="pb-5 pr-8">
                    <p className="text-sm sm:text-base text-muted leading-relaxed">
                      {item.answer}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
