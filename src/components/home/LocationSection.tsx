const MAPS_URL =
  "https://www.google.com/maps/search/?api=1&query=Talentos+Bronze+Salvador+BA";
const INSTAGRAM_URL = "https://www.instagram.com/talentos_bronzze/";
const WHATSAPP_URL = "https://wa.me/5571982699963";

export function LocationSection() {
  return (
    <section
      id="localizacao"
      className="bg-terra text-text-on-dark px-5 py-16 sm:py-24 border-t border-gold/30"
    >
      <div className="mx-auto max-w-5xl grid gap-10 lg:grid-cols-[1.1fr_0.9fr] items-center">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <span className="eyebrow text-gold">Localização e contato</span>
            <h2 className="font-display text-3xl sm:text-5xl font-semibold text-text-on-dark leading-[1.1]">
              Esperamos por você em Salvador
            </h2>
            <p className="text-sm sm:text-base text-text-on-dark/80 max-w-xl leading-relaxed">
              Atendimento com horário marcado para garantir privacidade, conforto e atenção exclusiva em cada sessão.
            </p>
          </div>

          <dl className="divide-y divide-text-on-dark/15 border-y border-text-on-dark/15 text-sm">
            <div className="py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-gold font-medium">Local</dt>
              <dd className="text-text-on-dark sm:text-right">
                Salvador, Bahia{" "}
                <span className="block text-xs text-text-on-dark/70">
                  Endereço completo enviado junto à confirmação
                </span>
              </dd>
            </div>

            <div className="py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-gold font-medium">Horário de atendimento</dt>
              <dd className="text-text-on-dark sm:text-right">
                Segunda a sábado, das 07h às 19h
                <span className="block text-xs text-text-on-dark/70">
                  Domingo fechado
                </span>
              </dd>
            </div>

            <div className="py-4 flex flex-col sm:flex-row sm:justify-between gap-1">
              <dt className="text-gold font-medium">WhatsApp</dt>
              <dd className="sm:text-right">
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-text-on-dark underline underline-offset-4 hover:text-gold transition-colors"
                >
                  (71) 98269-9963
                </a>
              </dd>
            </div>
          </dl>
        </div>

        {/* Cartão editorial de localização e Instagram */}
        <div className="rounded-[var(--radius-lg)] border border-gold/50 bg-wine/60 p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <span className="eyebrow text-gold">Acompanhe no Instagram</span>
            <h3 className="font-display text-3xl font-semibold text-text-on-dark">
              @talentos_bronzze
            </h3>
            <p className="text-sm text-text-on-dark/80 leading-relaxed">
              Veja resultados reais, dicas de cuidados pós-bronze e novidades do estúdio todos os dias.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-gold/80 px-5 text-sm font-semibold text-gold hover:bg-gold/15 transition-colors"
            >
              Seguir no Instagram
            </a>
            <a
              href={MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-text-on-dark/30 px-5 text-sm font-medium text-text-on-dark hover:border-gold hover:text-gold transition-colors"
            >
              Como chegar (Maps)
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
