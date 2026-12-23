package com.devswann.questlog;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

// Android 17 (API 37) silently drops connections to the home network until the user allows them.
// Called from src/hooks/localNetwork.ts when a device connects to the home server.
@CapacitorPlugin(
    name = "LocalNetwork",
    permissions = @Permission(alias = LocalNetworkPlugin.ALIAS, strings = { "android.permission.ACCESS_LOCAL_NETWORK" })
)
public class LocalNetworkPlugin extends Plugin {

    static final String ALIAS = "localNetwork";

    @PluginMethod
    public void request(PluginCall call) {
        if (isAllowed()) {
            finish(call);
        } else {
            requestPermissionForAlias(ALIAS, call, "finish");
        }
    }

    @PermissionCallback
    private void finish(PluginCall call) {
        call.resolve(new JSObject().put("allowed", isAllowed()));
    }

    // Earlier Android versions don't have this permission and allow the connection.
    private boolean isAllowed() {
        return Build.VERSION.SDK_INT < 37 || getPermissionState(ALIAS) == PermissionState.GRANTED;
    }
}
