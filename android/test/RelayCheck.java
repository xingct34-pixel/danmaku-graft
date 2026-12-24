package io.danmakugraft.overlaylab;

import java.io.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import com.google.gson.stream.JsonReader;

// Host test only. Uses the SDK's streaming reader in place of android.util.JsonReader.
public final class RelayCheck {
    public static void main(String[] args)throws Exception {
        List<Shelf.Episode> received;
        try(Reader input=Files.newBufferedReader(Paths.get(args[0]),StandardCharsets.UTF_8)){
            received=new Local().readJson(new JsonReader(input),"file");
        }
        if(received.size()!=1)throw new AssertionError("expected one episode");
        Path dir=Files.createTempDirectory("relay-test-");
        try{
            Shelf.save(dir.toFile(),received);
            Shelf.Episode restored=Shelf.load(dir.toFile()).get(0);
            if(!restored.same(received.get(0))||restored.resumeSec!=received.get(0).resumeSec)
                throw new AssertionError("changed after restart");
            try(OutputStream out=Files.newOutputStream(Paths.get(args[1]))){
                Shelf.exportRelay(out,restored,restored.resumeSec+2.125);
            }
            System.out.println("Round trip through shelf: "+restored.rows.size()+" rows, start "+restored.resumeSec);
        }finally{
            Files.deleteIfExists(dir.resolve("shelf.dgs"));
            Files.deleteIfExists(dir);
        }
    }
}
