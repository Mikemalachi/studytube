package com.studytube.app;

import android.app.PictureInPictureParams;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.util.Rational;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/** The player and its notes stay in the same WebView throughout the transition. */
public class MainActivity extends BridgeActivity {
    private boolean playing;
    private boolean supported;

    @Override public void onCreate(Bundle savedInstanceState) {
        supported = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
        registerPlugin(StudyTubePiP.class);
        super.onCreate(savedInstanceState);
    }

    boolean supportsPip() { return supported; }

    private PictureInPictureParams params() {
        PictureInPictureParams.Builder builder = new PictureInPictureParams.Builder()
            .setAspectRatio(new Rational(16, 9));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setAutoEnterEnabled(playing).setSeamlessResizeEnabled(true);
        }
        return builder.build();
    }

    void reportPlaying(boolean value) {
        playing = value && supported;
        if (!supported || isFinishing() || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try { setPictureInPictureParams(params()); }
        catch (IllegalStateException | IllegalArgumentException ignored) {
            // Some displays disallow PiP while the activity is being resized.
        }
    }

    boolean requestPip() {
        if (!supported || !playing || Build.VERSION.SDK_INT < Build.VERSION_CODES.O || isFinishing()) return false;
        if (isInPictureInPictureMode()) return true;
        try { return enterPictureInPictureMode(params()); }
        catch (IllegalStateException | IllegalArgumentException | SecurityException ignored) { return false; }
    }

    @Override protected void onUserLeaveHint() {
        super.onUserLeaveHint();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) requestPip();
    }

    @Override public void onPictureInPictureModeChanged(boolean active, Configuration config) {
        super.onPictureInPictureModeChanged(active, config);
        if (getBridge() == null) return;
        WebView view = getBridge().getWebView();
        if (view == null) return;
        if (active) view.onResume();
        view.evaluateJavascript("window.__stPip && window.__stPip(" + active + ")", null);
    }

    @Override public void onPause() {
        super.onPause();
        if (supported && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isInPictureInPictureMode()
                && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().onResume();
        }
    }
}
