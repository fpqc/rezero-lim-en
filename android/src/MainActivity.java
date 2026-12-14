package org.rezelos.story;

import android.app.Activity;
import android.app.AlertDialog;
import android.provider.DocumentsContract;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.util.Log;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.util.Locale;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private volatile AssetCatalog catalog;
    private boolean offered;
    private boolean restartPending;
    private void offerRestart(){
        if(!restartPending || !resumed || abandoned || isFinishing() ||
            busy || panel!=null || !hasWindowFocus()) return;
        restartPending=false;
        new AlertDialog.Builder(this).setTitle("Game updated.")
            .setMessage("Restart the game to return to the home screen and apply the update. If you wait, it will apply next time you open the app.")
            .setPositiveButton("Restart to apply",(d,w)->{
                if(abandoned || isFinishing() || busy || panel!=null) return;
                String oldDigest=catalog.sha;
                loadViewer();
                if(!catalog.sha.equals(oldDigest)) offered=false;
                web.reload();
            })
            .setNegativeButton("Wait until later",null).show();
    }
    private boolean updateAvailable(){return Installer.hd(root) && !catalog.current(root);}
    private void offerMovies(){
        if(offered || !updateAvailable() || panel!=null || isFinishing()) return;
        offered=true;
        android.content.SharedPreferences prefs=getSharedPreferences("packs",MODE_PRIVATE);
        if(catalog.sha.equals(prefs.getString("later",""))) return;
        Runnable later=()->prefs.edit().putString("later",catalog.sha).apply();
        new AlertDialog.Builder(this).setTitle("HD movie update available")
            .setMessage(catalog.label()+". Keep playing with your installed movies or update now. You can update later in Settings → Additional Options → Update HD movies.")
            .setPositiveButton("Update…",(d,w)->setup(null))
            .setNegativeButton("Later",(d,w)->later.run()).setOnCancelListener(d->later.run()).show();
    }
    private static final int PICK=10;
    private static final int WHITE=0xfff9f6ff, SOFT=0xffd5cce4, GOLD=0xfff8d69b;
    private static final java.util.concurrent.ExecutorService WORK=Executors.newSingleThreadExecutor();
    private File root;
    private FrameLayout container;
    private WebView web;
    private GameClient client;
    private boolean launchedFromPack;
    private ScrollView panel;
    private LinearLayout column;
    private TextView status,amount;
    private ProgressBar bar;
    private Button cancel;
    private volatile Installer job;
    private volatile boolean busy,abandoned,resumed;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        root=getFilesDir();
        File previous=new File(root,"hd-previous");
        if(!new File(root,Installer.HD).exists() && previous.isDirectory())
            previous.renameTo(new File(root,Installer.HD));
        catalog=AssetCatalog.bundled(getAssets());
        container=new FrameLayout(this);
        container.setBackgroundColor(Color.BLACK);
        setContentView(container);
        immersive();
        if (Installer.ready(root)) game(); else setup(null);
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
    @Override public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) {immersive();offerRestart();}
    }
    private int dp(int value) {return Math.round(getResources().getDisplayMetrics().density*value);}
    private void add(View child,int height,int margin) {
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,height);
        lp.topMargin=dp(margin);
        column.addView(child,lp);
    }
    private TextView text(String message,int size,int color,int margin) {
        TextView label=new TextView(this);
        label.setText(message);
        label.setTextColor(color);
        label.setTextSize(size);
        label.setLineSpacing(0,1.13f);
        add(label,-2,margin);
        return label;
    }
    private Button button(String title,boolean primary,View.OnClickListener action) {
        Button b=new Button(this);
        b.setText(title);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTextColor(action==null?0xffa49bb5:primary?0xff261535:WHITE);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setEnabled(action!=null);
        b.setOnClickListener(action);
        GradientDrawable bg=new GradientDrawable();
        bg.setCornerRadius(dp(15));
        bg.setColor(primary?0xffe4ccff:0x24ffffff);
        if(!primary)bg.setStroke(dp(1),0x44ffffff);
        b.setBackground(bg);
        add(b,dp(56),14);
        return b;
    }

    private void page(String title) {
        if (panel!=null) container.removeView(panel);
        panel=new ScrollView(this);
        panel.setFillViewport(true);
        panel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            new int[]{0xff443166,0xff211831,0xff120e20}));
        column=new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER_VERTICAL);
        int inset=Math.max(dp(28),(getResources().getDisplayMetrics().widthPixels-dp(460))/2);
        column.setPadding(inset,dp(56),inset,dp(48));
        panel.addView(column);
        container.addView(panel);
        TextView brand=text("✦   Re:ZERO LIM Archive",12,GOLD,0);
        brand.setLetterSpacing(.12f);
        text(title,34,WHITE,18).setTypeface(Typeface.SERIF,Typeface.BOLD);
    }

    private void setup(String message) {
        boolean installed=Installer.ready(root);
        page(installed?"Game data":"Set up your library");
        if (message!=null) text(message,15,0xffffc6bd,12);
        if (!installed) {
            text("Choose how to install the game. English translations are included in the app.",16,SOFT,12);
            text("Online install",18,WHITE,28).setTypeface(Typeface.DEFAULT_BOLD);
            text("Get v1.2 from GitHub. Wi-Fi recommended. Allow 7.1 GB free during setup and 3.9 GB once installed.",14,SOFT,5);
            button("Download original assets  ·  3.05 GB",true,v->start(null,false));
        }
        if(Installer.loose(root)){
            if(!new File(root,Pack.NAME).exists() || client!=null && !client.packed()){
                text("Your original files stay in place until you choose to convert them. Conversion needs 4 GB free and removes verified originals automatically. HD movies stay separate.",15,SOFT,16);
                button("Convert installed assets",true,v->start(null,false,"convert"));
            } else if(launchedFromPack){
                text("Some loose files remain. Finish removing verified originals without changing saves, settings or HD movies.",15,SOFT,16);
                button("Finish cleanup",false,v->new AlertDialog.Builder(this)
                    .setTitle("Delete verified loose game files?")
                    .setMessage("Older versions need these files. Keep them if you plan to downgrade.")
                    .setNegativeButton("Keep files",null)
                    .setPositiveButton("Remove", (d,w)->start(null,false,"cleanup")).show());
            } else text("Restart to play from the pack before removing old files.",15,SOFT,16);
        }
        if (!Installer.hd(root) || updateAvailable()) {
        text(updateAvailable()?"Update HD movies":installed?"Original movies installed":"Offline install",18,WHITE,24).setTypeface(Typeface.DEFAULT_BOLD);
        text(installed?"Download over Wi-Fi or choose the HD or full ZIP. Allow 1.8 GB free. Your story progress stays on this device.":
            "Choose the single mobile ZIP. The full archive installs the base game and HD movies together. Allow 5.7 GB free in addition to the ZIP.",14,SOFT,5);
        button("Choose local archive",false,v->{
            Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            startActivityForResult(i,PICK);
        });
        if (installed) {
            button("Download "+catalog.label(),true,v->start(null,true));
        }
        }
        if (installed) button("Return to game",false,v->game());
    }
    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        if (request==PICK && result==RESULT_OK && data!=null && data.getData()!=null)
            start(data.getData(),false);
    }

    private void progress(String label,long done,long total) {
        runOnUiThread(()->{
            if (abandoned || !busy) return;
            status.setText(label);
            bar.setIndeterminate(total==0);
            if (total>0) bar.setProgress((int)(1000*done/total));
            amount.setText(total>1?String.format(Locale.US,"%.0f MB / %.0f MB    ·    %d%%",
                done/1e6,total/1e6,100*done/total):"");
        });
    }

    private void start(Uri local,boolean downloadHd) {start(local,downloadHd,"");}
    private void start(Uri local,boolean downloadHd,String task) {
        if (busy) return;
        busy=true;
        page(!task.isEmpty()?"Game data":local!=null?"Installing from ZIP":downloadHd?"Downloading HD movies":"Installing original assets");
        status=text("Preparing installation…",18,WHITE,28);
        bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(GOLD));
        add(bar,dp(18),14);
        amount=text("",14,GOLD,6);
        text(!task.isEmpty()?"Keep the app open during verification. Your saves and settings are unchanged.":local!=null?"Keep the app open while we unpack and verify your files. You can choose whether to keep the archive when setup finishes.":
            downloadHd?"Keep the app open while we verify the movies. Interrupted HD downloads restart from the beginning.":
            "Keep the app open. If the original download stops, choose Download again to resume.",15,SOFT,18);
        cancel=button("Cancel",false,v->cancel());
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WORK.execute(()->{
            String error=null;
            try {
                job=new Installer(root,name->name.equals("hd.tsv")?new ByteArrayInputStream(catalog.inventory):getAssets().open(name.equals("legacy-hd.tsv")?"hd.tsv":name),this::progress);
                job.catalog=catalog;
                if (abandoned) return;
                if (task.equals("convert")) job.convert(client::activate);
                else if (task.equals("cleanup")) job.reclaim();
                else if (local==null && !downloadHd) job.install(null);
                else try (InputStream input=downloadHd?openHd():getContentResolver().openInputStream(local)) {
                    if (input==null) throw new IOException("Could not open the selected file.");
                    job.install(input);
                }
            } catch (Exception | LinkageError e) {
                Log.e("Rezelos","Asset setup",e);
                error=job!=null && job.cancelled?"Installation cancelled.":
                    e instanceof IOException && e.getMessage()!=null ? e.getMessage() : "Installation failed. Check the archive and available space.";
            } finally {job=null;}
            String result=error;
            runOnUiThread(()->{
                if (abandoned) return;
                busy=false;
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                if (result!=null) setup(result);
                else if(task.equals("convert")) game();
                else if (local!=null) archiveChoice(local);
                else game();
            });
        });
    }

    private void archiveChoice(Uri local) {
        cancel.setVisibility(View.GONE);
        // Keep the picker grant temporary. Only the selected document can be removed.
        AlertDialog dialog=new AlertDialog.Builder(this)
            .setTitle("Installation complete")
            .setMessage("Keep the selected ZIP for troubleshooting or reinstalling? Deleting it removes the original archive from its location, including cloud storage if selected. Your installed game is safe.")
            .setPositiveButton("Keep archive",(d,w)->game())
            .setNegativeButton("Delete archive",(d,w)->{
                status.setText("Removing archive…");
                busy=true;
                WORK.execute(()->{
                    boolean deleted=false;
                    try {
                        if (DocumentsContract.isDocumentUri(this,local))
                            deleted=DocumentsContract.deleteDocument(getContentResolver(),local);
                    } catch (Exception e) {
                        Log.w("Rezelos","Archive deletion unavailable",e);
                    }
                    String message=deleted?"Archive deleted.":"Could not delete the archive. You can remove it in Files.";
                    runOnUiThread(()->{
                        if (abandoned) return;
                        busy=false;
                        Toast.makeText(this,message,Toast.LENGTH_LONG).show();
                        game();
                    });
                });
            })
            .setOnCancelListener(d->game())
            .show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).requestFocus();
    }

    private InputStream openHd() throws IOException {

        URLConnection conn=new URL(catalog.url).openConnection();
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(30000);
        return conn.getInputStream();
    }
    private void cancel() {
        Installer current=job;
        if(current!=null) current.cancelled=true;
        cancel.setEnabled(false);
        cancel.setText("Cancelling…");
    }

    final class Controls {
        @JavascriptInterface public boolean isResumed() {return resumed;}
        @JavascriptInterface public void exitGame() {
            runOnUiThread(()->{
                if (resumed && !abandoned && !busy && panel==null && web!=null) finishAndRemoveTask();
            });
        }
        @JavascriptInterface public void reloadGame() {
            runOnUiThread(()->{if (!abandoned && !busy && web!=null) web.reload();});
        }
        @JavascriptInterface public void movie(boolean landscape) {
            runOnUiThread(()->{
                if (!abandoned) setRequestedOrientation(landscape?
                    ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            });
        }
        @JavascriptInterface public boolean hdUpdate(){return updateAvailable();}
        @JavascriptInterface public boolean hasLooseFiles(){return Installer.loose(root);}
        @JavascriptInterface public void homeReady(){
            runOnUiThread(()->{
                if(client==null || abandoned) return;
                if(client.packed()) launchedFromPack=true;
                client.updates.ready(()->runOnUiThread(()->{
                    restartPending=true;
                    offerRestart();
                }));
                offerMovies();
            });
        }
        @JavascriptInterface public void packs() {
            runOnUiThread(()->{if (!abandoned && !busy && (!Installer.hd(root) || updateAvailable() || Installer.loose(root))) setup(null);});
        }
    }

    @SuppressWarnings("SetJavaScriptEnabled")
    private void game() {
        if (panel!=null) {container.removeView(panel);panel=null;}
        if (web!=null) {
            if(Installer.hd(root)) web.evaluateJavascript("window.dispatchEvent(new Event('moviesinstalled'))",null);
            offerRestart();
            return;
        }
        web=new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Match the movie backdrop while WebView waits for the first frame.
        web.setWebChromeClient(new WebChromeClient() {
            @Override public Bitmap getDefaultVideoPoster() {
                Bitmap poster=Bitmap.createBitmap(1,1,Bitmap.Config.ARGB_8888);
                poster.eraseColor(Color.BLACK);
                return poster;
            }
        });
        client=new GameClient(getAssets(),root);
        loadViewer();
        web.setWebViewClient(client);
        web.addJavascriptInterface(new Controls(),"RezelosMobile");
        container.addView(web);
        web.loadUrl(GameClient.HOME);
    }

    private void loadViewer(){
        // Keep the open pack and WebView, but reselect the signed files before navigation.
        Hotfix next=new Hotfix(getAssets(),root);
        byte[] updated=next.get("asset-packs.json");
        catalog=AssetCatalog.bundled(getAssets());
        if(updated!=null) {
            try { catalog=new AssetCatalog(updated); }
            catch(Exception e) { Log.w("Rezelos","Ignoring invalid pack manifest",e); }
        }
        client.updates=next;
    }

    @Override public void onBackPressed() {
        if (busy) {cancel();return;}
        if (panel!=null && web!=null) {game();return;}
        super.onBackPressed();
    }
    // WebView.onPause() alone leaves HTML audio playing behind other apps.
    private void notifyActivityState() {
        web.evaluateJavascript("window.dispatchEvent(new Event('activitystatechange'))",null);
    }
    @Override protected void onPause() {
        resumed=false;
        if(web!=null) {notifyActivityState();web.onPause();}
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        resumed=true;
        if(web!=null) {web.onResume();notifyActivityState();}
        offerRestart();
    }
    @Override protected void onDestroy() {
        abandoned=true;
        if (job!=null)job.cancelled=true;
        if (web!=null) {container.removeView(web);web.destroy();}
        if(client!=null) client.close();
        super.onDestroy();
    }
}
