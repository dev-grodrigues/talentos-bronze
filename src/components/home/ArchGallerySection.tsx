import Image from "next/image";
import { ArchFrame } from "@/components/ui";

const GALLERY_ITEMS = [
  {
    src: "/images/galeria-preparacao.jpg",
    alt: "Ritual de preparação com óleos bronzeadores em frascos âmbar e toalha areia",
    title: "Preparação da pele",
    caption: "Hidratação, atenção ao seu fototipo e produtos escolhidos para um bronze uniforme.",
    elevate: false,
  },
  {
    src: "/images/galeria-solario.jpg",
    alt: "Espreguiçadeira creme sob arco terracota no solário ao ar livre em Salvador",
    title: "Solário ao ar livre",
    caption: "Conforto e luz natural em um espaço reservado para o seu bronze natural.",
    elevate: true,
  },
  {
    src: "/images/galeria-cabine.jpg",
    alt: "Sala privativa acolhedora com cabine de bronzeamento UV e espelho em arco dourado",
    title: "Cabine UV privativa",
    caption: "Horário marcado, privacidade e controle preciso para qualquer previsão do tempo.",
    elevate: false,
  },
];

export function ArchGallerySection() {
  return (
    <section
      id="galeria"
      className="bg-terra text-text-on-dark px-5 py-16 sm:py-24 border-t border-gold/30"
    >
      <div className="mx-auto max-w-5xl flex flex-col gap-12 sm:gap-16">
        <div className="max-w-2xl flex flex-col gap-3">
          <span className="eyebrow text-gold">Detalhes do estúdio</span>
          <h2 className="font-display text-3xl sm:text-5xl font-semibold text-text-on-dark leading-[1.1]">
            Cada etapa do seu bronze em harmonia
          </h2>
          <p className="text-sm sm:text-base text-text-on-dark/80 leading-relaxed">
            Do preparo cuidadoso ao descanso no solário ou na cabine UV, tudo foi desenhado para você se sentir acolhida.
          </p>
        </div>

        <div className="grid gap-10 sm:grid-cols-3 sm:gap-7 lg:gap-9 items-start">
          {GALLERY_ITEMS.map((item) => (
            <figure
              key={item.title}
              className={`flex flex-col gap-4 ${item.elevate ? "sm:-mt-6" : ""}`}
            >
              <ArchFrame className="aspect-[3/4] w-full max-w-xs mx-auto sm:max-w-none">
                <div className="relative h-full w-full">
                  <Image
                    src={item.src}
                    alt={item.alt}
                    fill
                    sizes="(max-width: 640px) 320px, 33vw"
                    className="object-cover"
                  />
                </div>
              </ArchFrame>

              <figcaption className="flex flex-col gap-1 text-center sm:text-left px-1">
                <h3 className="font-display text-2xl font-semibold text-text-on-dark">
                  {item.title}
                </h3>
                <p className="text-xs sm:text-sm text-text-on-dark/75 leading-relaxed">
                  {item.caption}
                </p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
