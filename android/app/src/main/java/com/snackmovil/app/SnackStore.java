package com.snackmovil.app;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Almacén local de la Caja (productos, mesas, meseros y comandas) en un JSON dentro de la app.
 * Implementa las acciones del protocolo TCP de Snack Pro más las acciones de administración local.
 */
public class SnackStore {

    private final File file;
    private JSONObject root;

    public SnackStore(Context context) {
        this.file = new File(context.getFilesDir(), "snack_db.json");
        load();
    }

    private synchronized void load() {
        try {
            if (file.exists()) {
                byte[] data = readAll(file);
                root = new JSONObject(new String(data, StandardCharsets.UTF_8));
                if (!root.has("products")) root.put("products", new JSONArray());
                if (!root.has("tables")) root.put("tables", new JSONArray());
                if (!root.has("waiters")) root.put("waiters", new JSONArray());
                if (!root.has("comandas")) root.put("comandas", new JSONArray());
                if (!root.has("next")) root.put("next", newNext());
                return;
            }
        } catch (Exception ignored) { }
        root = new JSONObject();
        try {
            root.put("products", new JSONArray());
            root.put("tables", new JSONArray());
            root.put("waiters", new JSONArray());
            root.put("comandas", new JSONArray());
            root.put("next", newNext());
            seed();
            persist();
        } catch (Exception ignored) { }
    }

    private JSONObject newNext() throws Exception {
        return new JSONObject()
                .put("product", 1)
                .put("table", 1)
                .put("waiter", 1)
                .put("comanda", 1);
    }

    /** Catálogo y mesas iniciales para que la app funcione desde el primer arranque. */
    private void seed() throws Exception {
        String[][] prods = {
                {"Hamburguesa", "75", "Comida"},
                {"Hot Dog", "45", "Comida"},
                {"Papas fritas", "40", "Comida"},
                {"Nachos", "55", "Comida"},
                {"Refresco", "25", "Bebidas"},
                {"Agua", "20", "Bebidas"},
                {"Café", "25", "Bebidas"},
                {"Frappé", "55", "Bebidas"},
        };
        for (String[] p : prods) {
            JSONObject prod = new JSONObject();
            int id = nextId("product");
            prod.put("id", id);
            prod.put("sku", "P-" + id);
            prod.put("name", p[0]);
            prod.put("price", Double.parseDouble(p[1]));
            prod.put("category", p[2]);
            prod.put("image_path", "");
            prod.put("active", 1);
            root.getJSONArray("products").put(prod);
        }
        for (int i = 1; i <= 4; i++) {
            JSONObject t = new JSONObject();
            int id = nextId("table");
            t.put("id", id);
            t.put("name", "Mesa " + i);
            t.put("seats", 4);
            t.put("active", 1);
            root.getJSONArray("tables").put(t);
        }
    }

    private int nextId(String key) throws Exception {
        JSONObject next = root.getJSONObject("next");
        int id = next.optInt(key, 1);
        next.put(key, id + 1);
        return id;
    }

    private synchronized void persist() {
        try {
            byte[] data = root.toString().getBytes(StandardCharsets.UTF_8);
            FileOutputStream out = new FileOutputStream(file);
            try { out.write(data); out.flush(); } finally { out.close(); }
        } catch (Exception ignored) { }
    }

    private static byte[] readAll(File f) throws Exception {
        FileInputStream in = new FileInputStream(f);
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toByteArray();
        } finally { in.close(); }
    }

    private static String nowIso() {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date());
    }

    // ---------- Consultas ----------

    private JSONObject mapProduct(JSONObject p) throws Exception {
        JSONObject out = new JSONObject();
        out.put("id", p.optInt("id"));
        out.put("name", p.optString("name"));
        out.put("price", p.optDouble("price", 0));
        out.put("category", p.optString("category", "General"));
        out.put("category_id", JSONObject.NULL);
        out.put("image_available", false);
        out.put("image_id", "");
        return out;
    }

    private JSONArray categoriesFrom(JSONArray products) throws Exception {
        List<String> names = new ArrayList<>();
        for (int i = 0; i < products.length(); i++) {
            JSONObject p = products.getJSONObject(i);
            if (p.optInt("active", 1) == 0) continue;
            String c = p.optString("category", "General").trim();
            if (c.isEmpty()) c = "General";
            if (!names.contains(c)) names.add(c);
        }
        JSONArray out = new JSONArray();
        for (int i = 0; i < names.size(); i++) {
            out.put(new JSONObject().put("id", i + 1).put("name", names.get(i)).put("sort", i));
        }
        return out;
    }

    private String menuVersion() {
        try {
            JSONArray products = root.getJSONArray("products");
            JSONArray cats = categoriesFrom(products);
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < products.length(); i++) {
                JSONObject p = products.getJSONObject(i);
                if (p.optInt("active", 1) == 0) continue;
                sb.append(p.optInt("id")).append('|').append(p.optString("name")).append('|')
                        .append(p.optDouble("price", 0)).append('|').append(p.optString("category")).append(';');
            }
            sb.append("#");
            for (int i = 0; i < cats.length(); i++) sb.append(cats.getJSONObject(i).optString("name")).append(';');
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] hash = md.digest(sb.toString().getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : hash) hex.append(String.format("%02x", b));
            return hex.substring(0, 16);
        } catch (Exception e) {
            return "0";
        }
    }

    private JSONObject findById(JSONArray arr, int id) {
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && o.optInt("id") == id) return o;
        }
        return null;
    }

    private int indexOfId(JSONArray arr, int id) {
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o != null && o.optInt("id") == id) return i;
        }
        return -1;
    }

    private JSONObject findWaiterByName(String name) {
        JSONArray arr = root.optJSONArray("waiters");
        if (arr == null) return null;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject w = arr.optJSONObject(i);
            if (w != null && w.optString("name").equalsIgnoreCase(name)) return w;
        }
        return null;
    }

    private JSONObject findOrCreateWaiter(String name, String role) throws Exception {
        JSONObject w = findWaiterByName(name);
        if (w != null) return w;
        JSONArray arr = root.getJSONArray("waiters");
        w = new JSONObject();
        w.put("id", nextId("waiter"));
        w.put("name", name);
        w.put("role", role == null || role.trim().isEmpty() ? "mesero" : role.trim());
        w.put("active", 1);
        w.put("created_at", nowIso());
        arr.put(w);
        return w;
    }

    // ---------- Acciones ----------

    public synchronized JSONObject handle(JSONObject req) {
        String action = req.optString("action", "");
        try {
            JSONObject res;
            switch (action) {
                case "ping": {
                    res = new JSONObject().put("ok", true).put("app", "SnackPro").put("version", "1.0.0")
                            .put("role", req.optString("role", "mesero")).put("protocol", 2)
                            .put("menu_version", menuVersion());
                    break;
                }
                case "register_device": {
                    String name = req.optString("waiter", "").trim();
                    res = new JSONObject().put("ok", true).put("message", "Dispositivo registrado.");
                    if (!name.isEmpty()) {
                        JSONObject w = findOrCreateWaiter(name, req.optString("role", "mesero"));
                        persist();
                        res.put("waiter", new JSONObject().put("id", w.optInt("id")).put("name", w.optString("name")));
                    }
                    break;
                }
                case "login": {
                    String name = req.optString("user", "").trim();
                    if (name.isEmpty()) name = req.optString("waiter", "").trim();
                    if (name.isEmpty()) throw new Exception("Credenciales requeridas.");
                    JSONObject w = findOrCreateWaiter(name, req.optString("role", "mesero"));
                    persist();
                    res = new JSONObject().put("ok", true)
                            .put("user", new JSONObject().put("id", w.optInt("id")).put("name", w.optString("name")).put("role", w.optString("role", "mesero")))
                            .put("protocol", 2).put("menu_version", menuVersion());
                    break;
                }
                case "waiters": {
                    JSONArray out = new JSONArray();
                    JSONArray arr = root.optJSONArray("waiters");
                    if (arr != null) {
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject w = arr.optJSONObject(i);
                            if (w == null || w.optInt("active", 1) == 0) continue;
                            out.put(new JSONObject().put("id", w.optInt("id")).put("name", w.optString("name"))
                                    .put("role", w.optString("role", "mesero")).put("needs_pin", false));
                        }
                    }
                    res = new JSONObject().put("ok", true).put("waiters", out);
                    break;
                }
                case "register_waiter": {
                    String name = req.optString("name", req.optString("waiter", "")).trim();
                    if (name.isEmpty()) throw new Exception("Nombre requerido.");
                    JSONObject w = findOrCreateWaiter(name, req.optString("role", "mesero"));
                    persist();
                    res = new JSONObject().put("ok", true)
                            .put("waiter", new JSONObject().put("id", w.optInt("id")).put("name", w.optString("name")).put("role", w.optString("role", "mesero")));
                    break;
                }
                case "menu": {
                    JSONArray products = root.getJSONArray("products");
                    JSONArray out = new JSONArray();
                    int count = 0;
                    for (int i = 0; i < products.length(); i++) {
                        JSONObject p = products.getJSONObject(i);
                        if (p.optInt("active", 1) == 0) continue;
                        out.put(mapProduct(p));
                        count++;
                    }
                    res = new JSONObject().put("ok", true).put("products", out)
                            .put("categories", categoriesFrom(products))
                            .put("menu_version", menuVersion()).put("count", count);
                    break;
                }
                case "categories": {
                    res = new JSONObject().put("ok", true).put("categories", categoriesFrom(root.getJSONArray("products")));
                    break;
                }
                case "sync": {
                    String mv = menuVersion();
                    String known = req.optString("menu_version", "");
                    if (!known.isEmpty() && known.equals(mv)) {
                        res = new JSONObject().put("ok", true).put("changed", false).put("menu_version", mv);
                    } else {
                        JSONArray products = root.getJSONArray("products");
                        JSONArray out = new JSONArray();
                        for (int i = 0; i < products.length(); i++) {
                            JSONObject p = products.getJSONObject(i);
                            if (p.optInt("active", 1) == 0) continue;
                            out.put(mapProduct(p));
                        }
                        res = new JSONObject().put("ok", true).put("changed", true).put("menu_version", mv)
                                .put("products", out).put("categories", categoriesFrom(products)).put("count", out.length());
                    }
                    break;
                }
                case "image":
                case "images": {
                    if (action.equals("image")) {
                        res = new JSONObject().put("ok", false).put("message", "Imagen no disponible.");
                    } else {
                        res = new JSONObject().put("ok", true).put("images", new JSONArray())
                                .put("missing", new JSONArray()).put("deferred", new JSONArray()).put("max_batch", 30);
                    }
                    break;
                }
                case "tables": {
                    JSONArray out = new JSONArray();
                    JSONArray arr = root.getJSONArray("tables");
                    for (int i = 0; i < arr.length(); i++) {
                        JSONObject t = arr.getJSONObject(i);
                        if (t.optInt("active", 1) == 0) continue;
                        out.put(new JSONObject().put("id", t.optInt("id")).put("name", t.optString("name"))
                                .put("seats", t.optInt("seats", 4)).put("active", true));
                    }
                    res = new JSONObject().put("ok", true).put("tables", out);
                    break;
                }
                case "add_table":
                case "save_table": {
                    JSONArray arr = root.getJSONArray("tables");
                    int id = req.optInt("id", 0);
                    String name = req.optString("name", "").trim();
                    if (name.isEmpty()) throw new Exception("El nombre de la mesa es obligatorio.");
                    int seats = Math.max(1, req.optInt("seats", 4));
                    if (id > 0) {
                        JSONObject t = findById(arr, id);
                        if (t == null) throw new Exception("Mesa no encontrada.");
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject o = arr.getJSONObject(i);
                            if (o.optInt("id") != id && o.optString("name").equalsIgnoreCase(name)) {
                                throw new Exception("Ya existe una mesa con ese nombre.");
                            }
                        }
                        t.put("name", name);
                        t.put("seats", seats);
                        t.put("active", req.optBoolean("active", true) ? 1 : 0);
                        persist();
                        res = new JSONObject().put("ok", true).put("message", "Mesa actualizada.")
                                .put("table", new JSONObject().put("id", id).put("name", name).put("seats", seats).put("active", t.optInt("active", 1) == 1));
                    } else {
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject o = arr.getJSONObject(i);
                            if (o.optInt("active", 1) == 1 && o.optString("name").equalsIgnoreCase(name)) {
                                throw new Exception("Ya existe una mesa con ese nombre.");
                            }
                        }
                        int newId = nextId("table");
                        JSONObject t = new JSONObject().put("id", newId).put("name", name).put("seats", seats)
                                .put("active", 1).put("created_at", nowIso());
                        arr.put(t);
                        persist();
                        res = new JSONObject().put("ok", true).put("message", "Mesa creada.")
                                .put("table", new JSONObject().put("id", newId).put("name", name).put("seats", seats).put("active", true));
                    }
                    break;
                }
                case "delete_table": {
                    JSONArray arr = root.getJSONArray("tables");
                    int idx = indexOfId(arr, req.optInt("id"));
                    if (idx >= 0) arr.remove(idx);
                    persist();
                    res = new JSONObject().put("ok", true).put("message", "Mesa eliminada.");
                    break;
                }
                case "save_product": {
                    JSONArray arr = root.getJSONArray("products");
                    String name = req.optString("name", "").trim();
                    if (name.isEmpty()) throw new Exception("El nombre del producto es obligatorio.");
                    double price = req.optDouble("price", 0);
                    if (Double.isNaN(price) || price < 0) throw new Exception("El precio no puede ser negativo.");
                    String category = req.optString("category", "General").trim();
                    if (category.isEmpty()) category = "General";
                    int id = req.optInt("id", 0);
                    JSONObject p;
                    if (id > 0) {
                        p = findById(arr, id);
                        if (p == null) throw new Exception("Producto no encontrado.");
                        p.put("name", name);
                        p.put("price", price);
                        p.put("category", category);
                        p.put("updated_at", nowIso());
                    } else {
                        int newId = nextId("product");
                        p = new JSONObject();
                        p.put("id", newId);
                        p.put("sku", "P-" + newId);
                        p.put("name", name);
                        p.put("price", price);
                        p.put("category", category);
                        p.put("image_path", "");
                        p.put("active", 1);
                        p.put("created_at", nowIso());
                        arr.put(p);
                    }
                    persist();
                    res = new JSONObject().put("ok", true).put("product", mapProduct(p)).put("message", "Producto guardado.");
                    break;
                }
                case "delete_product": {
                    JSONArray arr = root.getJSONArray("products");
                    int idx = indexOfId(arr, req.optInt("id"));
                    if (idx >= 0) arr.remove(idx);
                    persist();
                    res = new JSONObject().put("ok", true).put("message", "Producto eliminado.");
                    break;
                }
                case "new_comanda": {
                    String table = req.optString("table", req.optString("table_name", "")).trim();
                    String waiterName = req.optString("waiter", "").trim();
                    int waiterId = req.optInt("waiter_id", 0);
                    JSONObject waiter = waiterName.isEmpty() ? null : findWaiterByName(waiterName);
                    if (waiter == null && waiterId > 0) {
                        waiter = findById(root.getJSONArray("waiters"), waiterId);
                        if (waiter != null) waiterName = waiter.optString("name");
                    }
                    if (waiter == null && !waiterName.isEmpty()) {
                        waiter = findOrCreateWaiter(waiterName, req.optString("role", "mesero"));
                    }
                    if (waiter != null) waiterId = waiter.optInt("id");
                    JSONArray reqItems = req.optJSONArray("items");
                    JSONArray items = new JSONArray();
                    StringBuilder itemsText = new StringBuilder();
                    if (reqItems != null) {
                        for (int i = 0; i < reqItems.length(); i++) {
                            JSONObject it = reqItems.optJSONObject(i);
                            if (it == null) continue;
                            String iname = it.optString("name", "").trim();
                            if (iname.isEmpty()) continue;
                            double qty = it.optDouble("qty", 1);
                            double up = it.optDouble("unit_price", 0);
                            items.put(new JSONObject()
                                    .put("product_id", it.opt("product_id"))
                                    .put("name", iname)
                                    .put("qty", qty)
                                    .put("note", it.optString("note", ""))
                                    .put("unit_price", up)
                                    .put("line_total", up * qty));
                            if (itemsText.length() > 0) itemsText.append(", ");
                            itemsText.append(qty).append(' ').append(iname);
                        }
                    }
                    if (items.length() == 0) throw new Exception("La comanda no tiene productos.");
                    int id = nextId("comanda");
                    String folio = String.format(Locale.US, "CM-%05d", id);
                    JSONObject c = new JSONObject();
                    c.put("id", id);
                    c.put("folio", folio);
                    c.put("table_name", table);
                    c.put("table", table);
                    c.put("note", req.optString("note", "").trim());
                    c.put("status", "pendiente");
                    c.put("waiter_id", waiterId);
                    c.put("waiter", waiterName);
                    c.put("created_by_id", req.opt("user_id"));
                    c.put("created_by_role", req.optString("role", ""));
                    c.put("items_text", itemsText.toString());
                    c.put("device", req.optString("device", ""));
                    c.put("items", items);
                    c.put("created_at", nowIso());
                    c.put("updated_at", nowIso());
                    root.getJSONArray("comandas").put(c);
                    persist();
                    res = new JSONObject().put("ok", true).put("id", id).put("folio", folio).put("message", "Comanda creada.");
                    break;
                }
                case "comandas": {
                    String status = req.optString("status", "");
                    int sinceId = req.optInt("since_id", 0);
                    boolean excludeDelivered = req.optBoolean("exclude_delivered", false);
                    JSONArray arr = root.getJSONArray("comandas");
                    JSONArray out = new JSONArray();
                    for (int i = arr.length() - 1; i >= 0; i--) {
                        JSONObject c = arr.getJSONObject(i);
                        int id = c.optInt("id");
                        String st = c.optString("status");
                        if (!status.isEmpty() && !status.equals(st)) continue;
                        if (sinceId > 0 && id <= sinceId) continue;
                        if (excludeDelivered && (st.equals("entregada") || st.equals("cancelada"))) continue;
                        out.put(new JSONObject(c.toString()));
                        if (sinceId > 0 && out.length() >= 80) break;
                    }
                    JSONObject r = new JSONObject().put("ok", true).put("comandas", out).put("menu_version", menuVersion());
                    if (sinceId <= 0 && excludeDelivered) r.put("full", true).put("count", out.length());
                    res = r;
                    break;
                }
                case "set_status": {
                    int id = req.optInt("id", 0);
                    String st = req.optString("status", "");
                    List<String> valid = new ArrayList<>();
                    valid.add("pendiente");
                    valid.add("en_preparacion");
                    valid.add("lista");
                    valid.add("entregada");
                    valid.add("cancelada");
                    if (!valid.contains(st)) throw new Exception("Estado inválido.");
                    JSONObject c = findById(root.getJSONArray("comandas"), id);
                    if (c == null) throw new Exception("Comanda no encontrada.");
                    c.put("status", st);
                    c.put("updated_at", nowIso());
                    persist();
                    res = new JSONObject().put("ok", true).put("id", id).put("folio", c.optString("folio"))
                            .put("status", st).put("message", "Estado actualizado.");
                    break;
                }
                case "user_status": {
                    int uid = req.optInt("user_id", 0);
                    res = new JSONObject().put("ok", true).put("user_id", uid)
                            .put("role", req.optString("role", "mesero")).put("registered", true).put("active", true);
                    break;
                }
                default:
                    res = new JSONObject().put("ok", false).put("message", "Acción no soportada.");
            }
            return res;
        } catch (Exception e) {
            JSONObject err = new JSONObject();
            try {
                err.put("ok", false);
                err.put("message", e.getMessage() == null ? "Error interno." : e.getMessage());
            } catch (Exception ignored) { }
            return err;
        }
    }
}
