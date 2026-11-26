'use client';

/**
 * Admin Track-Verwaltung
 *
 * Die Seite selbst bleibt eine Client-Component, weil Upload, SoundCloud-Formular
 * und die Tracks-Liste allesamt Interaktivitaet brauchen. Der teure Teil
 * (Pagination, Filter, Suche, Action-Menues) ist in AdminTracksList ausgelagert.
 *
 * Features:
 *   - MP3-Upload über TrackUploadDialog: Datei wählen, prüfen, dann speichern
 *   - SoundCloud-Track hinzufügen
 *   - Track-Liste mit Pagination, Genre-/Status-Filter und Suche
 *   - Drei-Punkte-Menue pro Track (Edit / Publish-Toggle / Archive)
 */

import { Suspense, useCallback, useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  ExternalLink,
  Loader2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GENRES } from '@/lib/constants';
import {
  AdminButton,
  AdminCard,
  AdminPageHeader,
  adminInputClass,
  adminSelectClass,
} from '@/components/admin/ui';
import AdminTracksList, {
  type AdminTrack,
} from '@/components/admin/tracks/AdminTracksList';
import EditTrackModal from '@/components/admin/tracks/EditTrackModal';
import TrackUploadDialog from '@/components/admin/tracks/TrackUploadDialog';

type UploadStatus = 'idle' | 'uploading' | 'creating' | 'success' | 'error';

export default function AdminTracksPage() {
  return (
    // Suspense-Grenze für useSearchParams (Next.js 16 Requirement)
    <Suspense fallback={<PageFallback />}>
      <AdminTracksPageInner />
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="animate-spin text-rasta-green" size={24} />
    </div>
  );
}

function AdminTracksPageInner() {
  // Reload-Token: wird hochgezaehlt, wenn die Liste sich aktualisieren soll
  // (nach Upload, nach Speichern im Edit-Modal, nach SoundCloud-Add).
  const [reloadToken, setReloadToken] = useState(0);
  const triggerReload = useCallback(() => setReloadToken((x) => x + 1), []);

  // Upload-Dialog: Genre und KI-Anteil sind dort Pflicht, gespeichert wird
  // erst nach dem Prüfschritt (vorher speicherte schon die Dateiauswahl).
  const [showUploadDialog, setShowUploadDialog] = useState(false);

  // SoundCloud-State
  const [showSoundcloudForm, setShowSoundcloudForm] = useState(false);
  const [scUrl, setScUrl] = useState('');
  const [scTitle, setScTitle] = useState('');
  const [scGenre, setScGenre] = useState('');
  const [scStatus, setScStatus] = useState<UploadStatus>('idle');
  const [scMessage, setScMessage] = useState('');

  // Edit-Modal-State
  const [editingTrack, setEditingTrack] = useState<AdminTrack | null>(null);

  // === SoundCloud-Track hinzufügen ===
  const handleSoundcloudAdd = useCallback(async () => {
    if (!scUrl.trim()) return;

    setScStatus('creating');
    setScMessage('Fetching SoundCloud metadata...');

    try {
      const res = await fetch('/api/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackType: 'SOUNDCLOUD',
          soundcloudUrl: scUrl.trim(),
          title: scTitle.trim() || undefined,
          genre: scGenre.trim() || undefined,
        }),
      });
      const json = await res.json();

      if (!json.success) {
        throw new Error(json.error || 'Error adding track');
      }

      setScStatus('success');
      setScMessage(`"${json.data.title}" added successfully!`);
      setScUrl('');
      setScTitle('');
      setScGenre('');
      setShowSoundcloudForm(false);
      triggerReload();

      setTimeout(() => {
        setScStatus('idle');
        setScMessage('');
      }, 3000);
    } catch (err) {
      setScStatus('error');
      setScMessage(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [scUrl, scTitle, scGenre, triggerReload]);

  // === Edit-Modal-Handler ===
  const handleStartEdit = useCallback((track: AdminTrack) => {
    setEditingTrack(track);
  }, []);

  const handleEditSaved = useCallback(() => {
    triggerReload();
  }, [triggerReload]);

  return (
    <div>
      <AdminPageHeader
        kickerTag="/T/"
        kicker="TRACK CONTROL"
        title="TRACKS"
        actions={
          <>
            <AdminButton size="sm" onClick={() => setShowUploadDialog(true)}>
              <Upload size={14} />
              Upload Track
            </AdminButton>
            <AdminButton
              variant="accent"
              size="sm"
              onClick={() => setShowSoundcloudForm(!showSoundcloudForm)}
            >
              <ExternalLink size={14} />
              SoundCloud
            </AdminButton>
          </>
        }
      />

      {/* Upload-Dialog */}
      {showUploadDialog && (
        <TrackUploadDialog
          onClose={() => setShowUploadDialog(false)}
          onSaved={triggerReload}
        />
      )}

      {/* SoundCloud-Formular */}
      {showSoundcloudForm && (
        <AdminCard framed frame="yellow" className="mb-6">
          <h3 className="font-heading font-semibold text-lg mb-3 text-rasta-yellow">
            Add SoundCloud Track
          </h3>
          <div className="space-y-3">
            <input
              value={scUrl}
              onChange={(e) => setScUrl(e.target.value)}
              placeholder="https://soundcloud.com/artist/track-name"
              className={cn(adminInputClass, 'w-full')}
            />
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                value={scTitle}
                onChange={(e) => setScTitle(e.target.value)}
                placeholder="Title (optional, fetched from SC)"
                className={cn(adminInputClass, 'flex-1')}
              />
              <select
                value={scGenre}
                onChange={(e) => setScGenre(e.target.value)}
                aria-label="SoundCloud track genre"
                className={cn(adminSelectClass, 'w-full sm:w-40')}
              >
                <option value="">Genre…</option>
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <AdminButton
                variant="accent"
                onClick={handleSoundcloudAdd}
                disabled={!scUrl.trim()}
                isLoading={scStatus === 'creating'}
              >
                {scStatus === 'creating' ? 'Adding...' : 'Add'}
              </AdminButton>
              <AdminButton
                variant="ghost"
                onClick={() => setShowSoundcloudForm(false)}
              >
                Cancel
              </AdminButton>
            </div>
          </div>
        </AdminCard>
      )}

      {/* SoundCloud-Status-Banner */}
      {scStatus !== 'idle' && (
        <div
          className={cn(
            'mb-6 p-4 rounded-lg flex items-center gap-3 text-sm',
            scStatus === 'success' &&
              'bg-rasta-green/10 border border-rasta-green/20 text-rasta-green',
            scStatus === 'error' &&
              'bg-rasta-red/10 border border-rasta-red/20 text-rasta-red',
            scStatus === 'creating' &&
              'bg-rasta-yellow/10 border border-rasta-yellow/20 text-rasta-yellow'
          )}
        >
          {scStatus === 'success' && <CheckCircle size={18} />}
          {scStatus === 'error' && <AlertCircle size={18} />}
          {scStatus === 'creating' && (
            <Loader2 size={18} className="animate-spin" />
          )}
          {scMessage}
        </div>
      )}

      {/* Track-Liste (mit Filtern, Pagination, Suche, Drei-Punkte-Menue) */}
      <AdminTracksList onEdit={handleStartEdit} reloadToken={reloadToken} />

      {/* Edit-Modal */}
      {editingTrack && (
        <EditTrackModal
          track={editingTrack}
          onClose={() => setEditingTrack(null)}
          onSaved={handleEditSaved}
        />
      )}
    </div>
  );
}
