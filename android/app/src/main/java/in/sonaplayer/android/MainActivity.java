package in.sonaplayer.android;

import android.app.*;
import android.content.*;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import androidx.webkit.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://sona-room-lllqjjx.violetcoil129.chatgpt.site";
    private static final String IG="com.instagram.android", SNAP="com.snapchat.android";
    private final ExecutorService io=Executors.newSingleThreadExecutor();
    private WebView web;
    private File pendingSave;
    private boolean busy;
    private boolean background;
    private ValueCallback<Uri[]> chooser;
    private static boolean trusted(Uri u){
        return u!=null && "https".equals(u.getScheme()) && Uri.parse(ORIGIN).getAuthority().equals(u.getAuthority());
    }
    private void message(String text){Toast.makeText(this,text,Toast.LENGTH_LONG).show();}
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        web=new WebView(this);
        web.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i;
        });
        setContentView(web);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        boolean supported=WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
        if(supported){
            WebViewCompat.addWebMessageListener(web,"SonaPlayback",Collections.singleton(ORIGIN),
                (view,msg,origin,main,reply)->{
                    if(main&&trusted(origin)&&msg.getType()==WebMessageCompat.TYPE_STRING)
                        PlaybackService.report(this,msg.getData());
                });
            WebViewCompat.addWebMessageListener(web,"SonaNative",Collections.singleton(ORIGIN),
                (view,msg,origin,main,reply)->{
                    if(!main||!trusted(origin)||msg.getType()!=WebMessageCompat.TYPE_STRING)return;
                    receive(msg.getData(),reply);
                });
        }else message("Update Android System WebView to enable sharing.");
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest request){
                Uri u=request.getUrl();
                if(!request.isForMainFrame()||trusted(u))return false;
                if("https".equals(u.getScheme()))try{startActivity(new Intent(Intent.ACTION_VIEW,u));}
                catch(ActivityNotFoundException ex){message("Browser unavailable.");}
                return true;
            }
            @Override public void onPageFinished(WebView v,String url){
                if(supported&&trusted(Uri.parse(url))){
                    try(Scanner sc=new Scanner(getAssets().open("playback.js"),"UTF-8")){
                        v.evaluateJavascript(sc.useDelimiter("\\A").next(),null);
                    }catch(IOException ex){message("Playback controls unavailable.");}
                    try(Scanner sc=new Scanner(getAssets().open("social.js"),"UTF-8")){
                        v.evaluateJavascript(sc.useDelimiter("\\A").next(),null);
                    }catch(IOException ex){message("Sharing controls unavailable.");}
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> result,FileChooserParams params){
                if(v.getUrl()==null||!trusted(Uri.parse(v.getUrl())))return false;
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=result;
                Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                try{startActivityForResult(pick,11);}catch(ActivityNotFoundException ex){chooser=null;result.onReceiveValue(null);}
                return true;
            }
        });
        web.loadUrl(ORIGIN+"/");
    }
    private void receive(String data,JavaScriptReplyProxy reply){
        if(data==null||data.length()>5400000||busy||!hasWindowFocus())return;
        int split=data.indexOf('|');
        if(split<1)return;
        String target=data.substring(0,split);
        if(!Arrays.asList("instagram","snapchat","save","share").contains(target))return;
        busy=true;
        io.execute(()->{
            try{
                byte[] png=Base64.decode(data.substring(split+1),Base64.NO_WRAP);
                BitmapFactory.Options opts=new BitmapFactory.Options();
                opts.inJustDecodeBounds=true;
                BitmapFactory.decodeByteArray(png,0,png.length,opts);
                if(!"image/png".equals(opts.outMimeType)||opts.outWidth!=720||opts.outHeight!=1280)throw new IOException();
                File dir=new File(getCacheDir(),"cards");
                if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException();
                File[] stale=dir.listFiles();
                if(stale!=null)for(File f:stale)if(f.lastModified()<System.currentTimeMillis()-86400000L)f.delete();
                File f=File.createTempFile("Sona-", ".png",dir);
                try(FileOutputStream out=new FileOutputStream(f)){out.write(png);}
                runOnUiThread(()->{
                    busy=false;
                    if(isFinishing()||isDestroyed()||web.getUrl()==null||!trusted(Uri.parse(web.getUrl())))return;
                    reply.postMessage("");
                    if(hasWindowFocus())launch(target,f);
                });
            }catch(Exception ex){runOnUiThread(()->{busy=false;if(!isDestroyed())reply.postMessage("Could not prepare card. Please retry.");});}
        });
    }
    private void launch(String target,File f){
        Uri uri=FileProvider.getUriForFile(this,getPackageName()+".cards",f);
        if(target.equals("save")){
            pendingSave=f;
            try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("image/png").putExtra(Intent.EXTRA_TITLE,"Sona-card.png"),12);}
            catch(ActivityNotFoundException ex){message("No file manager available.");}
            return;
        }
        Intent send=new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM,uri);
        send.setClipData(ClipData.newRawUri("Sona",uri));
        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try{
            if(target.equals("instagram")&&!BuildConfig.META_APP_ID.isEmpty()){
                Intent story=new Intent("com.instagram.share.ADD_TO_STORY").setPackage(IG)
                    .setDataAndType(uri,"image/png").putExtra("source_application",BuildConfig.META_APP_ID)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                story.setClipData(send.getClipData());
                startActivity(story);return;
            }
            if(target.equals("snapchat")){
                Intent snap=new Intent(send).setPackage(SNAP);
                if(!BuildConfig.SNAP_CLIENT_ID.isEmpty()){
                    snap.setDataAndType(Uri.parse("snapchat://creativekit/preview"),"image/*")
                        .putExtra("CLIENT_ID",BuildConfig.SNAP_CLIENT_ID)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
                }
                startActivity(snap);return;
            }
            if(target.equals("instagram"))message("Meta App ID missing. Choose Instagram Stories if available.");
        }catch(ActivityNotFoundException|SecurityException ex){message("Direct sharing unavailable. Choose another app.");}
        try{startActivity(Intent.createChooser(send,"Share Sona card"));}
        catch(ActivityNotFoundException ex){message("Use Save PNG instead.");}
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==11&&chooser!=null){
            List<Uri> files=new ArrayList<>();
            if(result==RESULT_OK&&data!=null){
                ClipData clip=data.getClipData();
                if(clip!=null){for(int i=0;i<clip.getItemCount();i++)files.add(clip.getItemAt(i).getUri());}
                else files.add(data.getData());
            }
            files.removeIf(u->u==null||!"content".equals(u.getScheme())||(getPackageName()+".cards").equals(u.getAuthority()));
            chooser.onReceiveValue(files.isEmpty()?null:files.toArray(new Uri[0]));chooser=null;
        }
        if(request==12&&pendingSave!=null){
            File f=pendingSave;pendingSave=null;
            if(result!=RESULT_OK||data==null||data.getData()==null)return;
            Uri dest=data.getData();
            io.execute(()->{
                try(InputStream in=new FileInputStream(f);OutputStream out=getContentResolver().openOutputStream(dest)){
                    if(out==null)throw new IOException();
                    byte[] buf=new byte[16384];int count;
                    while((count=in.read(buf))!=-1)out.write(buf,0,count);
                    runOnUiThread(()->message("Card saved."));
                }catch(IOException|SecurityException ex){runOnUiThread(()->message("Could not save PNG."));}
            });
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("(function(){const d=document.querySelector('dialog[open]');if(d){d.close();return true}for(const id of ['panel','expanded']){const p=document.getElementById(id);if(p&&!p.hidden){p.querySelector('[data-act=closepanel],[data-act=collapse]')?.click();return true}}return false})()",r->{
            if(!"true".equals(r)){if(web.canGoBack())web.goBack();else finish();}
        });
    }
    boolean isBackground(){return background;}
    void restorePlayback(org.json.JSONObject state){
        if(!isDestroyed()&&web!=null&&web.getUrl()!=null&&trusted(Uri.parse(web.getUrl())))
            web.evaluateJavascript("window.sonaForeground?.("+state.toString()+")",null);
    }
    @Override protected void onPause(){
        background=true;
        if(web!=null&&web.getUrl()!=null&&trusted(Uri.parse(web.getUrl())))
            web.evaluateJavascript("window.sonaBackground?.()",null);
        super.onPause();
    }
    @Override protected void onResume(){
        super.onResume();
        background=false;
        PlaybackService.returnToWeb(this);
    }
    void control(String action,long position){
        if(!isDestroyed()&&web.getUrl()!=null&&trusted(Uri.parse(web.getUrl())))
            web.evaluateJavascript("window.sonaControls?.("+org.json.JSONObject.quote(action)+","+position+")",null);
    }
    @Override protected void onDestroy(){
        PlaybackService.detach(this);
        if(chooser!=null)chooser.onReceiveValue(null);
        web.destroy();io.shutdown();super.onDestroy();
    }
}

