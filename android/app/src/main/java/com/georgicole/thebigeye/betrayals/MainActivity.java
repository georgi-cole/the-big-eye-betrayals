package com.georgicole.thebigeye.betrayals;

import android.os.Build;
import android.os.Bundle;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StoryIconRotationPlugin.class);
        registerPlugin(GameDisplayPlugin.class);
        registerPlugin(CinematicPackPlugin.class);
        registerPlugin(BetrayalsSharePlugin.class);
        super.onCreate(savedInstanceState);

        // Android 15+ already enforces edge-to-edge for the app's target SDK.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            WindowCompat.enableEdgeToEdge(getWindow());
        }
    }
}
