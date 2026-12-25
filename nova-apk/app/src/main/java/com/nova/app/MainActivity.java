package com.nova.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.text.InputType;
import android.webkit.*;
import android.widget.EditText;
import androidx.webkit.WebViewAssetLoader;
import java.util.ArrayList;
import java.util.Locale;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private WebView web;
    private SpeechRecognizer recognizer;
    private TextToSpeech tts;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("nova", MODE_PRIVATE);
        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS) return;
            tts.setLanguage(new Locale("hi", "IN"));
            tts.setPitch(1.15f);
        });
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            public void onStart(String id) {}
            public void onDone(String id) { js("window._spoken(" + JSONObject.quote(id) + ")"); }
            public void onError(String id) { onDone(id); }
        });

        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "Native");
        WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                // Keep the app on its own page so other sites never reach the bridge.
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> request.grant(request.getResources()));
            }
        });
        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA}, 1);
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
        if (prefs.getString("key", "").isEmpty()) askKey();
    }

    private void askKey() {
        EditText box = new EditText(this);
        box.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        new AlertDialog.Builder(this)
            .setTitle("Gemini API key")
            .setMessage("aistudio.google.com se apni key banakar yahan daaliye. Yeh is phone mein save hogi.")
            .setView(box)
            .setPositiveButton("Save", (d, w) ->
                prefs.edit().putString("key", box.getText().toString().trim()).apply())
            .show();
    }

    private void js(String code) {
        runOnUiThread(() -> web.evaluateJavascript(code, null));
    }

    private void stopRecognizer() {
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
    }

    private class Bridge {
        @JavascriptInterface public String key() { return prefs.getString("key", ""); }
        @JavascriptInterface public void changeKey() { runOnUiThread(() -> askKey()); }
        @JavascriptInterface public void speak(String id, String text) {
            tts.speak(text, TextToSpeech.QUEUE_ADD, null, id);
        }
        @JavascriptInterface public void stopSpeaking() { tts.stop(); }
        @JavascriptInterface public void stopListen() { runOnUiThread(() -> stopRecognizer()); }
        @JavascriptInterface public void listen() {
            runOnUiThread(() -> {
                stopRecognizer();
                if (!SpeechRecognizer.isRecognitionAvailable(MainActivity.this)) {
                    js("window._heard('', 'not-allowed')");
                    return;
                }
                recognizer = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                recognizer.setRecognitionListener(new RecognitionListener() {
                    public void onResults(Bundle b) {
                        ArrayList<String> r = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        String text = r == null || r.isEmpty() ? "" : r.get(0);
                        js("window._heard(" + JSONObject.quote(text) + ", '')");
                    }
                    public void onError(int e) {
                        String code = e == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed" : "no-speech";
                        js("window._heard('', '" + code + "')");
                    }
                    public void onReadyForSpeech(Bundle b) {}
                    public void onBeginningOfSpeech() {}
                    public void onRmsChanged(float v) {}
                    public void onBufferReceived(byte[] b) {}
                    public void onEndOfSpeech() {}
                    public void onPartialResults(Bundle b) {}
                    public void onEvent(int t, Bundle b) {}
                });
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hi-IN");
                recognizer.startListening(i);
            });
        }
    }

    @Override
    protected void onDestroy() {
        stopRecognizer();
        tts.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
