import { SectionTitle } from '@/components/ui';

/**
 * What Dictadapt is, under the empty library: for a first visit without an
 * account, and for search engines, which otherwise only find an empty list.
 */
export default function PresentationDictadapt() {
  return (
    <section className="mt-10 flex flex-col gap-4">
      <SectionTitle>La dictée à son rythme</SectionTitle>
      <p className="text-foreground">
        En classe, une dictée avance au même rythme pour tous. Avec Dictadapt, l&apos;élève dys
        écoute chaque petite partie autant de fois qu&apos;il en a besoin, puis il écrit.
      </p>
      <ol className="list-decimal pl-6 flex flex-col gap-2 text-foreground">
        <li>Photographiez la dictée : le texte est reconnu sur votre appareil.</li>
        <li>Vérifiez le texte et son découpage en petites parties.</li>
        <li>
          L&apos;élève écoute les parties une à une. Le bouton change de couleur une fois la partie
          écoutée, et le texte reste caché.
        </li>
      </ol>
      <p className="text-muted">
        Sans compte, la photo et le texte restent sur votre appareil. Après une première ouverture,
        Dictadapt fonctionne aussi sans connexion.
      </p>
    </section>
  );
}
