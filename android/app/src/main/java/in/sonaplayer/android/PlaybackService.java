package in.sonaplayer.android;

import android.app.*;
import android.content.Intent;
import android.graphics.*;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioFocusRequest;
import android.net.Uri;
import android.webkit.CookieManager;
import java.util.HashMap;
import org.json.JSONArray;
import android.media.session.*;
import android.os.*;
import android.util.Base64;
import java.lang.ref.WeakReference;
import org.json.JSONObject;

public final class PlaybackService extends Service {
    private static final String CHANNEL="music";
    private static WeakReference<MainActivity> owner=new WeakReference<>(null);
    private static PlaybackService running;
    private static JSONObject latest,pending;
    private static final String ORIGIN="https://sona-room-lllqjjx.violetcoil129.chatgpt.site";
    private MediaPlayer nativePlayer;
    private JSONArray queue,played=new JSONArray();
    private int index,repeat,originalIndex;
    private long sleep,nativePosition,nativeDuration;
    private float rate=1,volume=1;
    private boolean nativeMode,prepared,wantPlay;
    private AudioManager audioManager;
    private AudioFocusRequest focus;
    private PowerManager.WakeLock preparingLock;
    private final Runnable nativeTick=new Runnable(){public void run(){
        if(!nativeMode)return;
        if(sleep>0&&System.currentTimeMillis()>=sleep){sleep=0;nativePause();}
        nativeState();timer.postDelayed(this,1500);
    }};
    private MediaSession session;
    private String previous="";
    private final Handler timer=new Handler(Looper.getMainLooper());
    private final Runnable expire=()->{if(!nativeMode&&latest!=null&&!latest.optBoolean("playing"))stopSelf();};

    static void detach(MainActivity activity){
        if(owner.get()!=activity)return;
        owner.clear();
        latest=null;pending=null;
        activity.stopService(new Intent(activity,PlaybackService.class));
    }

    static void report(MainActivity activity,String data){
        if(activity.isDestroyed()||data==null||data.length()>2000000)return;
        try{
            JSONObject event=new JSONObject(data);
            if("background".equals(event.optString("type"))){
                if(!activity.isBackground()){event.put("playing",true);activity.restorePlayback(event);return;}
                owner=new WeakReference<>(activity);
                if(running!=null){running.beginNative(event);}
                else {pending=event;latest=event;latest.put("playing",true);activity.startForegroundService(new Intent(activity,PlaybackService.class));}
                return;
            }
            if((running!=null&&running.nativeMode)||pending!=null)return;
            if(!event.has("id")){detach(activity);return;}
            latest=event;
            owner=new WeakReference<>(activity);
            if(running!=null)running.publish();
            else if(event.optBoolean("playing"))
                activity.startForegroundService(new Intent(activity,PlaybackService.class));
        }catch(Exception e){android.util.Log.w("Sona","Cannot update media controls",e);
            if(pending!=null){try{pending.put("playing",true);activity.restorePlayback(pending);}catch(Exception ignored){}pending=null;}
        }
    }

    private void send(String action,long time){
        if(nativeMode){
            switch(action){
                case "play":nativePlay();break;
                case "pause":nativePause();break;
                case "next":advance(false);break;
                case "prev":if(currentPosition()>3000)nativeSeek(0);else move((index-1+queue.length())%queue.length(),0);break;
                case "seek":nativeSeek(time);break;
            }
            return;
        }
        MainActivity activity=owner.get();
        if(activity!=null)activity.control(action,time);
        else stopSelf();
    }

    @Override public void onCreate(){
        super.onCreate();
        running=this;
        NotificationChannel channel=new NotificationChannel(CHANNEL,"Music playback",NotificationManager.IMPORTANCE_LOW);
        channel.setSound(null,null);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        session=new MediaSession(this,"Sona");
        session.setCallback(new MediaSession.Callback(){
            public void onPlay(){send("play",0);}
            public void onPause(){send("pause",0);}
            public void onStop(){send("pause",0);if(!nativeMode)stopSelf();}
            public void onSkipToNext(){send("next",0);}
            public void onSkipToPrevious(){send("prev",0);}
            public void onSeekTo(long ms){send("seek",Math.max(0,ms));}
        });
        session.setSessionActivity(PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS|MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setActive(true);
        audioManager=getSystemService(AudioManager.class);
        preparingLock=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Sona:PrepareTrack");
        preparingLock.setReferenceCounted(false);
        focus=new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attributes()).setOnAudioFocusChangeListener(change->{
                if(nativeMode&&change<0)nativePause();
            },timer).build();
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent!=null&&intent.getAction()!=null)send(intent.getAction(),0);
        if(pending!=null){JSONObject b=pending;pending=null;
            MainActivity a=owner.get();
            if(a!=null&&a.isBackground())beginNative(b);
            else if(a!=null){try{b.put("playing",true);}catch(Exception ignored){}a.restorePlayback(b);}
        }
        if(latest==null)stopSelf();
        else publish();
        return START_NOT_STICKY;
    }
    private Notification.Action button(int icon,String label,String action){
        PendingIntent command=PendingIntent.getService(this,0,new Intent(this,PlaybackService.class)
            .setAction(action),PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(icon,label,command).build();
    }

    private void publish(){
        JSONObject s=latest;if(s==null||session==null)return;
        boolean play=s.optBoolean("playing");
        long duration=s.optLong("duration"),position=Math.max(0,s.optLong("position"));
        if(duration>0)position=Math.min(position,duration);
        long actions=PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|
            PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        if(duration>0)actions|=PlaybackState.ACTION_SEEK_TO;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .setState(play?(nativeMode&&!prepared?PlaybackState.STATE_BUFFERING:PlaybackState.STATE_PLAYING):PlaybackState.STATE_PAUSED,
                position,play?(float)s.optDouble("rate",1):0,SystemClock.elapsedRealtime()).build());
        String title=s.optString("title","Sona"),artist=s.optString("artist"),album=s.optString("album"),cover=s.optString("cover");
        String signature=s.optString("id")+"|"+title+"|"+artist+"|"+album+"|"+duration+"|"+play+"|"+cover.hashCode();
        if(previous.equals(signature))return;
        timer.removeCallbacks(expire);
        if(!play&&!nativeMode)timer.postDelayed(expire,600000);
        Bitmap image=null;
        if(!cover.isEmpty())try{
            byte[] bytes=Base64.decode(cover,Base64.DEFAULT);
            BitmapFactory.Options bounds=new BitmapFactory.Options();
            bounds.inJustDecodeBounds=true;
            BitmapFactory.decodeByteArray(bytes,0,bytes.length,bounds);
            if(bounds.outWidth==288&&bounds.outHeight==288)image=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
        }catch(IllegalArgumentException ignored){}
        if(image==null)image=BitmapFactory.decodeResource(getResources(),R.drawable.sona_badge);
        MediaMetadata.Builder meta=new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE,title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST,artist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM,album)
            .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,image);
        if(duration>0)meta.putLong(MediaMetadata.METADATA_KEY_DURATION,duration);
        session.setMetadata(meta.build());
        Notification.Builder notification=new Notification.Builder(this,CHANNEL)
            .setContentTitle(title).setContentText(artist).setLargeIcon(image)
            .setSmallIcon(R.drawable.sona_notification).setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_TRANSPORT)
            .setShowWhen(false).setOngoing(play).setContentIntent(session.getController().getSessionActivity())
            .addAction(button(android.R.drawable.ic_media_previous,"Previous","prev"))
            .addAction(play?button(android.R.drawable.ic_media_pause,"Pause","pause"):button(android.R.drawable.ic_media_play,"Play","play"))
            .addAction(button(android.R.drawable.ic_media_next,"Next","next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
            ;
        if(Build.VERSION.SDK_INT>=31)notification.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        Notification note=notification.build();
        if(Build.VERSION.SDK_INT>=29)startForeground(21,note,android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(21,note);
        previous=signature;
    }
    private static AudioAttributes attributes(){
        return new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    }
    private boolean validUrl(String url){
        Uri u=Uri.parse(url);
        return "https".equals(u.getScheme())&&Uri.parse(ORIGIN).getAuthority().equals(u.getAuthority())
            &&u.getPath()!=null&&u.getPath().matches("/api/music/audio/[a-f0-9-]+");
    }
    private long currentPosition(){
        try{if(prepared&&nativePlayer!=null)return nativePlayer.getCurrentPosition();}catch(Exception ignored){}
        return nativePosition;
    }
    private void beginNative(JSONObject b){
        try{
            JSONArray q=b.getJSONArray("queue");int i=b.getInt("index");
            if(q.length()==0||q.length()>2000||i<0||i>=q.length()||!validUrl(q.getJSONObject(i).optString("url")))throw new Exception("Unsupported track");
            queue=q;index=i;originalIndex=i;repeat=b.optInt("repeat");sleep=b.optLong("sleep");
            rate=(float)Math.max(.5,Math.min(2,b.optDouble("rate",1)));
            volume=(float)Math.max(0,Math.min(1,b.optDouble("volume",1)));
            nativeMode=true;played=new JSONArray();latest=b;
            // Enter the foreground before preparing network audio.
            wantPlay=true;nativePosition=b.optLong("position");nativeDuration=b.optLong("duration");
            nativeState();move(i,nativePosition);
            timer.removeCallbacks(nativeTick);timer.postDelayed(nativeTick,1500);
        }catch(Exception e){
            releaseNative();nativeMode=false;
            MainActivity a=owner.get();
            try{b.put("playing",true);}catch(Exception ignored){}
            if(a!=null)a.restorePlayback(b);
        }
    }
    private void unlockPreparation(){if(preparingLock!=null&&preparingLock.isHeld())preparingLock.release();}
    private void releasePlayer(){
        unlockPreparation();prepared=false;
        if(nativePlayer!=null){try{nativePlayer.release();}catch(Exception ignored){}nativePlayer=null;}
    }
    private void releaseNative(){
        timer.removeCallbacks(nativeTick);releasePlayer();
        if(audioManager!=null&&focus!=null)audioManager.abandonAudioFocusRequest(focus);
        nativeMode=false;
    }
    static void returnToWeb(MainActivity a){
        if(pending!=null&&owner.get()==a){JSONObject b=pending;pending=null;try{b.put("playing",true);}catch(Exception ignored){}a.restorePlayback(b);}
        PlaybackService r=running;
        if(r==null||!r.nativeMode||owner.get()!=a)return;
        JSONObject state=r.snapshot();
        r.releaseNative();r.previous="";
        if(latest!=null)try{latest.put("playing",false);r.publish();}catch(Exception ignored){}
        a.restorePlayback(state);
    }
    private JSONObject snapshot(){
        JSONObject state=new JSONObject();
        try{JSONObject t=queue.getJSONObject(index);
            state.put("id",t.optString("id"));state.put("index",t.optInt("index",index));
            state.put("position",currentPosition());state.put("playing",wantPlay);state.put("played",played);state.put("sleep",sleep);
        }catch(Exception ignored){}
        return state;
    }
    private void nativeState(){
        if(!nativeMode||queue==null)return;
        try{
            JSONObject t=queue.getJSONObject(index),state=new JSONObject();
            for(String field:new String[]{"id","title","artist","album"})state.put(field,t.optString(field));
            state.put("position",currentPosition());state.put("duration",nativeDuration);
            state.put("playing",wantPlay);state.put("rate",rate);
            if(latest!=null&&t.optString("id").equals(latest.optString("id")))state.put("cover",latest.optString("cover"));
            latest=state;publish();
        }catch(Exception ignored){}
    }
    private void move(int target,long position){
        releasePlayer();index=target;nativePosition=Math.max(0,position);
        JSONObject t=queue.optJSONObject(index);
        if(t==null||!validUrl(t.optString("url"))){wantPlay=false;nativeDuration=0;nativeState();return;}
        nativeDuration=t.optLong("duration");wantPlay=true;
        String url=t.optString("url");
        try{
            MediaPlayer m=new MediaPlayer();nativePlayer=m;
            m.setAudioAttributes(attributes());m.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);
            HashMap<String,String> headers=new HashMap<>();
            headers.put("android-allow-cross-domain-redirect","0");
            String cookies=CookieManager.getInstance().getCookie(url);
            if(cookies!=null&&!cookies.isEmpty())headers.put("Cookie",cookies);
            m.setDataSource(this,Uri.parse(url),headers);
            m.setOnPreparedListener(mp->{
                if(mp!=nativePlayer||!nativeMode)return;
                prepared=true;nativeDuration=mp.getDuration();mp.setVolume(volume,volume);
                if(nativePosition>0)mp.seekTo(Math.min(nativePosition,Math.max(0,nativeDuration-1)),MediaPlayer.SEEK_CLOSEST);
                if(wantPlay)nativePlay();else nativeState();
                unlockPreparation();
            });
            m.setOnCompletionListener(mp->{if(mp==nativePlayer&&nativeMode)advance(true);});
            m.setOnErrorListener((mp,what,extra)->{
                if(mp==nativePlayer&&nativeMode){nativePosition=currentPosition();releasePlayer();wantPlay=false;nativeState();}
                return true;
            });
            if(preparingLock!=null)preparingLock.acquire(30000L);
            m.prepareAsync();nativeState();
        }catch(Exception e){releasePlayer();wantPlay=false;nativeState();android.util.Log.w("Sona","Background track unavailable",e);}
    }
    private void nativePlay(){
        wantPlay=true;
        if(nativePlayer==null){move(index,nativePosition);return;}
        if(!prepared){nativeState();return;}
        if(audioManager.requestAudioFocus(focus)!=AudioManager.AUDIOFOCUS_REQUEST_GRANTED){wantPlay=false;nativeState();return;}
        try{
            nativePlayer.start();
            if(rate!=1)nativePlayer.setPlaybackParams(nativePlayer.getPlaybackParams().setSpeed(rate));
            String id=queue.getJSONObject(index).optString("id");
            if((index!=originalIndex||played.length()>0)&&(played.length()==0||!id.equals(played.optString(played.length()-1))))played.put(id);
        }catch(Exception e){wantPlay=false;}
        nativeState();
    }
    private void nativePause(){
        nativePosition=currentPosition();wantPlay=false;
        try{if(prepared&&nativePlayer!=null)nativePlayer.pause();}catch(Exception ignored){}
        if(audioManager!=null&&focus!=null)audioManager.abandonAudioFocusRequest(focus);
        nativeState();
    }
    private void nativeSeek(long time){
        nativePosition=Math.max(0,nativeDuration>0?Math.min(time,nativeDuration):time);
        if(prepared&&nativePlayer!=null)try{nativePlayer.seekTo(nativePosition,MediaPlayer.SEEK_CLOSEST);}catch(Exception ignored){}
        nativeState();
    }
    private void advance(boolean automatic){
        if(automatic&&(sleep==-1||(sleep>0&&System.currentTimeMillis()>=sleep))){sleep=0;nativePause();nativeSeek(0);return;}
        if(automatic&&repeat==2){move(index,0);return;}
        if(automatic&&index+1>=queue.length()&&repeat==0){nativePause();nativeSeek(0);return;}
        int next=(index+1)%queue.length();
        if(!validUrl(queue.optJSONObject(next).optString("url"))){nativePause();move(next,0);return;}
        move(next,0);
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onDestroy(){
        timer.removeCallbacksAndMessages(null);
        running=null;
        releaseNative();
        if(session!=null)session.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}

