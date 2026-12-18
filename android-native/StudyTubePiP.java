package com.studytube.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Use the same Capacitor bridge as the bundled file and sharing plugins. */
@CapacitorPlugin(name = "StudyTubePiP")
public class StudyTubePiP extends Plugin {
    @PluginMethod public void available(PluginCall call) {
        JSObject result = new JSObject();
        result.put("supported", ((MainActivity) getActivity()).supportsPip());
        call.resolve(result);
    }

    @PluginMethod public void report(PluginCall call) {
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            activity.reportPlaying(Boolean.TRUE.equals(call.getBoolean("playing", false)));
            call.resolve();
        });
    }

    @PluginMethod public void enter(PluginCall call) {
        MainActivity activity = (MainActivity) getActivity();
        activity.runOnUiThread(() -> {
            JSObject result = new JSObject();
            result.put("entered", activity.requestPip());
            call.resolve(result);
        });
    }
}
