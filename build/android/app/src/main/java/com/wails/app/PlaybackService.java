package com.wails.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.annotation.Nullable;

import org.json.JSONObject;

/**
 * Media playback foreground service tied to the WebView audio player.
 * The WebView actually decodes and plays the audio; this service keeps the app
 * process alive in the background and exposes a MediaSession so the system
 * notification, lock screen and headset buttons can control playback.
 *
 * State comes from JS through WailsJSBridge.stefaniPlayback(json). Commands
 * (play, pause, next, previous, seek) go back to JS as Wails events.
 */
public class PlaybackService extends Service {
    private static final String TAG = "StefaniPlayback";
    public static final String ACTION_UPDATE = "com.wails.app.PLAYBACK_UPDATE";
    public static final String ACTION_TOGGLE = "com.wails.app.PLAYBACK_TOGGLE";
    public static final String ACTION_PLAY = "com.wails.app.PLAYBACK_PLAY";
    public static final String ACTION_PAUSE = "com.wails.app.PLAYBACK_PAUSE";
    public static final String ACTION_NEXT = "com.wails.app.PLAYBACK_NEXT";
    public static final String ACTION_PREVIOUS = "com.wails.app.PLAYBACK_PREVIOUS";
    public static final String ACTION_STOP = "com.wails.app.PLAYBACK_STOP";

    private static final String CHANNEL_ID = "stefani_playback";
    private static final int NOTIFICATION_ID = 0x57A2; // "STFR"
    private static volatile boolean running = false;
    private static volatile boolean currentPlaying = false;

    private MediaSession session;
    private boolean playing = false;
    private boolean foregroundStarted = false;
    private String title = "STEFANI";
    private String artist = "";
    private long durationMs = 0;
    private long positionMs = 0;

    public static boolean isRunning() {
        return running;
    }

    public static boolean isPlaying() {
        return running && currentPlaying;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, "Reproducción", NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Controles de reproducción");
            channel.setShowBadge(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            if (nm != null) nm.createNotificationChannel(channel);
        }
        session = new MediaSession(this, "STEFANI");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { WailsBridge.emitMediaCommand("play"); }
            @Override public void onPause() { WailsBridge.emitMediaCommand("pause"); }
            @Override public void onSkipToNext() { WailsBridge.emitMediaCommand("next"); }
            @Override public void onSkipToPrevious() { WailsBridge.emitMediaCommand("previous"); }
            @Override public void onSeekTo(long pos) { WailsBridge.emitMediaSeek(pos); }
            @Override public void onStop() { WailsBridge.emitMediaCommand("stop"); }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopPlayback();
            return START_NOT_STICKY;
        }
        if (ACTION_PLAY.equals(action)) { WailsBridge.emitMediaCommand("play"); return START_NOT_STICKY; }
        if (ACTION_PAUSE.equals(action)) { WailsBridge.emitMediaCommand("pause"); return START_NOT_STICKY; }
        if (ACTION_TOGGLE.equals(action)) {
            WailsBridge.emitMediaCommand(playing ? "pause" : "play");
            return START_NOT_STICKY;
        }
        if (ACTION_NEXT.equals(action)) { WailsBridge.emitMediaCommand("next"); return START_NOT_STICKY; }
        if (ACTION_PREVIOUS.equals(action)) { WailsBridge.emitMediaCommand("previous"); return START_NOT_STICKY; }
        if (ACTION_UPDATE.equals(action) && intent != null) {
            String payload = intent.getStringExtra("payload");
            if (payload != null) applyUpdate(payload);
        }
        return START_NOT_STICKY;
    }

    private void applyUpdate(String json) {
        try {
            JSONObject o = new JSONObject(json);
            String state = o.optString("state", "paused");
            if ("stopped".equals(state)) {
                stopPlayback();
                return;
            }
            playing = "playing".equals(state);
            currentPlaying = playing;
            title = o.optString("title", "STEFANI");
            artist = o.optString("artist", "");
            durationMs = Math.max(0, o.optLong("durationMs", 0));
            positionMs = Math.max(0, o.optLong("positionMs", 0));

            session.setMetadata(new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs)
                    .build());
            long actions = PlaybackState.ACTION_PLAY
                    | PlaybackState.ACTION_PAUSE
                    | PlaybackState.ACTION_PLAY_PAUSE
                    | PlaybackState.ACTION_SKIP_TO_NEXT
                    | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                    | PlaybackState.ACTION_SEEK_TO
                    | PlaybackState.ACTION_STOP;
            session.setPlaybackState(new PlaybackState.Builder()
                    .setActions(actions)
                    .setState(
                            playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                            positionMs,
                            playing ? 1f : 0f)
                    .build());
            session.setActive(true);

            Notification notification = buildNotification();
            if (!foregroundStarted) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
                } else {
                    startForeground(NOTIFICATION_ID, notification);
                }
                foregroundStarted = true;
            } else {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(NOTIFICATION_ID, notification);
            }
        } catch (Exception e) {
            Log.e(TAG, "Playback update failed", e);
        }
    }

    private Intent commandIntent(String action) {
        return new Intent(this, PlaybackService.class).setAction(action);
    }

    private PendingIntent commandPending(String action, int requestCode) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getService(this, requestCode, commandIntent(action), flags);
    }

    @SuppressWarnings("deprecation")
    private Notification buildNotification() {
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent contentIntent = null;
        if (launch != null) {
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags |= PendingIntent.FLAG_IMMUTABLE;
            contentIntent = PendingIntent.getActivity(this, 0, launch, flags);
        }

        int toggleIcon = playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play;
        String toggleLabel = playing ? "Pausar" : "Reproducir";
        Notification.Action previous = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_previous),
                "Anterior", commandPending(ACTION_PREVIOUS, 1)).build();
        Notification.Action toggle = new Notification.Action.Builder(
                Icon.createWithResource(this, toggleIcon),
                toggleLabel, commandPending(ACTION_TOGGLE, 2)).build();
        Notification.Action next = new Notification.Action.Builder(
                Icon.createWithResource(this, android.R.drawable.ic_media_next),
                "Siguiente", commandPending(ACTION_NEXT, 3)).build();

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        builder.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(title)
                .setContentText(artist)
                .setContentIntent(contentIntent)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setCategory(Notification.CATEGORY_TRANSPORT)
                .setShowWhen(false)
                .setOngoing(true)
                .addAction(previous)
                .addAction(toggle)
                .addAction(next);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            builder.setStyle(new Notification.MediaStyle()
                    .setMediaSession(session.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2));
        } else {
            builder.setStyle(new Notification.MediaStyle()
                    .setMediaSession(session.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2));
        }
        return builder.build();
    }

    private void stopPlayback() {
        currentPlaying = false;
        try {
            if (session != null) {
                session.setActive(false);
                session.release();
                session = null;
            }
        } catch (Exception ignored) {
        }
        foregroundStarted = false;
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running = false;
        currentPlaying = false;
        try {
            if (session != null) {
                session.setActive(false);
                session.release();
                session = null;
            }
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
