package app.courtvision.local;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.Toast;
import android.widget.FrameLayout;
import java.io.*;
import java.util.Arrays;
import java.util.Locale;

// An isolated local HTTPS origin keeps getUserMedia and IndexedDB available offline.
// This APK has no INTERNET permission. Only packaged assets can be navigated to.
public class CourtActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net";
    private static final int CAMERA=10, OPEN=11, SAVE=12;
    private WebView web;
    private PermissionRequest pending;
    private ValueCallback<Uri[]> picker;
    private TextToSpeech speaker;
    private volatile boolean hasSpeech;
    private volatile OutputStream output;
    private volatile boolean exporting;

    private static boolean local(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getAuthority());
    }
    private static String mime(String path) {
        if(path.endsWith(".html")) return "text/html";
        if(path.endsWith(".css")) return "text/css";
        if(path.endsWith(".js")) return "text/javascript";
        if(path.endsWith(".svg")) return "image/svg+xml";
        if(path.endsWith(".woff2")) return "font/woff2";
        if(path.endsWith(".wasm")) return "application/wasm";
        if(path.endsWith(".json") || path.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }
    protected void attachTracker(WebView view) {}
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        web=new WebView(this);
        // Resize the WebView itself so fixed headers and the dock stay inside the safe area.
        FrameLayout frame=new FrameLayout(this);
        frame.addView(web,FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT);
        if(android.os.Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            frame.setBackgroundColor(0xffedf0f4);
            getWindow().setStatusBarColor(0);
            getWindow().setNavigationBarColor(0);
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets pad=insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(pad.left,pad.top,pad.right,pad.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        setContentView(frame);
        if(android.os.Build.VERSION.SDK_INT>=30){
            int darkIcons=android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS |
                          android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(darkIcons,darkIcons);
            frame.requestApplyInsets();
        }
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r){
                return !local(r.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r){
                Uri u=r.getUrl();
                String path=u.getPath();
                if(local(u)&&path!=null&&path.matches("/[a-zA-Z0-9_./-]+")&&!path.contains("..")){
                    try{return new WebResourceResponse(mime(path),null,getAssets().open(path.substring(1)));}
                    catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","utf-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest r){
                if(!local(r.getOrigin())||!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)||pending!=null){
                    r.deny();return;
                }
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED){
                    r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                }else{
                    pending=r;
                    requestPermissions(new String[]{Manifest.permission.CAMERA},CAMERA);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest r){if(pending==r)pending=null;}
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(picker!=null)picker.onReceiveValue(null);
                picker=cb;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("video/*");
                try{startActivityForResult(i,OPEN);}
                catch(Exception e){picker.onReceiveValue(null);picker=null;}
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"CourtAndroid");
        attachTracker(web);
        web.loadUrl("https://"+HOST+"/index.html");
    }
    @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] grants){
        if(request==CAMERA&&pending!=null){
            if(grants.length>0&&grants[0]==PackageManager.PERMISSION_GRANTED)pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pending.deny();
            pending=null;
        }
    }
    private void call(String name){web.post(()->web.evaluateJavascript("window."+name+"?.()",null));}
    @Override protected void onActivityResult(int request,int result,Intent data){
        Uri uri=(result==RESULT_OK&&data!=null)?data.getData():null;
        if(request==OPEN&&picker!=null){
            picker.onReceiveValue(uri==null?null:new Uri[]{uri});picker=null;
        }
        if(request==SAVE){
            if(uri!=null){
                try{output=getContentResolver().openOutputStream(uri,"wt");}
                catch(Exception ignored){}
            }
            if(output==null){exporting=false;call("cancelExport");}else call("writeExport");
        }
    }
    private void message(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
    private void say(String t){
        if(speaker==null){
            speaker=new TextToSpeech(this,status->runOnUiThread(()->{
                if(speaker==null)return;
                hasSpeech=status==TextToSpeech.SUCCESS&&speaker.setLanguage(Locale.SIMPLIFIED_CHINESE)>=0;
                say(t);
            }));
        }else if(t.isEmpty())speaker.stop();
        else if(hasSpeech)speaker.speak(t,TextToSpeech.QUEUE_FLUSH,null,"score");
        else message("请在系统语音设置中安装中文语音包");
    }
    public final class Bridge {
        @JavascriptInterface public void background(){runOnUiThread(()->moveTaskToBack(true));}
        @JavascriptInterface public void wake(boolean on){runOnUiThread(()->web.setKeepScreenOn(on));}
        @JavascriptInterface public void speak(String t){if(t.length()<200)runOnUiThread(()->say(t));}
        @JavascriptInterface public boolean save(String title,String type){
            if(exporting)return false;
            exporting=true;
            runOnUiThread(()->{
                Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(type).putExtra(Intent.EXTRA_TITLE,title);
                try{startActivityForResult(i,SAVE);}
                catch(Exception e){exporting=false;call("cancelExport");}
            });
            return true;
        }
        @JavascriptInterface public boolean chunk(String data){
            if(output==null)return false;
            try{output.write(Base64.decode(data,Base64.DEFAULT));return true;}
            catch(Exception e){return false;}
        }
        @JavascriptInterface public boolean finishExport(){
            boolean ok=false;
            try{if(output!=null){output.close();ok=true;}}catch(Exception ignored){}
            output=null;exporting=false;
            return ok;
        }
    }
    @Override public void onBackPressed(){call("courtBack");}
    @Override protected void onPause(){super.onPause();web.onPause();}
    @Override protected void onResume(){super.onResume();web.onResume();}
    @Override protected void onDestroy(){
        if(speaker!=null){speaker.shutdown();speaker=null;}
        if(output!=null)try{output.close();}catch(IOException ignored){}
        web.destroy();super.onDestroy();
    }
}
