import Image from "next/image";
import Link from "next/link";
import { ArchFrame, Button } from "@/components/ui";
import { ArchGallerySection } from "@/components/home/ArchGallerySection";
import { ExperienceSection } from "@/components/home/ExperienceSection";
import { EnvironmentScrollShowcase } from "@/components/home/EnvironmentScrollShowcase";
import { FaqSection } from "@/components/home/FaqSection";
import { LocationSection } from "@/components/home/LocationSection";

export default function HomePage() {
  return (
    <main className="flex-1 flex flex-col">
      {/* Topo creme acolhedor alinhado à identidade visual */}
      <section className="bg-cream text-ink pt-5 pb-16 sm:pb-24">
        {/* Barra superior em largura total: logo à esquerda e menu à direita */}
        <header className="w-full px-5 sm:px-10 lg:px-14 pb-4 border-b border-sand flex items-center justify-between gap-4">
          <Link href="/" className="eyebrow text-wine shrink-0">
            Talentos Bronze
          </Link>
          <nav className="ml-auto flex flex-wrap items-center justify-end gap-4 sm:gap-7 text-xs sm:text-sm font-medium text-wine/85">
            <a
              href="#nosso-espaco"
              className="hover:text-rust transition-colors"
            >
              Nosso espaço
            </a>
            <a
              href="#experiencia"
              className="hover:text-rust transition-colors"
            >
              Experiência
            </a>
            <a
              href="#duvidas"
              className="hover:text-rust transition-colors"
            >
              Dúvidas
            </a>
            <Link
              href="/agendar/minha-reserva"
              className="hover:text-rust transition-colors"
            >
              Minha reserva
            </Link>
          </nav>
        </header>

        <div className="mx-auto max-w-5xl px-5 pt-12 sm:pt-16">
          {/* Hero editorial */}
          <div className="grid gap-10 md:grid-cols-[1.2fr_0.8fr] items-center">
            <div className="flex flex-col gap-5">
              <span className="eyebrow text-rust">
                Um amor por bronzear · Salvador, BA
              </span>
              <h1 className="font-display text-4xl sm:text-6xl font-semibold leading-[1.08] text-wine">
                Seu brilho. Seu bronze. Sua beleza.
              </h1>
              <p className="text-sm sm:text-base text-muted max-w-xl leading-relaxed">
                Bronzeamento natural sob o sol e bronzeamento na máquina UV com horário marcado. Reserve online em poucos passos, com cuidado personalizado para a sua pele.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/agendar">
                  <Button variant="primary" size="lg">
                    Agendar horário
                  </Button>
                </Link>
                <Link href="/agendar/minha-reserva">
                  <Button variant="secondary" size="lg">
                    Acessar minha reserva
                  </Button>
                </Link>
              </div>

              <a
                href="#nosso-espaco"
                className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-rust hover:text-wine w-fit transition-colors"
              >
                <span className="h-px w-8 bg-gold" aria-hidden="true" />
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

      {/* Seção com animação de scroll revelando a imagem do ambiente — sempre logo após o Hero */}
      <EnvironmentScrollShowcase />

      {/* Seção 1: A experiência Talentos Bronze (sem preços e sem botões extras) */}
      <ExperienceSection />

      {/* Seção 2: Galeria em arcos (assinatura visual da marca) */}
      <ArchGallerySection />

      {/* Seção 4: Dúvidas rápidas (FAQ sanfona) */}
      <FaqSection />

      {/* Seção 5: Localização em Salvador + Instagram */}
      <LocationSection />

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
