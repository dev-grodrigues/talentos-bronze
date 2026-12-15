const PILLARS = [
  {
    title: "Sol ou máquina UV no seu horário",
    description:
      "Escolha entre bronze natural, máquina UV, turbo, intense ou banho de lua, selecionando o dia e o horário exato que melhor encaixam na sua rotina.",
  },
  {
    title: "Cuidado personalizado para cada pele",
    description:
      "Na primeira visita você preenche sua ficha de cuidados para respeitarmos o seu fototipo, alergias e tempo ideal de exposição com total segurança.",
  },
  {
    title: "Tranquilidade se o tempo virar",
    description:
      "Nos procedimentos feitos ao ar livre, se o dia amanhecer nublado ou chover em Salvador, nossa equipe avisa você e garante a remarcação sem nenhum custo.",
  },
];

export function ExperienceSection() {
  return (
    <section
      id="experiencia"
      className="bg-cream text-ink px-5 py-16 sm:py-24 border-t border-gold/35"
    >
      <div className="mx-auto max-w-5xl flex flex-col gap-12">
        <div className="max-w-2xl flex flex-col gap-3">
          <span className="eyebrow text-rust">A experiência Talentos Bronze</span>
          <h2 className="font-display text-3xl sm:text-5xl font-semibold text-wine leading-[1.1]">
            Pensado para o seu bem-estar, do agendamento ao resultado
          </h2>
          <p className="text-sm sm:text-base text-muted leading-relaxed">
            Unimos acolhimento, técnica e praticidade para você viver o seu momento de cuidado sem pressa e sem complicação.
          </p>
        </div>

        {/* Grade editorial com filetes dourados — limpa, sem excesso de botões */}
        <div className="grid gap-8 md:grid-cols-3 md:gap-10">
          {PILLARS.map((pillar) => (
            <article
              key={pillar.title}
              className="flex flex-col gap-3 border-t border-gold/70 pt-5"
            >
              <h3 className="font-display text-2xl sm:text-[1.75rem] font-semibold text-wine leading-snug">
                {pillar.title}
              </h3>
              <p className="text-sm text-muted leading-relaxed">
                {pillar.description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
