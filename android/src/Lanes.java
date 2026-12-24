package io.danmakugraft.overlaylab;
import java.util.Arrays;

// All rows travel at the same velocity. A lane becomes available when its tail
// has cleared the right edge, regardless of the length of the next comment.
final class Lanes {
    final long[] free;
    final float pxPerMs;
    final int gap;
    int next;
    Lanes(int lanes, float speed, int gap){
        free=new long[Math.max(1,lanes)];
        pxPerMs=speed;this.gap=gap;
    }
    void clear(){Arrays.fill(free,0);next=0;}
    int schedule(long time,float width){
        for(int i=0;i<free.length;i++){
            int n=(next+i)%free.length;
            if(time<free[n])continue;
            next=(n+1)%free.length;
            free[n]=time+(long)Math.ceil((width+gap)/pxPerMs);
            return n;
        }
        return -1;
    }
}
