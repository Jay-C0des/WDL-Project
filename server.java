
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

public class Server {

    private static final Path ROOT =
            Paths.get(".").toAbsolutePath().normalize();

    private static final HttpClient CLIENT =
            HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(15))
                    .build();

    public static void main(String[] args) throws Exception {

        String apiKey = System.getenv("TMDB_API_KEY");

        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException(
                    "TMDB_API_KEY environment variable is missing."
            );
        }

        int port = Integer.parseInt(
                System.getenv().getOrDefault("PORT", "10000")
        );

        HttpServer server = HttpServer.create(
                new InetSocketAddress("0.0.0.0", port), 0
        );

        // Movie search API
        server.createContext("/api/search",
                exchange -> handleSearch(exchange, apiKey));

        // Website files
        server.createContext("/", Server::handleStatic);

        server.start();

        System.out.println("MOVIEBXD server running on port " + port);
    }

    // ================= TMDB SEARCH =================

    private static void handleSearch(
            HttpExchange exchange, String apiKey) throws IOException {

        if (!exchange.getRequestMethod().equalsIgnoreCase("GET")) {
            exchange.getResponseHeaders().set("Allow", "GET");
            sendText(exchange, 405,
                    "{\"error\":\"Method not allowed\"}");
            return;
        }

        try {
            Map<String, String> params =
                    parseQuery(exchange.getRequestURI().getRawQuery());

            String query = params.get("query");

            if (query == null || query.isBlank()) {
                sendText(exchange, 400,
                        "{\"error\":\"Movie query is required\"}");
                return;
            }

            String encodedKey = URLEncoder.encode(
                    apiKey, StandardCharsets.UTF_8);

            String encodedQuery = URLEncoder.encode(
                    query, StandardCharsets.UTF_8);

            String tmdbUrl =
                    "https://api.themoviedb.org/3/search/movie"
                    + "?api_key=" + encodedKey
                    + "&query=" + encodedQuery;

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(tmdbUrl))
                    .timeout(Duration.ofSeconds(25))
                    .GET()
                    .build();

            HttpResponse<String> response = CLIENT.send(
                    request,
                    HttpResponse.BodyHandlers.ofString()
            );

            if (response.statusCode() < 200
                    || response.statusCode() >= 300) {

                System.err.println(
                        "TMDB returned HTTP " + response.statusCode()
                );

                sendText(exchange, 502,
                        "{\"error\":\"TMDB request failed\"}");
                return;
            }

            // Forward TMDB JSON to the frontend
            sendJson(exchange, 200, response.body());

        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();

            sendText(exchange, 500,
                    "{\"error\":\"Request interrupted\"}");

        } catch (Exception e) {
            e.printStackTrace();

            sendText(exchange, 500,
                    "{\"error\":\"Internal server error\"}");
        }
    }

    // ================= QUERY PARSER =================

    private static Map<String, String> parseQuery(String rawQuery) {

        Map<String, String> params = new HashMap<>();

        if (rawQuery == null || rawQuery.isBlank()) {
            return params;
        }

        for (String pair : rawQuery.split("&")) {

            String[] parts = pair.split("=", 2);

            String key = URLDecoder.decode(
                    parts[0], StandardCharsets.UTF_8);

            String value = parts.length > 1
                    ? URLDecoder.decode(
                            parts[1], StandardCharsets.UTF_8)
                    : "";

            params.put(key, value);
        }

        return params;
    }

    // ================= STATIC WEBSITE FILES =================

    private static void handleStatic(HttpExchange exchange)
            throws IOException {

        if (!exchange.getRequestMethod().equalsIgnoreCase("GET")) {
            exchange.getResponseHeaders().set("Allow", "GET");
            sendText(exchange, 405,
                    "Method not allowed");
            return;
        }

        String requestedPath = exchange.getRequestURI().getPath();

        if (requestedPath.equals("/")) {
            requestedPath = "/index.html";
        }

        Path file = ROOT.resolve(
                requestedPath.substring(1)
        ).normalize();

        // Prevent access outside the website directory
        if (!file.startsWith(ROOT) || !Files.isRegularFile(file)) {
            sendText(exchange, 404, "File not found");
            return;
        }

        byte[] content = Files.readAllBytes(file);

        exchange.getResponseHeaders().set(
                "Content-Type", getContentType(file)
        );

        exchange.getResponseHeaders().set(
                "X-Content-Type-Options", "nosniff"
        );

        exchange.sendResponseHeaders(200, content.length);

        try (var output = exchange.getResponseBody()) {
            output.write(content);
        }
    }

    // ================= CONTENT TYPES =================

    private static String getContentType(Path file) {

        String name = file.getFileName().toString()
                .toLowerCase();

        if (name.endsWith(".html"))
            return "text/html; charset=UTF-8";

        if (name.endsWith(".css"))
            return "text/css; charset=UTF-8";

        if (name.endsWith(".js"))
            return "application/javascript; charset=UTF-8";

        if (name.endsWith(".json"))
            return "application/json; charset=UTF-8";

        if (name.endsWith(".png"))
            return "image/png";

        if (name.endsWith(".jpg") || name.endsWith(".jpeg"))
            return "image/jpeg";

        if (name.endsWith(".svg"))
            return "image/svg+xml";

        return "application/octet-stream";
    }

    // ================= RESPONSE HELPERS =================

    private static void sendJson(
            HttpExchange exchange, int status, String body)
            throws IOException {

        exchange.getResponseHeaders().set(
                "Content-Type", "application/json; charset=UTF-8"
        );

        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);

        exchange.sendResponseHeaders(status, bytes.length);

        try (var output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    private static void sendText(
            HttpExchange exchange, int status, String body)
            throws IOException {

        exchange.getResponseHeaders().set(
                "Content-Type", "text/plain; charset=UTF-8"
        );

        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);

        exchange.sendResponseHeaders(status, bytes.length);

        try (var output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }
}
