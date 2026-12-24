package io.danmakugraft.overlaylab;
import android.service.notification.NotificationListenerService;

// Android grants active session access to an enabled notification listener.
// No notification callbacks, reads, logs or persistence.
public final class Sessions extends NotificationListenerService {}
