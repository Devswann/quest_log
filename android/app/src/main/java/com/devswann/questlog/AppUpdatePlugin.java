package com.devswann.questlog;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private static final int SIGNERS = Build.VERSION.SDK_INT >= 28
        ? PackageManager.GET_SIGNING_CERTIFICATES | PackageManager.GET_SIGNATURES : PackageManager.GET_SIGNATURES;
    private static final long MAX_BYTES = 100L * 1024 * 1024;
    private static final long MAX_NANOS = 10L * 60 * 1_000_000_000;
    // Shared by every instance: Android can rebuild the activity while Settings or the installer is open.
    private static final AtomicBoolean busy = new AtomicBoolean();

    private PackageInfo installed() throws PackageManager.NameNotFoundException {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), SIGNERS);
    }

    private long code(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    private Signature signer(PackageInfo info) throws IOException {
        // Android 9 can leave signingInfo empty when reading a file instead of an installed app.
        Signature[] signatures = Build.VERSION.SDK_INT >= 28 && info.signingInfo != null
            ? info.signingInfo.getApkContentsSigners() : info.signatures;
        if (signatures == null || signatures.length != 1) throw new IOException();
        return signatures[0];
    }

    @PluginMethod
    public void version(PluginCall call) {
        try {
            call.resolve(new JSObject().put("code", code(installed())));
        } catch (PackageManager.NameNotFoundException e) {
            call.reject("Version unavailable");
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        if (!busy.compareAndSet(false, true)) {
            call.reject("Update already running");
            return;
        }
        if (getContext().getPackageManager().canRequestPackageInstalls()) {
            download(call);
        } else {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName()));
            launch(call, settings, "permissionResult");
        }
    }

    private void launch(PluginCall call, Intent intent, String callback) {
        getActivity().runOnUiThread(() -> {
            try {
                startActivityForResult(call, intent, callback);
            } catch (RuntimeException e) {
                fail(call, "INSTALL");
            }
        });
    }

    @ActivityCallback
    private void permissionResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            cleanup();
            return;
        }
        busy.set(true); // Android may have restarted the app while Settings was open.
        if (getContext().getPackageManager().canRequestPackageInstalls()) download(call);
        else fail(call, "INSTALL");
    }

    private void download(PluginCall call) {
        new Thread(() -> {
            try {
                // A successful self-update kills this process before the installer callback.
                deleteDownloads();
                folder().mkdirs();
                File file = File.createTempFile("quest-", ".apk", folder());
                fetch(call.getString("address"), file);
                PackageInfo current = installed();
                PackageInfo apk = getContext().getPackageManager().getPackageArchiveInfo(file.getPath(), SIGNERS);
                if (apk == null || !current.packageName.equals(apk.packageName)
                    || code(apk) <= code(current) || code(apk) != call.getInt("code", -1)
                    || !call.getString("version", "").equals(apk.versionName)
                    || !signer(current).equals(signer(apk))) {
                    throw new IOException();
                }
                Uri uri = FileProvider.getUriForFile(getContext(), current.packageName + ".fileprovider", file);
                Intent install = new Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    .putExtra(Intent.EXTRA_RETURN_RESULT, true);
                launch(call, install, "installResult");
            } catch (Exception e) {
                fail(call, "DOWNLOAD");
            }
        }, "QuestLogUpdate").start();
    }

    private void fetch(String address, File target) throws IOException {
        URL origin = new URL(address); // Unlike URI, URL accepts an underscore in the host name.
        if (origin.getHost().isEmpty() || origin.getUserInfo() != null || !origin.getFile().isEmpty() || origin.getRef() != null
            || !("https".equals(origin.getProtocol()) || ("http".equals(origin.getProtocol()) && homeHost(origin.getHost())))) {
            throw new IOException();
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(origin, "/api/v1/update.apk").openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setUseCaches(false);
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setRequestProperty("Accept-Encoding", "identity");
        long started = System.nanoTime();
        try {
            if (connection.getResponseCode() != 200) throw new IOException();
            long length = connection.getContentLengthLong();
            if (length <= 0 || length > MAX_BYTES) throw new IOException();
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[32768];
                long total = 0;
                int last = -1;
                int count;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > length || System.nanoTime() - started > MAX_NANOS) throw new IOException();
                    output.write(buffer, 0, count);
                    int percent = (int) (total * 100 / length);
                    if (percent != last) notifyListeners("progress", new JSObject().put("percent", percent));
                    last = percent;
                }
                if (total != length) throw new IOException();
            }
        } finally {
            connection.disconnect();
        }
    }

    // Match serverOrigin's HTTP policy even if a caller bypasses the page's validation.
    private boolean homeHost(String host) {
        if (host.matches("[a-zA-Z0-9_-]+") && !host.matches("[0-9]+|0[xX][0-9a-fA-F]+")) return true;
        if (host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".home.arpa")) return true;
        if (!host.matches("[0-9]{1,3}([.][0-9]{1,3}){3}")) return false;
        String[] parts = host.split("[.]");
        for (String part : parts) {
            if (Integer.parseInt(part) > 255 || (part.length() > 1 && part.startsWith("0"))) return false;
        }
        int a = Integer.parseInt(parts[0]), b = Integer.parseInt(parts[1]);
        return a == 10 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168)
            || (a == 100 && b >= 64 && b <= 127);
    }

    @ActivityCallback
    private void installResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            cleanup();
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK) {
            fail(call, "INSTALL");
            return;
        }
        cleanup();
        call.resolve();
    }

    private void fail(PluginCall call, String reason) {
        cleanup();
        call.reject("Update failed", reason);
    }

    private void cleanup() {
        deleteDownloads();
        busy.set(false);
    }

    private File folder() {
        return new File(getContext().getCacheDir(), "updates");
    }

    private void deleteDownloads() {
        File[] files = folder().listFiles();
        if (files != null) for (File file : files) file.delete();
    }
}
