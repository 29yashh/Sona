package in.sonaplayer.android;

import android.app.*;
import android.content.Intent;
import android.graphics.*;
import android.media.MediaMetadata;
import android.media.session.*;
import android.os.*;
import android.util.Base64;
import java.lang.ref.WeakReference;
import org.json.JSONObject;

public final class PlaybackService extends Service {
    private static final String CHANNEL="music";
    private static WeakReference<MainActivity> owner=new WeakReference<>(null);
    private static PlaybackService running;
    private static JSONObject latest;
    private MediaSession session;
    private String previous="";
    private final Handler timer=new Handler(Looper.getMainLooper());
    private final Runnable expire=()->{if(latest!=null&&!latest.optBoolean("playing"))stopSelf();};

    static void detach(MainActivity activity){
        if(owner.get()!=activity)return;
        owner.clear();
        latest=null;
        activity.stopService(new Intent(activity,PlaybackService.class));
    }

    static void report(MainActivity activity,String data){
        if(activity.isDestroyed()||data==null||data.length()>250000)return;
        try{
            JSONObject event=new JSONObject(data);
            if(!event.has("id")){detach(activity);return;}
            latest=event;
            owner=new WeakReference<>(activity);
            if(running!=null)running.publish();
            else if(event.optBoolean("playing"))
                activity.startForegroundService(new Intent(activity,PlaybackService.class));
        }catch(Exception e){android.util.Log.w("Sona","Cannot update media controls",e);}
    }

    private void send(String action,long time){
        MainActivity activity=owner.get();
        if(activity!=null)activity.control(action,time);
        else stopSelf();
    }

    @Override public void onCreate(){
        super.onCreate();
        running=this;
        NotificationChannel channel=new NotificationChannel(CHANNEL,"Music playback",NotificationManager.IMPORTANCE_LOW);
        channel.setSound(null,null);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        session=new MediaSession(this,"Sona");
        session.setCallback(new MediaSession.Callback(){
            public void onPlay(){send("play",0);}
            public void onPause(){send("pause",0);}
            public void onStop(){send("pause",0);stopSelf();}
            public void onSkipToNext(){send("next",0);}
            public void onSkipToPrevious(){send("prev",0);}
            public void onSeekTo(long ms){send("seek",Math.max(0,ms));}
        });
        session.setSessionActivity(PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT));
        session.setActive(true);
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent!=null&&intent.getAction()!=null)send(intent.getAction(),0);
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
        JSONObject s=latest;
        boolean play=s.optBoolean("playing");
        long duration=s.optLong("duration"),position=Math.max(0,s.optLong("position"));
        long actions=PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_PLAY_PAUSE|
            PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_PREVIOUS;
        if(duration>0)actions|=PlaybackState.ACTION_SEEK_TO;
        session.setPlaybackState(new PlaybackState.Builder().setActions(actions)
            .setState(play?PlaybackState.STATE_PLAYING:PlaybackState.STATE_PAUSED,
                position,play?(float)s.optDouble("rate",1):0,SystemClock.elapsedRealtime()).build());
        String title=s.optString("title","Sona"),artist=s.optString("artist"),album=s.optString("album"),cover=s.optString("cover");
        String signature=s.optString("id")+"|"+title+"|"+artist+"|"+album+"|"+duration+"|"+play+"|"+cover.hashCode();
        if(previous.equals(signature))return;
        timer.removeCallbacks(expire);
        if(!play)timer.postDelayed(expire,600000);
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
        Notification note=new Notification.Builder(this,CHANNEL)
            .setContentTitle(title).setContentText(artist).setLargeIcon(image)
            .setSmallIcon(R.drawable.sona_notification).setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC).setCategory(Notification.CATEGORY_TRANSPORT)
            .setShowWhen(false).setOngoing(play).setContentIntent(session.getController().getSessionActivity())
            .addAction(button(android.R.drawable.ic_media_previous,"Previous","prev"))
            .addAction(play?button(android.R.drawable.ic_media_pause,"Pause","pause"):button(android.R.drawable.ic_media_play,"Play","play"))
            .addAction(button(android.R.drawable.ic_media_next,"Next","next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2))
            .build();
        startForeground(21,note);
        previous=signature;
    }
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onDestroy(){
        timer.removeCallbacksAndMessages(null);
        running=null;
        session.release();
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
