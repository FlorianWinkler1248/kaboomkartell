import { describe, expect, it } from 'vitest';
import { guessTrackFromFileName } from '@/lib/track-file-name';

describe('guessTrackFromFileName', () => {
  it('liest das Genre aus der Klammer und nimmt sie aus dem Titel', () => {
    expect(guessTrackFromFileName('Come Closer (Tekno).mp3')).toEqual({
      title: 'Come Closer',
      genre: 'Tekno',
    });
  });

  it('erkennt den Altnamen Hardtek als Tekno', () => {
    expect(guessTrackFromFileName('Come Closer (Hardtek).mp3')).toEqual({
      title: 'Come Closer',
      genre: 'Tekno',
    });
  });

  it('erkennt Brazilian Phonk vor Phonk', () => {
    expect(guessTrackFromFileName('Favela Run [brazilian phonk].mp3')).toEqual({
      title: 'Favela Run',
      genre: 'Brazilian Phonk',
    });
  });

  it('erkennt das Genre auch mit Unterstrichen im Dateinamen', () => {
    expect(guessTrackFromFileName('Favela_Run_(Brazilian_Phonk).mp3')).toEqual({
      title: 'Favela Run',
      genre: 'Brazilian Phonk',
    });
  });

  it('lässt den Titel ohne Genre-Klammer unberührt', () => {
    expect(guessTrackFromFileName('4Flow_-_Arabtek.mp3')).toEqual({
      title: '4Flow - Arabtek',
      genre: null,
    });
  });

  it('nimmt ein Genre-Wort ohne Klammer nicht als Genre', () => {
    expect(guessTrackFromFileName('Phonk Is Dead.mp3')).toEqual({
      title: 'Phonk Is Dead',
      genre: null,
    });
  });

  it('behält den Namen, wenn nur die Klammer dasteht', () => {
    expect(guessTrackFromFileName('(Tekno).mp3')).toEqual({
      title: '(Tekno)',
      genre: 'Tekno',
    });
  });
});
