package com.vaultkey.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.util.AtomicFile;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/** The Android half of src/device.js. It only ever sees the vault encrypted, and a password only when it is copied. */
@CapacitorPlugin(name = "Device")
public class DevicePlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable clear = this::clearNow;
    private boolean waitingToClear = false;
    private AtomicFile vault;

    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override
        public void handleOnBackPressed() {
            notifyListeners("back", new JSObject());
        }
    };

    @Override
    public void load() {
        // AtomicFile keeps the old vault until the new one is fully written, even if the phone dies halfway.
        vault = new AtomicFile(new File(getContext().getFilesDir(), "vault.json"));
        getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), back);
    }

    @PluginMethod
    public void read(PluginCall call) {
        JSObject result = new JSObject();
        try {
            result.put("text", new String(vault.readFully(), StandardCharsets.UTF_8));
        } catch (FileNotFoundException e) {
            // Also thrown for a file that exists but can't be opened, which must not look like having no vault.
            if (vault.getBaseFile().exists()) {
                call.reject("The vault couldn't be read.");
                return;
            }
        } catch (IOException e) {
            call.reject("The vault couldn't be read.");
            return;
        }
        call.resolve(result);
    }

    @PluginMethod
    public void save(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("There was nothing to save.");
            return;
        }
        FileOutputStream out = null;
        try {
            out = vault.startWrite();
            out.write(text.getBytes(StandardCharsets.UTF_8));
            vault.finishWrite(out);
            call.resolve();
        } catch (IOException e) {
            if (out != null) vault.failWrite(out);
            call.reject("The vault couldn't be saved. The phone may be out of space.");
        }
    }

    @PluginMethod
    public void copy(PluginCall call) {
        String text = call.getString("text", "");
        int clearAfter = call.getInt("clearAfter", 0);
        main.post(() -> {
            ClipData clip = ClipData.newPlainText("Vault Key", text);
            if (clearAfter > 0) {
                // Asks Android and the keyboard not to show it in previews. Android 13 named this; older keyboards may still read it.
                PersistableBundle extras = new PersistableBundle();
                extras.putBoolean(Build.VERSION.SDK_INT >= 33 ? ClipDescription.EXTRA_IS_SENSITIVE : "android.content.extra.IS_SENSITIVE", true);
                clip.getDescription().setExtras(extras);
            }
            main.removeCallbacks(clear);
            waitingToClear = clearAfter > 0;
            clipboard().setPrimaryClip(clip);
            if (waitingToClear) main.postDelayed(clear, clearAfter);
            call.resolve();
        });
    }

    @PluginMethod
    public void clearCopied(PluginCall call) {
        main.post(() -> {
            clearNow();
            call.resolve();
        });
    }

    private void clearNow() {
        main.removeCallbacks(clear);
        if (!waitingToClear) return;
        waitingToClear = false;
        if (Build.VERSION.SDK_INT >= 28) clipboard().clearPrimaryClip();
        else clipboard().setPrimaryClip(ClipData.newPlainText("", ""));
    }

    private ClipboardManager clipboard() {
        return (ClipboardManager) getContext().getSystemService(Context.CLIPBOARD_SERVICE);
    }

    @PluginMethod
    public void saveBackup(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "vault-key.json"));
        startActivityForResult(call, intent, "backupChosen");
    }

    @ActivityCallback
    private void backupChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        // Off the main thread, because the chosen place can be a slow one such as Google Drive.
        getBridge().execute(() -> {
            try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException();
                out.write(call.getString("text", "").getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                call.reject("The backup couldn't be saved there. Try another place.");
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    @PluginMethod
    public void catchBack(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        main.post(() -> {
            back.setEnabled(on);
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        // The timer wouldn't outlive the app reliably, so don't leave a password behind.
        clearNow();
    }
}
