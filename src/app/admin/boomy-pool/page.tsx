'use client';

/**
 * Boomy Pool — Admin-Seite
 *
 * Verwaltung der SUNO-Track-Release-Queue für den KI-Resident "Boomy".
 * - Wartende Boomy-Tracks anzeigen (isPublic=false)
 * - SUNO-Songs hochladen: erst Datei wählen und Angaben prüfen, dann speichern
 *   (TrackUploadDialog → Track im Genre-Pool, isPublic=false)
 * - Wartende Tracks bearbeiten oder aus dem Pool nehmen (archivieren)
 * - Manuell veröffentlichen ("Publish Now" → isPublic=true)
 * - Auto-Publish auslösen (POST /api/boomy/auto-publish)
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Bot,
  Upload,
  Music2,
  Eye,
  Loader2,
  AlertCircle,
  Zap,
  Clock,
  Pencil,
  Trash2,
} from 'lucide-react';
import { cn, formatTime, formatFileSize } from '@/lib/utils';
import { formatArtistDisplay } from '@/lib/track-display';
import BoomyPoolStatus from '@/components/admin/BoomyPoolStatus';
import { AI_DISCLOSURE } from '@/lib/constants';
import TrackUploadDialog from '@/components/admin/tracks/TrackUploadDialog';
import EditTrackModal from '@/components/admin/tracks/EditTrackModal';
import type { AdminTrack } from '@/components/admin/tracks/AdminTracksList';
import {
  AdminPageHeader,
  AdminCard,
  AdminButton,
} from '@/components/admin/ui';
import { useToast } from '@/components/providers/ToastProvider';

interface TrackData {
  id: string;
  title: string;
  slug: string;
  trackType?: string;
  duration: number;
  genre: string | null;
  bpm: number | null;
  status?: string;
  isPublic?: boolean;
  playCount: number;
  fileName?: string | null;
  fileSize?: number | null;
  aiDisclosure?: string | null;
  aiSource?: string | null;
  artist: { id: string; username: string; displayName: string | null };
  // v2.27: featuringArtist mitliefern, damit "feat." im Pool sichtbar wird
  // (Boomy-Hardphonk-Tracks haben Boomy als Feature auf 4Flow-Releases).
  featuringArtist?: { id: string; username: string; displayName: string | null } | null;
  streamUrl: string;
  createdAt?: string;
}

export default function BoomyPoolPage() {
  const { toast } = useToast();
  const [poolTracks, setPoolTracks] = useState<TrackData[]>([]);
  const [publishedTracks, setPublishedTracks] = useState<TrackData[]>([]);
  const [loading, setLoading] = useState(true);
  const [boomyUserId, setBoomyUserId] = useState<string | null>(null);
  // Zählt mit jedem Laden der Tracks hoch, damit die Release-Queue oben
  // nach Upload, Bearbeiten, Entfernen und Publish dieselben Zahlen zeigt.
  const [statsToken, setStatsToken] = useState(0);

  // Upload-Dialog: gespeichert wird erst nach dem Prüfschritt im Dialog.
  const [showUploadDialog, setShowUploadDialog] = useState(false);

  // Bearbeiten und Entfernen wartender Tracks
  const [editingTrack, setEditingTrack] = useState<AdminTrack | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Auto-Publish State (Erfolg/Fehler laufen über Toasts)
  const [autoPublishing, setAutoPublishing] = useState(false);

  // Publishing State für einzelne Tracks
  const [publishingId, setPublishingId] = useState<string | null>(null);

  // === Boomy-User-ID laden ===
  // Nur noch für die Warnung unten: den Künstler setzt beim Upload der Server
  // (boomyOnlyDefaults), die Seite schickt keine artistId mehr mit.
  const loadBoomyUser = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/users');
      const json = await res.json();
      if (json.success && json.data) {
        const boomy = json.data.find(
          (u: { username: string }) => u.username === 'boomy'
        );
        if (boomy) {
          setBoomyUserId(boomy.id);
          return boomy.id;
        }
      }
    } catch (err) {
      console.error('Boomy-User laden Fehler:', err);
    }
    return null;
  }, []);

  // === Tracks laden und nach Status filtern ===
  const loadTracks = useCallback(async () => {
    try {
      const res = await fetch('/api/tracks?pageSize=200');
      const json = await res.json();
      if (json.success && json.data) {
        // Boomy-Tracks: er ist Künstler (KI) oder Feature (Hybrid).
        const isBoomyTrack = (t: TrackData) =>
          t.artist?.username === 'boomy' || t.featuringArtist?.username === 'boomy';
        const all = json.data as TrackData[];
        // Wartende Boomy-Tracks: noch nicht öffentlich UND nicht archiviert.
        // Der Status-Filter ist nicht kosmetisch: ohne ihn blieb ein
        // archivierter Track hier als "Pool" stehen — samt Publish-Knopf, der
        // den Soft-Delete mit einem Klick wieder aufgehoben hätte.
        setPoolTracks(
          all.filter(
            (t) =>
              !t.isPublic &&
              t.status !== 'ARCHIVED' &&
              isBoomyTrack(t)
          )
        );
        // Öffentliche Boomy-Tracks
        setPublishedTracks(
          all.filter((t) => t.isPublic && isBoomyTrack(t))
        );
      }
    } catch (err) {
      console.error('Tracks laden Fehler:', err);
    } finally {
      setLoading(false);
      setStatsToken((x) => x + 1);
    }
  }, []);

  useEffect(() => {
    loadBoomyUser();
    loadTracks();
  }, [loadBoomyUser, loadTracks]);

  // === Wartenden Track aus dem Pool nehmen (Soft-Delete, Datei bleibt) ===
  const removeTrack = useCallback(
    async (track: TrackData) => {
      if (!confirm(`Remove "${track.title}" from the pool? It will be archived.`)) {
        return;
      }
      setRemovingId(track.id);
      try {
        const res = await fetch(`/api/tracks/${track.id}`, { method: 'DELETE' });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Something went wrong.');
        toast({ type: 'success', message: `"${track.title}" archived.` });
        loadTracks();
      } catch (err) {
        toast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Something went wrong.',
        });
      } finally {
        setRemovingId(null);
      }
    },
    [loadTracks, toast]
  );

  // === Track manuell veröffentlichen ===
  const publishTrack = useCallback(
    async (id: string) => {
      setPublishingId(id);
      try {
        const res = await fetch(`/api/tracks/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPublic: true }),
        });
        const json = await res.json();
        if (json.success) {
          toast({ type: 'success', message: 'Track published.' });
          loadTracks();
        } else {
          toast({
            type: 'error',
            message: json.error || 'Something went wrong.',
          });
        }
      } catch (err) {
        toast({
          type: 'error',
          message: err instanceof Error ? err.message : 'Something went wrong.',
        });
      } finally {
        setPublishingId(null);
      }
    },
    [loadTracks, toast]
  );

  // === Auto-Publish auslösen ===
  const triggerAutoPublish = useCallback(async () => {
    setAutoPublishing(true);

    try {
      const res = await fetch('/api/boomy/auto-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const json = await res.json();

      if (json.success) {
        toast({
          type: 'success',
          message: json.message || 'Auto-publish succeeded.',
        });
        loadTracks();
      } else {
        toast({ type: 'error', message: json.error || 'Auto-publish failed.' });
      }
    } catch (err) {
      toast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Something went wrong.',
      });
    } finally {
      setAutoPublishing(false);
    }
  }, [loadTracks, toast]);

  // === Status-Badge — Live (öffentlich) vs Pool (wartet auf Release) ===
  const StatusBadge = ({ isPublic }: { isPublic?: boolean }) => (
    <span
      className={cn(
        'px-2 py-0.5 text-xs font-medium rounded-full',
        isPublic
          ? 'bg-rasta-green/10 text-rasta-green'
          : 'bg-violet-400/10 text-violet-400'
      )}
    >
      {isPublic ? 'Live' : 'Pool'}
    </span>
  );

  return (
    <div>
      {/* Header */}
      <AdminPageHeader
        kickerTag="/B/"
        kicker="AI RESIDENT"
        title="BOOMY POOL"
        description="Boomy releases one AI track every 2 days from the release queue."
        actions={
          <>
            {/* Auto-Publish Button — Boomy-Lila als Akzent (Bot-Kontext) */}
            <AdminButton
              onClick={triggerAutoPublish}
              disabled={poolTracks.length === 0}
              isLoading={autoPublishing}
              className="text-violet-400"
            >
              {!autoPublishing && <Zap size={16} />}
              Auto-Publish Now
            </AdminButton>
            {/* Upload Button */}
            <AdminButton onClick={() => setShowUploadDialog(true)}>
              <Upload size={16} />
              Add SUNO Track
            </AdminButton>
          </>
        }
      />

      {/* Upload-Dialog: Datei wählen, prüfen, dann speichern */}
      {showUploadDialog && (
        <TrackUploadDialog
          heading="Add Boomy Track"
          defaultAi={AI_DISCLOSURE.AI_GENERATED}
          showCoverPrompt
          onClose={() => setShowUploadDialog(false)}
          onSaved={loadTracks}
        />
      )}

      {/* Bearbeiten eines wartenden Tracks */}
      {editingTrack && (
        <EditTrackModal
          track={editingTrack}
          onClose={() => setEditingTrack(null)}
          onSaved={loadTracks}
        />
      )}

      {/* Boomy-User Warnung */}
      {!loading && !boomyUserId && (
        <AdminCard
          framed
          frame="yellow"
          padding="sm"
          className="mb-6 flex items-center gap-3 text-sm text-rasta-yellow"
        >
          <AlertCircle size={18} className="shrink-0" />
          No user &quot;boomy&quot; found. Create a user with the username &quot;boomy&quot; first.
        </AdminCard>
      )}

      {/* Pool-Status-Widget — full variant */}
      <BoomyPoolStatus variant="full" reloadToken={statsToken} />

      {/* Pool-Track-Liste */}
      <AdminCard padding="none" className="overflow-hidden mb-8">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="font-heading font-semibold text-lg flex items-center gap-2">
            <Clock size={18} className="text-violet-400" />
            Pool
            <span className="text-sm font-normal text-muted">
              ({poolTracks.length} tracks)
            </span>
          </h2>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="animate-spin text-violet-400" size={24} />
          </div>
        ) : poolTracks.length === 0 ? (
          <div className="text-center py-12">
            <Bot size={36} className="mx-auto text-muted mb-3" />
            <p className="text-muted">No tracks in the pool.</p>
            <p className="text-sm text-muted/70 mt-1">
              Upload SUNO tracks to fill the pool!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
          <div className="min-w-[740px] divide-y divide-border">
            {/* Tabellen-Header */}
            <div className="grid grid-cols-[1fr_80px_80px_80px_100px_190px] gap-4 px-4 py-3 text-xs font-semibold text-muted uppercase tracking-wider">
              <span>Track</span>
              <span>Status</span>
              <span>Duration</span>
              <span>BPM</span>
              <span>Size</span>
              <span className="text-right">Actions</span>
            </div>

            {/* Pool-Tracks */}
            {poolTracks.map((track) => (
              <div
                key={track.id}
                className="grid grid-cols-[1fr_80px_80px_80px_100px_190px] gap-4 px-4 py-3 items-center hover:bg-elevated/50 transition-colors"
              >
                {/* Titel + Metadaten */}
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">
                    <span className="inline-block mr-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-violet-400/10 text-violet-400 rounded align-middle">
                      SUNO
                    </span>
                    {track.title}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {formatArtistDisplay(track)}
                    {track.genre && ` · ${track.genre}`}
                  </p>
                </div>

                {/* Status */}
                <div>
                  <StatusBadge isPublic={track.isPublic} />
                </div>

                {/* Dauer */}
                <span className="text-sm text-muted tabular-nums">
                  {track.duration > 0 ? formatTime(track.duration) : '--:--'}
                </span>

                {/* BPM */}
                <span className="text-sm text-muted tabular-nums">
                  {track.bpm || '--'}
                </span>

                {/* Dateigröße */}
                <span className="text-sm text-muted">
                  {track.fileSize ? formatFileSize(track.fileSize) : '--'}
                </span>

                {/* Aktionen */}
                <div className="flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setEditingTrack({
                        ...track,
                        status: track.status ?? 'POOL',
                        isPublic: track.isPublic ?? false,
                        aiDisclosure: track.aiDisclosure ?? null,
                      })
                    }
                    className="p-1.5 rounded text-muted hover:text-foreground hover:bg-elevated transition-colors cursor-pointer"
                    title="Edit"
                    aria-label={`Edit ${track.title}`}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeTrack(track)}
                    disabled={removingId === track.id}
                    className="p-1.5 mr-1 rounded text-muted hover:text-rasta-red hover:bg-elevated transition-colors cursor-pointer disabled:opacity-50"
                    title="Remove from pool"
                    aria-label={`Remove ${track.title} from pool`}
                  >
                    {removingId === track.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Trash2 size={14} />
                    )}
                  </button>
                  <AdminButton
                    size="sm"
                    variant="secondary"
                    onClick={() => publishTrack(track.id)}
                    isLoading={publishingId === track.id}
                    className="text-violet-400"
                    title="Publish Now"
                  >
                    {publishingId !== track.id && <Eye size={12} />}
                    Publish
                  </AdminButton>
                </div>
              </div>
            ))}
          </div>
          </div>
        )}
      </AdminCard>

      {/* Veröffentlichte Boomy-Tracks */}
      <AdminCard padding="none" className="overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h2 className="font-heading font-semibold text-lg flex items-center gap-2">
            <Music2 size={18} className="text-rasta-green" />
            Published Boomy Tracks
            <span className="text-sm font-normal text-muted">
              ({publishedTracks.length} tracks)
            </span>
          </h2>
        </div>

        {publishedTracks.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted text-sm">
              No published Boomy tracks yet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
          <div className="min-w-[560px] divide-y divide-border">
            {/* Tabellen-Header */}
            <div className="grid grid-cols-[1fr_80px_80px_80px_100px] gap-4 px-4 py-3 text-xs font-semibold text-muted uppercase tracking-wider">
              <span>Track</span>
              <span>Status</span>
              <span>Duration</span>
              <span>Plays</span>
              <span>Size</span>
            </div>

            {/* Veröffentlichte Tracks */}
            {publishedTracks.map((track) => (
              <div
                key={track.id}
                className="grid grid-cols-[1fr_80px_80px_80px_100px] gap-4 px-4 py-3 items-center hover:bg-elevated/50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">
                    <span className="inline-block mr-1.5 px-1.5 py-0.5 text-[10px] font-bold bg-violet-400/10 text-violet-400 rounded align-middle">
                      AI
                    </span>
                    {track.title}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {formatArtistDisplay(track)}
                    {track.genre && ` · ${track.genre}`}
                  </p>
                </div>

                <div>
                  <StatusBadge isPublic={track.isPublic} />
                </div>

                <span className="text-sm text-muted tabular-nums">
                  {track.duration > 0 ? formatTime(track.duration) : '--:--'}
                </span>

                <span className="text-sm text-muted tabular-nums">
                  {track.playCount}
                </span>

                <span className="text-sm text-muted">
                  {track.fileSize ? formatFileSize(track.fileSize) : '--'}
                </span>
              </div>
            ))}
          </div>
          </div>
        )}
      </AdminCard>
    </div>
  );
}
