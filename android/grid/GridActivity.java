package app.courtvision.local;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.tensorflow.lite.Interpreter;
import org.tensorflow.lite.gpu.CompatibilityList;
import org.tensorflow.lite.gpu.GpuDelegate;

// GridTrackNet, Vincent Korpelshoek (MIT, see packaged notices).
public final class GridActivity extends CourtActivity {
    private static final int W=768, H=432, CELLS=48*27;
    private static final String TAG="CourtGrid";
    // All delegate operations, including release, must stay on this thread.
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy=new AtomicBoolean();
    private volatile boolean closed;
    private WebView view;
    private Interpreter model;
    private GpuDelegate gpu;
    private ByteBuffer weights, input, output;
    private int[] pixels;
    private float[] row;

    @Override protected void attachTracker(WebView web) {
        view=web;
        web.addJavascriptInterface(new Tracker(),"CourtGrid");
    }
    private static ByteBuffer buffer(int count) {
        return ByteBuffer.allocateDirect(count).order(ByteOrder.nativeOrder());
    }
    private void open() throws IOException {
        try(InputStream in=getAssets().open("grid.tflite")) {
            weights=buffer(in.available());
            byte[] buf=new byte[32768];
            int n;
            while((n=in.read(buf))!=-1) weights.put(buf,0,n);
            weights.rewind();
        }
        input=buffer(W*H*15*4);
        output=buffer(CELLS*15*4);
        pixels=new int[W*H*5];
        row=new float[W*15];
        try(CompatibilityList list=new CompatibilityList()) {
            if(list.isDelegateSupportedOnThisDevice()) {
                gpu=new GpuDelegate(list.getBestOptionsForThisDevice());
                model=new Interpreter(weights,new Interpreter.Options().addDelegate(gpu));
            }
        } catch(RuntimeException | LinkageError e) {
            Log.w(TAG,"GPU unavailable", e);
            closeModel();
        }
        if(model==null) cpu();
    }
    private void cpu() {
        weights.rewind();
        model=new Interpreter(weights,new Interpreter.Options().setNumThreads(4).setUseXNNPACK(true));
    }
    private void closeModel() {
        if(model!=null) { model.close(); model=null; }
        if(gpu!=null) { gpu.close(); gpu=null; }
    }
    private String predict(String[] frames) throws IOException {
        if(model==null) open();
        for(int k=0;k<5;k++) {
            byte[] data=Base64.decode(frames[k],Base64.DEFAULT);
            Bitmap b=BitmapFactory.decodeByteArray(data,0,data.length);
            if(b==null || b.getWidth()!=W || b.getHeight()!=H) throw new IOException("Frame size");
            b.getPixels(pixels,k*W*H,W,0,0,W,H);
            b.recycle();
        }
        input.rewind();
        FloatBuffer dst=input.asFloatBuffer();
        for(int y=0;y<H;y++) {
            int j=0;
            for(int x=0;x<W;x++) for(int k=0;k<5;k++) {
                int p=pixels[(k*H+y)*W+x];
                // Match the double channel swap in the reference OpenCV CLI.
                row[j++]=(p&255)/255f;
                row[j++]=((p>>>8)&255)/255f;
                row[j++]=((p>>>16)&255)/255f;
            }
            dst.put(row);
        }
        output.rewind();
        try {
            model.run(input,output);
        } catch(RuntimeException e) {
            if(gpu==null) throw e;
            closeModel();
            cpu();
            input.rewind();
            output.rewind();
            model.run(input,output);
        }
        output.rewind();
        FloatBuffer scores=output.asFloatBuffer();
        StringBuilder json=new StringBuilder("[");
        for(int k=0;k<5;k++) {
            int best=0;
            for(int i=1;i<CELLS;i++)
                if(scores.get(i*15+k*3)>scores.get(best*15+k*3)) best=i;
            int offset=best*15+k*3;
            float confidence=scores.get(offset);
            float x=(best%48+scores.get(offset+1))/48;
            float y=(best/48+scores.get(offset+2))/27;
            if(!Float.isFinite(x+y+confidence)) throw new IOException("Invalid prediction");
            if(k>0) json.append(',');
            json.append('[').append(confidence).append(',').append(x).append(',').append(y).append(']');
        }
        return json.append(']').toString();
    }
    public final class Tracker {
        @JavascriptInterface public boolean submit(int id,String a,String b,String c,String d,String e) {
            if(closed || !busy.compareAndSet(false,true)) return false;
            try {
                worker.execute(()->{
                    long start=android.os.SystemClock.elapsedRealtime();
                    String result="null";
                    try {
                        result=predict(new String[]{a,b,c,d,e});
                    } catch(IOException | RuntimeException | LinkageError | OutOfMemoryError err) {
                        Log.w(TAG,"Falling back to color tracking",err);
                        closeModel();
                    } finally {
                        busy.set(false);
                    }
                    String device=gpu==null?"CPU":"GPU";
                    long ms=android.os.SystemClock.elapsedRealtime()-start;
                    Log.d(TAG,"Batch "+id+" "+device+" "+ms+" ms");
                    String code="window.courtGridResult?.("+id+","+result+",'"+device+"')";
                    if(!closed) view.post(()->{ if(!closed) view.evaluateJavascript(code,null); });
                });
                return true;
            } catch(java.util.concurrent.RejectedExecutionException ex) {
                busy.set(false);
                return false;
            }
        }
    }
    @Override protected void onDestroy() {
        closed=true;
        worker.execute(this::closeModel);
        worker.shutdown();
        super.onDestroy();
    }
}
