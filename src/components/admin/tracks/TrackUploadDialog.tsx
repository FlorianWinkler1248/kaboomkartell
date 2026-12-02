'use client';

/**
 * Upload-Dialog für MP3-Tracks (Tracks-Seite und Boomy Pool).
 *
 * Der Ablauf hat zwei getrennte Schritte:
 *   1. Datei wählen. Dabei wird nichts hochgeladen und nichts gespeichert;
 *      Titel und Genre werden nur aus dem Dateinamen vorbelegt.
 *   2. Angaben prüfen, anhören, dann ausdrücklich speichern.
 *
 * Vorher löste schon die Dateiauswahl das Speichern aus, und jeder falsche
 * Titel oder jedes falsche Genre musste nachträglich korrigiert werden.
 */

import { useEffect, useRef, useState } from 'react';
import { FileAudio, ImageIcon, Save, Upload, X } from 'lucide-react';
import { cn, formatFileSize, formatTime } from '@/lib/utils';
import {
  AI_DISCLOSURE,
  AI_DISCLOSURE_SHORT,
  APP_CONFIG,
  GENRES,
} from '@/lib/constants';
import { guessTrackFromFileName } from '@/lib/track-file-name';
import { AdminButton, adminInputClass } from '@/components/admin/ui';
import { useToast } from '@/components/providers/ToastProvider';

interface TrackUploadDialogProps {
  /** Überschrift des Dialogs. */
  heading?: string;
  /** Vorbelegter KI-Anteil; leer heißt: der Mensch muss wählen. */
  defaultAi?: string;
  /** Feld für den Cover-Prompt-Hinweis zeigen (Boomy Pool). */
  showCoverPrompt?: boolean;
  onClose: () => void;
  /** Nach jedem gespeicherten Track, auch bei "Save & add next". */
  onSaved: () => void;
}

interface ArtistProfileOption {
  id: string;
  name: string;
}

const AI_HINT: Record<string, string> = {
  [AI_DISCLOSURE.AI_GENERATED]: 'Boomy',
  [AI_DISCLOSURE.AI_ASSISTED]: 'You feat. Boomy',
  [AI_DISCLOSURE.HUMAN]: 'You',
};

const labelClass =
  'block text-xs font-semibold text-secondary uppercase tracking-wider mb-1.5';

function choiceClass(active: boolean) {
  return cn(
    'px-3 py-2 text-sm font-semibold rounded-lg border transition-colors cursor-pointer disabled:opacity-50',
    active
      ? 'border-violet-500 bg-violet-500/20 text-violet-300'
      : 'border-border bg-kbk-dark-800 text-muted hover:border-violet-500/40'
  );
}

export default function TrackUploadDialog({
  heading = 'Upload Track',
  defaultAi = '',
  showCoverPrompt = false,
  onClose,
  onSaved,
}: TrackUploadDialogProps) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [dragOver, setDragOver] = useState(false);

  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [genreGuessed, setGenreGuessed] = useState(false);
  const [aiDisclosure, setAiDisclosure] = useState(defaultAi);
  const [bpm, setBpm] = useState('');
  const [coverPrompt, setCoverPrompt] = useState('');
  const [description, setDescription] = useState('');

  // Track eines externen Künstlers (ADR-041, E-4): Profil, eigenes Cover,
  // Erscheinungsdatum. Leer heißt: KBK-eigener Track wie bisher.
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [profiles, setProfiles] = useState<ArtistProfileOption[]>([]);
  const [profileId, setProfileId] = useState('');
  const [releasedAt, setReleasedAt] = useState('');
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const profileName = profiles.find((p) => p.id === profileId)?.name ?? '';

  useEffect(() => {
    let alive = true;
    fetch('/api/admin/artist-profiles')
      .then((r) => r.json())
      .then((json) => {
        const list = json?.data?.profiles ?? json?.data ?? [];
        if (alive && Array.isArray(list)) {
          setProfiles(
            list.map((p: ArtistProfileOption) => ({ id: p.id, name: p.name }))
          );
        }
      })
      .catch(() => {
        // Ohne Profile bleibt die Auswahl unsichtbar; der Upload geht weiter.
      });
    return () => {
      alive = false;
    };
  }, []);

  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Vorhör-URL wieder freigeben, sobald die Datei wechselt oder der Dialog geht.
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // ESC schließt nur, solange nichts gespeichert wird.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose, saving]);

  // Schritt 1: Datei annehmen. Kein Netzwerk, nur Vorbelegung.
  const takeFile = (next: File) => {
    const isMp3 =
      next.name.toLowerCase().endsWith('.mp3') ||
      (APP_CONFIG.allowedAudioTypes as readonly string[]).includes(next.type);
    if (!isMp3) {
      setError('Only MP3 files are supported.');
      return;
    }
    if (next.size > APP_CONFIG.maxFileSize) {
      setError(
        `File too large. Maximum: ${APP_CONFIG.maxFileSize / 1024 / 1024} MB.`
      );
      return;
    }

    const guess = guessTrackFromFileName(next.name);
    setError(null);
    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
    setDuration(0);
    setTitle(guess.title);
    // Ein erkanntes Genre gewinnt; sonst bleibt die letzte Wahl stehen
    // (mehrere Uploads desselben Genres hintereinander).
    if (guess.genre) setGenre(guess.genre);
    setGenreGuessed(Boolean(guess.genre));
  };

  const clearFile = () => {
    setFile(null);
    setPreviewUrl(null);
    setDuration(0);
    setTitle('');
    setGenreGuessed(false);
    setError(null);
  };

  const bpmValue = bpm.trim() ? Number(bpm) : null;
  const bpmValid =
    bpmValue === null ||
    (Number.isInteger(bpmValue) && bpmValue >= 1 && bpmValue <= 999);

  const missing = !file
    ? 'Choose an MP3 file'
    : !title.trim()
      ? 'Title required'
      : !genre
        ? 'Choose a genre'
        : !aiDisclosure
          ? 'Choose AI content'
          : !bpmValid
            ? 'BPM must be a whole number between 1 and 999'
            : releasedAt && releasedAt > today
              ? 'Release date cannot be in the future'
              : null;

  // Schritt 2: erst hier wird hochgeladen und der Track angelegt.
  const save = async (addNext: boolean) => {
    if (!file || missing) return;
    setSaving(true);
    setError(null);

    try {
      setProgress('Uploading file...');
      const formData = new FormData();
      formData.append('file', file);
      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadJson.success) {
        throw new Error(uploadJson.error || 'Upload failed');
      }

      // Eigenes Cover des Künstlers zuerst hochladen.
      let coverPath: string | undefined;
      if (profileId && coverFile) {
        setProgress('Uploading cover...');
        const coverData = new FormData();
        coverData.append('file', coverFile);
        const coverRes = await fetch('/api/upload', {
          method: 'POST',
          body: coverData,
        });
        const coverJson = await coverRes.json();
        if (!coverJson.success) {
          throw new Error(coverJson.error || 'Cover upload failed');
        }
        coverPath = coverJson.data.filePath;
      }

      setProgress('Creating track and cover...');
      // Cover-Prompt-Hinweis wandert vorerst in die Beschreibung, bis kbk-mcp
      // die Cover-Bridge nutzt.
      const fullDescription = [
        description.trim(),
        coverPrompt.trim() ? `[cover-prompt: ${coverPrompt.trim()}]` : '',
      ]
        .filter(Boolean)
        .join(' ');

      const savedTitle = title.trim();
      const trackRes = await fetch('/api/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: savedTitle,
          trackType: 'LOCAL',
          genre,
          aiDisclosure,
          aiSource: aiDisclosure === AI_DISCLOSURE.HUMAN ? null : 'suno',
          // Künstler setzt der Server: Boomy-only gehört Boomy, Hybrid trägt
          // Boomy als Feature, Human läuft auf den Hochladenden.
          fileName: uploadJson.data.fileName,
          filePath: uploadJson.data.filePath,
          fileSize: uploadJson.data.fileSize,
          // Nur Rückfall; der Server liest die Dauer aus der MP3 selbst.
          duration,
          bpm: bpmValue ?? undefined,
          description: fullDescription || undefined,
          artistProfileId: profileId || undefined,
          coverPath,
          releasedAt: releasedAt || undefined,
        }),
      });
      const trackJson = await trackRes.json();
      if (!trackJson.success) {
        throw new Error(trackJson.error || 'Track creation failed');
      }

      toast({
        type: 'success',
        message: `"${savedTitle}" saved · ${genre} · ${AI_DISCLOSURE_SHORT[aiDisclosure]}`,
      });
      onSaved();

      if (addNext) {
        // Genre und KI-Anteil bleiben stehen, der Rest wird leer.
        clearFile();
        setBpm('');
        setCoverPrompt('');
        setDescription('');
        setCoverFile(null);
        setReleasedAt('');
      } else {
        onClose();
      }
    } catch (err) {
      // Fehler doppelt sichtbar: im Dialog und als Toast. Die Eingaben bleiben.
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      toast({ type: 'error', message });
    } finally {
      setSaving(false);
      setProgress('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-track-title"
    >
      <div className="w-full max-w-lg max-h-[calc(100vh-2rem)] flex flex-col rounded-xl kbk-obsidian framed shadow-2xl">
        {/* Kopf */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2
            id="upload-track-title"
            className="font-heading font-semibold text-lg"
          >
            {heading}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1 rounded text-muted hover:text-foreground hover:bg-elevated transition-colors cursor-pointer disabled:opacity-50"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp3,audio/mpeg"
            className="hidden"
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (next) takeFile(next);
              e.target.value = '';
            }}
          />

          {!file ? (
            /* Schritt 1: Datei wählen oder hineinziehen */
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const next = e.dataTransfer.files?.[0];
                if (next) takeFile(next);
              }}
              className={cn(
                'w-full flex flex-col items-center gap-2 px-4 py-10 rounded-lg border-2 border-dashed transition-colors cursor-pointer',
                dragOver
                  ? 'border-violet-500 bg-violet-500/10 text-violet-300'
                  : 'border-border text-muted hover:border-violet-500/40'
              )}
            >
              <Upload size={24} />
              <span className="text-sm font-semibold">
                Choose an MP3 or drop it here
              </span>
              <span className="text-xs">
                Nothing is saved until you press Save.
              </span>
            </button>
          ) : (
            <>
              {/* Gewählte Datei mit Vorhören */}
              <div className="rounded-lg border border-border bg-kbk-dark-800/60 p-3 space-y-2">
                <div className="flex items-center gap-3">
                  <FileAudio size={18} className="shrink-0 text-violet-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{file.name}</p>
                    <p className="text-xs text-muted tabular-nums">
                      {formatFileSize(file.size)}
                      {duration > 0 && ` · ${formatTime(duration)}`}
                    </p>
                  </div>
                  <AdminButton
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={saving}
                  >
                    Change file
                  </AdminButton>
                </div>
                {previewUrl && (
                  <audio
                    controls
                    preload="metadata"
                    src={previewUrl}
                    className="w-full h-9"
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d)) setDuration(d);
                    }}
                  />
                )}
              </div>

              <div>
                <label htmlFor="upload-title" className={labelClass}>
                  Title
                </label>
                <input
                  id="upload-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={saving}
                  autoFocus
                  className={cn(adminInputClass, 'w-full')}
                />
              </div>

              <div>
                <span className={labelClass}>
                  Genre
                  {genreGuessed && (
                    <span className="ml-2 normal-case tracking-normal font-normal text-muted">
                      taken from the file name
                    </span>
                  )}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {GENRES.map((g) => (
                    <button
                      key={g}
                      type="button"
                      disabled={saving}
                      aria-pressed={genre === g}
                      onClick={() => {
                        setGenre(g);
                        setGenreGuessed(false);
                      }}
                      className={choiceClass(genre === g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className={labelClass}>AI Content</span>
                <div className="grid grid-cols-3 gap-2">
                  {Object.values(AI_DISCLOSURE).map((ai) => (
                    <button
                      key={ai}
                      type="button"
                      disabled={saving}
                      aria-pressed={aiDisclosure === ai}
                      onClick={() => setAiDisclosure(ai)}
                      className={choiceClass(aiDisclosure === ai)}
                    >
                      {AI_DISCLOSURE_SHORT[ai]}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-muted mt-1">
                  {profileId
                    ? 'External artist: the track runs under the profile name, without Boomy.'
                    : 'AI = Boomy alone, released by Boomy automatically. Hybrid = "4Flow feat. Boomy". Human = no AI.'}
                </p>
              </div>

              <div className="flex gap-3">
                {profiles.length > 0 && (
                  <div className="flex-1 min-w-0">
                    <label htmlFor="upload-profile" className={labelClass}>
                      Artist
                    </label>
                    <select
                      id="upload-profile"
                      value={profileId}
                      onChange={(e) => setProfileId(e.target.value)}
                      disabled={saving}
                      className={cn(adminInputClass, 'w-full')}
                    >
                      <option value="">KBK (you / Boomy)</option>
                      {profiles.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="w-40 shrink-0">
                  <label htmlFor="upload-released" className={labelClass}>
                    Released
                  </label>
                  <input
                    id="upload-released"
                    type="date"
                    max={today}
                    value={releasedAt}
                    onChange={(e) => setReleasedAt(e.target.value)}
                    disabled={saving}
                    className={cn(adminInputClass, 'w-full')}
                  />
                </div>
              </div>
              <p className="text-[10px] text-muted -mt-2">
                Release date sets the year pool. Empty = released on KBK.
              </p>

              {profileId && (
                <div>
                  <span className={labelClass}>Artist cover</span>
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const next = e.target.files?.[0];
                      if (next) setCoverFile(next);
                      e.target.value = '';
                    }}
                  />
                  <div className="flex items-center gap-3">
                    <AdminButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => coverInputRef.current?.click()}
                      disabled={saving}
                    >
                      <ImageIcon size={14} />
                      {coverFile ? 'Change image' : 'Choose image'}
                    </AdminButton>
                    <span className="min-w-0 truncate text-xs text-muted">
                      {coverFile
                        ? coverFile.name
                        : 'None chosen: KBK generates a sprite cover.'}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex gap-3">
                <div className="w-24 shrink-0">
                  <label htmlFor="upload-bpm" className={labelClass}>
                    BPM
                  </label>
                  <input
                    id="upload-bpm"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={999}
                    value={bpm}
                    onChange={(e) => setBpm(e.target.value)}
                    disabled={saving}
                    placeholder="optional"
                    className={cn(adminInputClass, 'w-full')}
                  />
                </div>
                {showCoverPrompt && (
                  <div className="flex-1 min-w-0">
                    <label htmlFor="upload-cover" className={labelClass}>
                      Cover prompt hint
                    </label>
                    <input
                      id="upload-cover"
                      value={coverPrompt}
                      onChange={(e) => setCoverPrompt(e.target.value)}
                      disabled={saving}
                      placeholder="optional, e.g. neon city, foggy night"
                      className={cn(adminInputClass, 'w-full')}
                    />
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="upload-description" className={labelClass}>
                  Description
                </label>
                <textarea
                  id="upload-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={saving}
                  placeholder="optional"
                  rows={2}
                  className={cn(adminInputClass, 'w-full resize-none')}
                />
              </div>

              {/* Was gleich gespeichert wird, in einer Zeile */}
              <div className="rounded-lg border border-violet-400/20 bg-violet-400/10 px-3 py-2 text-xs text-violet-300">
                {missing ? (
                  missing
                ) : (
                  <>
                    Saves as <strong>{title.trim()}</strong> ·{' '}
                    {profileName || AI_HINT[aiDisclosure]} · {genre} pool
                    {releasedAt ? ` and ${genre} ${releasedAt.slice(0, 4)}` : ''} ·
                    not public yet
                  </>
                )}
              </div>
            </>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-rasta-red/10 border border-rasta-red/20 text-rasta-red text-xs">
              {error}
            </div>
          )}
        </div>

        {/* Fuß */}
        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-4 border-t border-border">
          {saving && (
            <span className="mr-auto text-xs text-muted">{progress}</span>
          )}
          <AdminButton
            type="button"
            variant="ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </AdminButton>
          <AdminButton
            type="button"
            variant="secondary"
            onClick={() => save(true)}
            disabled={Boolean(missing) || saving}
          >
            Save & add next
          </AdminButton>
          <AdminButton
            type="button"
            variant="primary"
            onClick={() => save(false)}
            disabled={Boolean(missing)}
            isLoading={saving}
          >
            {!saving && <Save size={14} />}
            Save
          </AdminButton>
        </div>
      </div>
    </div>
  );
}
