package com.mafia.arabicgame;

import android.content.res.AssetManager;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "LocalGameServer")
public class LocalGameServerPlugin extends Plugin {
    private static final String TAG = "LocalGameServer";
    private static volatile LocalGameServerPlugin activeInstance;
    private static volatile String pendingDeepLinkUrl = null;
    private ServerSocket serverSocket;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    public static void deliverDeepLink(String url) {
        pendingDeepLinkUrl = url;
        LocalGameServerPlugin inst = activeInstance;
        if (inst != null) {
            JSObject data = new JSObject();
            data.put("url", url);
            inst.notifyListeners("deepLink", data);
        }
    }

    @PluginMethod
    public void getPendingDeepLink(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("url", pendingDeepLinkUrl != null ? pendingDeepLinkUrl : "");
        pendingDeepLinkUrl = null;
        call.resolve(ret);
    }
    private ExecutorService executor;
    private volatile boolean running = false;
    private int currentPort = 8080;

    // Latest sanitized JSON state per playerId (pushed from Host JS engine)
    private final ConcurrentHashMap<String, String> playerStates = new ConcurrentHashMap<>();
    // Pending RPC responses (requestId -> CompletableFuture<String>)
    private final ConcurrentHashMap<String, CompletableFuture<String>> pendingAcks = new ConcurrentHashMap<>();
    // Track kicked players
    private final ConcurrentHashMap<String, String> kickedPlayers = new ConcurrentHashMap<>();

    @PluginMethod
    public void startServer(PluginCall call) {
        int port = call.getInt("port", 8080);
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            JSObject ret = new JSObject();
            String ip = detectLocalIp();
            ret.put("running", true);
            ret.put("ip", ip);
            ret.put("port", currentPort);
            ret.put("url", "http://" + ip + ":" + currentPort);
            call.resolve(ret);
            return;
        }

        try {
            serverSocket = new ServerSocket(port);
            currentPort = serverSocket.getLocalPort();
            running = true;
            playerStates.clear();
            kickedPlayers.clear();
            executor = Executors.newCachedThreadPool();

            executor.submit(() -> {
                while (running && serverSocket != null && !serverSocket.isClosed()) {
                    try {
                        Socket client = serverSocket.accept();
                        executor.submit(() -> handleClient(client));
                    } catch (IOException e) {
                        if (running) Log.e(TAG, "Accept error", e);
                    }
                }
            });

            String ip = detectLocalIp();
            JSObject ret = new JSObject();
            ret.put("running", true);
            ret.put("ip", ip);
            ret.put("port", currentPort);
            ret.put("url", "http://" + ip + ":" + currentPort);
            call.resolve(ret);
        } catch (IOException e) {
            Log.e(TAG, "Failed to start local server", e);
            call.reject("تعذر تشغيل السيرفر المحلي على المنفذ " + port + ": " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopServer(PluginCall call) {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {}
        if (executor != null) executor.shutdownNow();
        playerStates.clear();
        kickedPlayers.clear();
        call.resolve();
    }

    @PluginMethod
    public void pushPlayerState(PluginCall call) {
        String playerId = call.getString("playerId");
        String stateJson = call.getString("stateJson");
        if (playerId != null && stateJson != null) {
            playerStates.put(playerId, stateJson);
            kickedPlayers.remove(playerId);
        }
        call.resolve();
    }

    @PluginMethod
    public void markPlayerKicked(PluginCall call) {
        String playerId = call.getString("playerId");
        String message = call.getString("message", "قام المدير بإخراجك من الغرفة.");
        if (playerId != null) {
            kickedPlayers.put(playerId, message);
            playerStates.remove(playerId);
        }
        call.resolve();
    }

    @PluginMethod
    public void resolveAction(PluginCall call) {
        String requestId = call.getString("requestId");
        String responseJson = call.getString("responseJson", "{\"ok\":true}");
        if (requestId != null) {
            CompletableFuture<String> fut = pendingAcks.remove(requestId);
            if (fut != null) fut.complete(responseJson);
        }
        call.resolve();
    }

    private void handleClient(Socket socket) {
        try {
            socket.setSoTimeout(8000);
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = socket.getOutputStream();

            // Read HTTP request headers
            ByteArrayOutputStream headerBuf = new ByteArrayOutputStream();
            int prev = -1, curr;
            int headerEndCount = 0;
            while ((curr = in.read()) != -1) {
                headerBuf.write(curr);
                if ((prev == '\r' && curr == '\n')) {
                    headerEndCount++;
                    if (headerEndCount == 2) break;
                } else if (curr != '\r') {
                    headerEndCount = 0;
                }
                prev = curr;
                if (headerBuf.size() > 32768) break;
            }

            String headerStr = headerBuf.toString("UTF-8");
            if (headerStr.isEmpty()) {
                socket.close();
                return;
            }

            String[] lines = headerStr.split("\r\n");
            String[] reqLine = lines[0].split(" ");
            if (reqLine.length < 2) {
                socket.close();
                return;
            }

            String method = reqLine[0];
            String fullPath = reqLine[1];
            String path = fullPath;
            String query = "";
            int qIdx = fullPath.indexOf('?');
            if (qIdx >= 0) {
                path = fullPath.substring(0, qIdx);
                query = fullPath.substring(qIdx + 1);
            }

            int contentLength = 0;
            for (int i = 1; i < lines.length; i++) {
                String lower = lines[i].toLowerCase();
                if (lower.startsWith("content-length:")) {
                    try {
                        contentLength = Integer.parseInt(lines[i].substring(15).trim());
                    } catch (NumberFormatException ignored) {}
                }
            }

            String body = "";
            if (contentLength > 0 && contentLength < 512000) {
                byte[] bodyBytes = new byte[contentLength];
                int readTotal = 0;
                while (readTotal < contentLength) {
                    int r = in.read(bodyBytes, readTotal, contentLength - readTotal);
                    if (r == -1) break;
                    readTotal += r;
                }
                body = new String(bodyBytes, 0, readTotal, StandardCharsets.UTF_8);
            }

            // CORS preflight
            if ("OPTIONS".equalsIgnoreCase(method)) {
                sendResponse(out, 204, "text/plain", new byte[0]);
                socket.close();
                return;
            }

            // API: Info
            if ("/api/info".equals(path)) {
                String ip = detectLocalIp();
                String json = "{\"ok\":true,\"localAndroid\":true,\"lanIp\":\"" + ip + "\",\"port\":" + currentPort + "}";
                sendResponse(out, 200, "application/json; charset=utf-8", json.getBytes(StandardCharsets.UTF_8));
                socket.close();
                return;
            }

            // API: Poll player state
            if ("/local-api/state".equals(path)) {
                Map<String, String> params = parseQuery(query);
                String playerId = params.get("playerId");
                if (playerId != null && kickedPlayers.containsKey(playerId)) {
                    String msg = kickedPlayers.get(playerId);
                    JSONObject obj = new JSONObject();
                    obj.put("kicked", true);
                    obj.put("message", msg);
                    sendResponse(out, 200, "application/json; charset=utf-8", obj.toString().getBytes(StandardCharsets.UTF_8));
                } else if (playerId != null && playerStates.containsKey(playerId)) {
                    String stateJson = playerStates.get(playerId);
                    sendResponse(out, 200, "application/json; charset=utf-8", stateJson.getBytes(StandardCharsets.UTF_8));
                } else {
                    sendResponse(out, 200, "application/json; charset=utf-8", "{\"waiting\":true}".getBytes(StandardCharsets.UTF_8));
                }
                socket.close();
                return;
            }

            // API: Player action RPC -> forwarded to Host WebView
            if ("/local-api/action".equals(path) && "POST".equalsIgnoreCase(method)) {
                String requestId = UUID.randomUUID().toString();
                CompletableFuture<String> fut = new CompletableFuture<>();
                pendingAcks.put(requestId, fut);

                JSObject eventData = new JSObject();
                eventData.put("requestId", requestId);
                eventData.put("body", body);
                notifyListeners("clientAction", eventData);

                String respJson;
                try {
                    respJson = fut.get(5, TimeUnit.SECONDS);
                } catch (Exception ex) {
                    pendingAcks.remove(requestId);
                    respJson = "{\"ok\":false,\"error\":\"انتهت مهلة الاستجابة من جهاز المدير\"}";
                }
                sendResponse(out, 200, "application/json; charset=utf-8", respJson.getBytes(StandardCharsets.UTF_8));
                socket.close();
                return;
            }

            // Static file serving from APK assets/public
            serveAsset(out, path);
            socket.close();
        } catch (Exception e) {
            try { socket.close(); } catch (IOException ignored) {}
        }
    }

    private void serveAsset(OutputStream out, String rawPath) throws IOException {
        AssetManager assets = getContext().getAssets();
        String cleanPath = rawPath;
        if (cleanPath == null || cleanPath.isEmpty() || "/".equals(cleanPath)) {
            cleanPath = "/index.html";
        }
        if (cleanPath.contains("..")) {
            sendResponse(out, 403, "text/plain", "Forbidden".getBytes(StandardCharsets.UTF_8));
            return;
        }
        String assetPath = "public" + cleanPath;
        byte[] data = readAssetBytes(assets, assetPath);
        if (data == null) {
            // SPA fallback to index.html
            assetPath = "public/index.html";
            data = readAssetBytes(assets, assetPath);
        }
        if (data == null) {
            sendResponse(out, 404, "text/plain", "Not Found".getBytes(StandardCharsets.UTF_8));
            return;
        }
        sendResponse(out, 200, guessMimeType(assetPath), data);
    }

    private byte[] readAssetBytes(AssetManager assets, String path) {
        try (InputStream is = assets.open(path);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = is.read(buf)) != -1) bos.write(buf, 0, len);
            return bos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private void sendResponse(OutputStream out, int code, String contentType, byte[] body) throws IOException {
        String status = code == 200 ? "OK" : code == 204 ? "No Content" : code == 404 ? "Not Found" : "Error";
        String headers = "HTTP/1.1 " + code + " " + status + "\r\n"
                + "Content-Type: " + contentType + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Access-Control-Allow-Origin: *\r\n"
                + "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n"
                + "Access-Control-Allow-Headers: Content-Type\r\n"
                + "Cache-Control: no-cache\r\n"
                + "Connection: close\r\n\r\n";
        out.write(headers.getBytes(StandardCharsets.UTF_8));
        if (body.length > 0) out.write(body);
        out.flush();
    }

    private String guessMimeType(String path) {
        if (path.endsWith(".html")) return "text/html; charset=utf-8";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (path.endsWith(".css")) return "text/css; charset=utf-8";
        if (path.endsWith(".json")) return "application/json; charset=utf-8";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
        if (path.endsWith(".ico")) return "image/x-icon";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private Map<String, String> parseQuery(String query) {
        Map<String, String> map = new HashMap<>();
        if (query == null || query.isEmpty()) return map;
        for (String pair : query.split("&")) {
            int idx = pair.indexOf('=');
            if (idx > 0) {
                try {
                    String k = URLDecoder.decode(pair.substring(0, idx), "UTF-8");
                    String v = URLDecoder.decode(pair.substring(idx + 1), "UTF-8");
                    map.put(k, v);
                } catch (Exception ignored) {}
            }
        }
        return map;
    }

    private String detectLocalIp() {
        String fallback = "192.168.43.1";
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface nif : Collections.list(interfaces)) {
                if (!nif.isUp() || nif.isLoopback()) continue;
                String name = nif.getName().toLowerCase();
                for (InetAddress addr : Collections.list(nif.getInetAddresses())) {
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String ip = addr.getHostAddress();
                        if (ip == null) continue;
                        // Prefer Android Hotspot / Wi-Fi interfaces
                        if (name.contains("ap") || name.contains("wlan") || name.contains("swlan")) {
                            return ip;
                        }
                        if (ip.startsWith("192.168.") || ip.startsWith("10.")) {
                            fallback = ip;
                        }
                    }
                }
            }
        } catch (Exception ignored) {}
        return fallback;
    }
}
