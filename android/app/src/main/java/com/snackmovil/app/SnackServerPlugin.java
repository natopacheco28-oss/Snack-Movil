package com.snackmovil.app;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SnackServer")
public class SnackServerPlugin extends Plugin {

    @PluginMethod
    public void startServer(PluginCall call) {
        int port = call.getInt("port", 5510);
        String token = call.getString("token", "1208");
        Intent intent = new Intent(getContext(), SnackServerService.class);
        intent.putExtra(SnackServerService.EXTRA_PORT, port);
        intent.putExtra(SnackServerService.EXTRA_TOKEN, token);
        try {
            getContext().startForegroundService(intent);
        } catch (Exception e) {
            JSObject err = new JSObject();
            err.put("ok", false);
            err.put("ip", "");
            err.put("port", port);
            call.resolve(err);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("ip", SnackServerService.pickLanIp());
        ret.put("port", port);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopServer(PluginCall call) {
        try {
            getContext().stopService(new Intent(getContext(), SnackServerService.class));
        } catch (Exception ignored) { }
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getLocalIp(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ip", SnackServerService.pickLanIp());
        call.resolve(ret);
    }
}
