import Image from "next/image";
import Link from "next/link";
import { ArchFrame, Button } from "@/components/ui";
import { EnvironmentScrollShowcase } from "@/components/home/EnvironmentScrollShowcase";

export default function HomePage() {
  return (
    <main className="flex-1 flex flex-col">
      {/* Topo terracota de apresentação alinhado à identidade visual */}
      <section className="bg-terra text-text-on-dark px-5 pt-6 pb-16 sm:pb-24">
        <div className="mx-auto max-w-5xl flex flex-col gap-12 sm:gap-16">
          {/* Barra superior limpa */}
          <header className="flex items-center justify-between gap-4 border-b border-text-on-dark/15 pb-4">
            <span className="eyebrow text-gold">Talentos Bronze</span>
            <nav className="flex items-center gap-5 text-xs sm:text-sm font-medium text-text-on-dark/85">
              <a
                href="#nosso-espaco"
                className="hover:text-gold transition-colors"
              >
                Nosso espaço
              </a>
              <Link
                href="/agendar/minha-reserva"
                className="hover:text-gold transition-colors"
              >
                Minha reserva
              </Link>
            </nav>
          </header>

          {/* Hero editorial */}
          <div className="grid gap-10 md:grid-cols-[1.2fr_0.8fr] items-center">
            <div className="flex flex-col gap-5">
              <span className="eyebrow text-gold">
                Um amor por bronzear · Salvador, BA
              </span>
              <h1 className="font-display text-4xl sm:text-6xl font-semibold leading-[1.08] text-text-on-dark">
                Seu brilho. Seu bronze. Sua beleza.
              </h1>
              <p className="text-sm sm:text-base text-text-on-dark/85 max-w-xl leading-relaxed">
                Bronzeamento natural sob o sol da manhã e bronzeamento na máquina UV com horário marcado. Reserve online em poucos passos, com cuidado personalizado para a sua pele.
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

              <a
                href="#nosso-espaco"
                className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-gold/90 hover:text-gold w-fit"
              >
                <span className="h-px w-8 bg-gold/70" aria-hidden="true" />
                Role para conhecer o ambiente do estúdio
              </a>
            </div>

            <div className="mx-auto w-60 sm:w-72">
              <ArchFrame className="aspect-[3/4]">
                <div className="relative h-full w-full">
                  <Image
                    src="/images/detalhe-estudio.jpg"
                    alt="Detalhe ensolarado do estúdio Talentos Bronze com parede terracota, óleos bronzeadores e toalha areia"
                    fill
                    priority
                    sizes="(max-width: 640px) 240px, 288px"
                    className="object-cover"
                  />
                </div>
              </ArchFrame>
            </div>
          </div>
        </div>
      </section>

      {/* Seção clara com animação de scroll revelando a imagem do ambiente */}
      <EnvironmentScrollShowcase />

      {/* Rodapé acolhedor */}
      <footer className="bg-wine text-text-on-dark/85 px-5 py-8 border-t border-gold/25">
        <div className="mx-auto max-w-5xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs sm:text-sm">
          <div>
            <span className="font-display text-xl font-semibold text-text-on-dark block">
              Talentos Bronze
            </span>
            <span className="text-text-on-dark/70">
              Salvador, Bahia · @talentos_bronzze
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a
              href="https://wa.me/5571982699963"
              target="_blank"
              rel="noopener noreferrer"
              className="text-gold hover:underline underline-offset-4"
            >
              WhatsApp (71) 98269-9963
            </a>
            <Link href="/agendar" className="hover:text-gold transition-colors">
              Agendar
            </Link>
            <Link href="/agendar/minha-reserva" className="hover:text-gold transition-colors">
              Minha reserva
            </Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
