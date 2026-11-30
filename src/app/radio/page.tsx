import { permanentRedirect } from 'next/navigation';

/**
 * /radio: Legacy-Route, leitet auf die Startseite.
 *
 * Die alte Vollbild-Player-Seite ist seit 25.04.2026 entfernt; das Radio läuft
 * auf der Startseite und im Mini-Player. Der Kopf-Link RADIO zeigt auf „/",
 * also führt /radio seit der Sichtung 30.11.2026 (Fund 48) zum selben Ziel
 * statt auf den Sendeplan.
 *
 * 308 Permanent Redirect signalisiert Suchmaschinen, dass die URL umgezogen ist.
 */
export default function RadioRedirect() {
  permanentRedirect('/');
}
