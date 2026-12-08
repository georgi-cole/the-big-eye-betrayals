package com.georgicole.thebigeye.betrayals;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BetrayalsShare")
public final class BetrayalsSharePlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        String title = call.getString("title");
        String text = call.getString("text");
        String url = call.getString("url");
        if (text == null || url == null || !url.startsWith("https://")) {
            call.reject("Missing share content.");
            return;
        }

        getActivity().runOnUiThread(() -> {
            Intent share = new Intent(Intent.ACTION_SEND)
                .setType("text/plain")
                .putExtra(Intent.EXTRA_SUBJECT, title)
                .putExtra(Intent.EXTRA_TEXT, text + "\n" + url);
            try {
                getActivity().startActivity(Intent.createChooser(share, title));
                call.resolve(new JSObject().put("opened", true));
            } catch (ActivityNotFoundException e) {
                call.reject("Share sheet unavailable.", e);
            }
        });
    }
}
