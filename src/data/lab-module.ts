/**
 * Lab-Module unter /learn — die Übersicht rendert je Eintrag eine Karte.
 *
 * Ein weiteres Modul ist ein Eintrag hier plus seine Texte unter
 * learn.modules.<slug> (name, line, more) in allen Sprachdateien; kein
 * Umbau der Seite. Externe Module (eigene Subdomain) öffnen im selben Tab,
 * damit der Weg zurück über den Browser bleibt.
 */

export type LabAkzent = 'green' | 'yellow' | 'red';

export interface LabModul {
  /** Schlüssel für die Texte unter learn.modules.<slug> */
  slug: string;
  href: string;
  /** true für eigene Subdomains (normaler Link statt Next-Navigation) */
  extern: boolean;
  /** Bild der Karte unter public/, 16:9 */
  bild: string;
  akzent: LabAkzent;
}

export const LAB_MODULE: LabModul[] = [
  {
    slug: 'synth',
    href: '/learn/synthesizer',
    extern: false,
    bild: '/images/lab/synth-lab.png',
    akzent: 'green',
  },
  {
    slug: 'dj',
    href: 'https://dj.kaboomkartell.com',
    extern: true,
    bild: '/images/lab/dj-pult.jpg',
    akzent: 'yellow',
  },
];
